"""Middleware for tenant isolation and audit logging."""

import time
import uuid
from typing import Optional

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

from app.audit.logger import AuditLogger, get_audit_logger
from app.config import settings


class TenantMiddleware(BaseHTTPMiddleware):
    """
    Middleware to extract and validate tenant context.

    This middleware extracts the tenant ID from either:
    1. The JWT token (via request.state after auth)
    2. The X-Tenant-ID header (for internal services)

    The tenant ID is stored in request.state.tenant_id for use
    in database queries and audit logging.
    """

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint,
    ) -> Response:
        # Initialize tenant context
        request.state.tenant_id = None

        # Try to get tenant from header (for internal service calls)
        tenant_header = request.headers.get("X-Tenant-ID")
        if tenant_header:
            request.state.tenant_id = tenant_header

        # Process request (auth middleware may set tenant from JWT)
        response = await call_next(request)

        # Add tenant ID to response headers for tracing
        if request.state.tenant_id:
            response.headers["X-Tenant-ID"] = request.state.tenant_id

        return response


class AuditMiddleware(BaseHTTPMiddleware):
    """
    Middleware for audit logging of all API requests.

    This middleware logs:
    - Request ID (for correlation)
    - Actor ID (user or service)
    - Tenant ID
    - Request path and method
    - Response status code
    - Request duration

    Implements PCI DSS Requirement 10 (Track and monitor access).
    """

    def __init__(self, app, audit_logger: Optional[AuditLogger] = None):
        super().__init__(app)
        self.audit_logger = audit_logger or get_audit_logger()

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint,
    ) -> Response:
        # Generate request ID
        request_id = str(uuid.uuid4())
        request.state.request_id = request_id
        start_time = time.time()

        # Skip audit for health checks
        if request.url.path in ["/api/v1/health", "/api/v1/ready"]:
            response = await call_next(request)
            response.headers["X-Request-ID"] = request_id
            return response

        # Process request
        response = await call_next(request)

        # Calculate duration
        duration_ms = int((time.time() - start_time) * 1000)

        # Get user and tenant info from request state (set by auth)
        user_id = getattr(request.state, "user_id", "anonymous")
        tenant_id = getattr(request.state, "tenant_id", None)

        # Log the request
        if settings.AUDIT_LOG_ENABLED:
            await self.audit_logger.log(
                {
                    "request_id": request_id,
                    "action": "api_access",
                    "actor_id": user_id,
                    "tenant_id": tenant_id,
                    "path": request.url.path,
                    "method": request.method,
                    "query_params": str(request.query_params),
                    "status_code": response.status_code,
                    "duration_ms": duration_ms,
                    "user_agent": request.headers.get("User-Agent", "unknown"),
                    "client_ip": self._get_client_ip(request),
                }
            )

        # Add correlation headers
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Response-Time"] = f"{duration_ms}ms"

        return response

    def _get_client_ip(self, request: Request) -> str:
        """Extract client IP, considering proxy headers."""
        # Check for forwarded IP (behind load balancer/proxy)
        forwarded = request.headers.get("X-Forwarded-For")
        if forwarded:
            # Take the first IP in the chain
            return forwarded.split(",")[0].strip()

        # Check for real IP header
        real_ip = request.headers.get("X-Real-IP")
        if real_ip:
            return real_ip

        # Fall back to direct client IP
        if request.client:
            return request.client.host

        return "unknown"


class RequestIDMiddleware(BaseHTTPMiddleware):
    """
    Simple middleware to add request ID to all requests.

    This can be used if you only need request ID without full audit logging.
    """

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint,
    ) -> Response:
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id

        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id

        return response
