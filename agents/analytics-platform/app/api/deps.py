"""API dependencies for authentication, database, and common utilities."""
from typing import Optional

from fastapi import Depends, Header, Request

from app.core.security import (
    get_current_user,
    get_optional_user,
    require_roles,
    require_permissions,
    verify_internal_api_key,
    CurrentUser,
)
from app.core.pii_filter import PIIFilter
from app.db.session import get_db
from app.services.analytics_service import AnalyticsService
from app.services.dashboard_service import DashboardService
from app.services.report_service import ReportService
from app.services.sar_service import SARService
from app.config import settings


def get_pii_filter() -> PIIFilter:
    """Get PII filter instance."""
    return PIIFilter(salt=settings.PII_SALT)


def get_analytics_service(
    pii_filter: PIIFilter = Depends(get_pii_filter),
) -> AnalyticsService:
    """Get analytics service instance."""
    return AnalyticsService(pii_filter=pii_filter)


def get_dashboard_service() -> DashboardService:
    """Get dashboard service instance."""
    return DashboardService()


def get_report_service() -> ReportService:
    """Get report service instance."""
    return ReportService()


def get_sar_service() -> SARService:
    """Get SAR service instance."""
    return SARService()


def get_tenant_id(
    request: Request,
    x_tenant_id: Optional[str] = Header(None, alias="X-Tenant-ID"),
) -> Optional[str]:
    """
    Get tenant ID from request.
    
    Priority:
    1. X-Tenant-ID header
    2. User's tenant from JWT
    3. Request state (set by middleware)
    """
    if x_tenant_id:
        return x_tenant_id
    
    if hasattr(request.state, "tenant_id"):
        return request.state.tenant_id
    
    return None


# Re-export common dependencies
__all__ = [
    "get_current_user",
    "get_optional_user",
    "require_roles",
    "require_permissions",
    "verify_internal_api_key",
    "CurrentUser",
    "get_db",
    "get_pii_filter",
    "get_analytics_service",
    "get_dashboard_service",
    "get_report_service",
    "get_sar_service",
    "get_tenant_id",
]
