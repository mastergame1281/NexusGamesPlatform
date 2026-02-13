"""API dependencies for authentication, database, and common utilities."""
from typing import Optional

from fastapi import Depends, Header, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    get_current_user,
    get_optional_user,
    require_roles,
    require_permissions,
    verify_internal_api_key,
    CurrentUser,
)
from app.core.pii_filter import PIIFilter
from app.db.session import get_db, get_read_db
from app.services.analytics_service import AnalyticsService
from app.services.dashboard_service import DashboardService
from app.services.affiliate_service import AffiliateService
from app.services.report_service import ReportService
from app.services.sar_service import SARService
from app.config import settings


def get_pii_filter() -> PIIFilter:
    """Get PII filter instance."""
    return PIIFilter(salt=settings.PII_SALT)


async def get_analytics_service(
    db: AsyncSession = Depends(get_db),
    pii_filter: PIIFilter = Depends(get_pii_filter),
) -> AnalyticsService:
    """Get analytics service instance with DB session."""
    return AnalyticsService(db=db, pii_filter=pii_filter)


async def get_dashboard_service(
    db: AsyncSession = Depends(get_db),
) -> DashboardService:
    """Get dashboard service instance with DB session."""
    return DashboardService(db=db)


async def get_affiliate_service(
    db: AsyncSession = Depends(get_db),
) -> AffiliateService:
    """Get affiliate service instance with DB session."""
    return AffiliateService(db=db)


async def get_analytics_service_readonly(
    db: AsyncSession = Depends(get_read_db),
    pii_filter: PIIFilter = Depends(get_pii_filter),
) -> AnalyticsService:
    """Get analytics service instance with read replica DB session."""
    return AnalyticsService(db=db, pii_filter=pii_filter)


async def get_dashboard_service_readonly(
    db: AsyncSession = Depends(get_read_db),
) -> DashboardService:
    """Get dashboard service instance with read replica DB session."""
    return DashboardService(db=db)


async def get_affiliate_service_readonly(
    db: AsyncSession = Depends(get_read_db),
) -> AffiliateService:
    """Get affiliate service instance with read replica DB session."""
    return AffiliateService(db=db)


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
    "get_read_db",
    "get_pii_filter",
    "get_analytics_service",
    "get_analytics_service_readonly",
    "get_dashboard_service",
    "get_dashboard_service_readonly",
    "get_affiliate_service",
    "get_affiliate_service_readonly",
    "get_report_service",
    "get_sar_service",
    "get_tenant_id",
]
