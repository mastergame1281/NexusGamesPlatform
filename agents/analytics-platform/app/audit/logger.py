"""
Audit Logger for compliance requirements.

Implements logging for:
- PCI DSS Requirement 10 (Track and monitor all access)
- ISO 27001 A.12.4 (Logging and monitoring)
- GDPR Article 30 (Records of processing activities)
"""

import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from app.config import settings
from app.core.pii_filter import PIIFilter


# Configure structured JSON logging
class JSONFormatter(logging.Formatter):
    """JSON formatter for structured logging."""

    def format(self, record: logging.LogRecord) -> str:
        log_data = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }

        # Add extra fields if present
        if hasattr(record, "audit_data"):
            log_data["audit"] = record.audit_data

        return json.dumps(log_data)


# Set up the audit logger
audit_handler = logging.StreamHandler()
audit_handler.setFormatter(JSONFormatter())

audit_logger = logging.getLogger("analytics.audit")
audit_logger.setLevel(logging.INFO)
audit_logger.addHandler(audit_handler)
audit_logger.propagate = False


class AuditLogger:
    """
    Audit logger for tracking access and changes.

    Features:
    - Structured JSON output for log aggregation
    - PII filtering before logging
    - Correlation ID tracking
    - Async-compatible
    """

    def __init__(
        self,
        logger: Optional[logging.Logger] = None,
        pii_filter: Optional[PIIFilter] = None,
    ):
        self.logger = logger or audit_logger
        self.pii_filter = pii_filter or PIIFilter(salt=settings.PII_SALT)

    async def log(self, event: Dict[str, Any]) -> None:
        """
        Log an audit event.

        Args:
            event: Dictionary containing audit event data.
        """
        # Add timestamp if not present
        if "timestamp" not in event:
            event["timestamp"] = datetime.now(timezone.utc).isoformat()

        # Add service identifier
        event["service"] = "analytics-platform"

        # Filter PII from the event data
        filtered_event = self.pii_filter.filter_response(event)

        # Create log record with audit data
        record = self.logger.makeRecord(
            name=self.logger.name,
            level=logging.INFO,
            fn="",
            lno=0,
            msg=f"AUDIT: {filtered_event.get('action', 'unknown')}",
            args=(),
            exc_info=None,
        )
        record.audit_data = filtered_event

        self.logger.handle(record)

    async def log_data_access(
        self,
        actor_id: str,
        resource_type: str,
        resource_id: str,
        action: str,
        tenant_id: Optional[str] = None,
        request_id: Optional[str] = None,
        additional_data: Optional[Dict[str, Any]] = None,
    ) -> None:
        """
        Log a data access event.

        Args:
            actor_id: ID of the user or service accessing data.
            resource_type: Type of resource being accessed.
            resource_id: ID of the specific resource.
            action: The action performed (read, create, update, delete).
            tenant_id: Optional tenant context.
            request_id: Optional request correlation ID.
            additional_data: Optional additional context.
        """
        event = {
            "action": f"data_access:{action}",
            "actor_id": actor_id,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "tenant_id": tenant_id,
            "request_id": request_id,
        }

        if additional_data:
            event["additional_data"] = additional_data

        await self.log(event)

    async def log_sar_event(
        self,
        actor_id: str,
        sar_id: str,
        action: str,
        player_id: str,
        tenant_id: Optional[str] = None,
        request_id: Optional[str] = None,
    ) -> None:
        """
        Log SAR (Suspicious Activity Report) related events.

        These are critical for AML compliance tracking.

        Args:
            actor_id: ID of the analyst/user.
            sar_id: ID of the SAR.
            action: The action (created, submitted, reviewed, etc.).
            player_id: ID of the player the SAR is about.
            tenant_id: Optional tenant context.
            request_id: Optional request correlation ID.
        """
        await self.log(
            {
                "action": f"sar:{action}",
                "actor_id": actor_id,
                "sar_id": sar_id,
                "player_id": player_id,
                "tenant_id": tenant_id,
                "request_id": request_id,
                "compliance": "AML",
            }
        )

    async def log_report_event(
        self,
        report_id: str,
        report_type: str,
        tenant_id: str,
        action: str,
        actor_id: Optional[str] = None,
        request_id: Optional[str] = None,
    ) -> None:
        """
        Log report generation and submission events.

        Args:
            report_id: ID of the report.
            report_type: Type of report generated.
            tenant_id: Tenant context.
            action: The action (generated, submitted, downloaded).
            actor_id: Optional ID of the user.
            request_id: Optional request correlation ID.
        """
        await self.log(
            {
                "action": f"report:{action}",
                "report_id": report_id,
                "report_type": report_type,
                "tenant_id": tenant_id,
                "actor_id": actor_id,
                "request_id": request_id,
                "compliance": "REGULATORY",
            }
        )

    async def log_analytics_query(
        self,
        actor_id: str,
        query_type: str,
        parameters: Dict[str, Any],
        result_count: int,
        duration_ms: int,
        tenant_id: Optional[str] = None,
        request_id: Optional[str] = None,
    ) -> None:
        """
        Log analytics query execution.

        Args:
            actor_id: ID of the user running the query.
            query_type: Type of analytics query.
            parameters: Query parameters (will be PII-filtered).
            result_count: Number of results returned.
            duration_ms: Query execution time.
            tenant_id: Optional tenant context.
            request_id: Optional request correlation ID.
        """
        await self.log(
            {
                "action": "analytics_query",
                "actor_id": actor_id,
                "query_type": query_type,
                "parameters": parameters,
                "result_count": result_count,
                "duration_ms": duration_ms,
                "tenant_id": tenant_id,
                "request_id": request_id,
            }
        )


# Singleton instance
_audit_logger_instance: Optional[AuditLogger] = None


def get_audit_logger() -> AuditLogger:
    """Get the singleton audit logger instance."""
    global _audit_logger_instance
    if _audit_logger_instance is None:
        _audit_logger_instance = AuditLogger()
    return _audit_logger_instance
