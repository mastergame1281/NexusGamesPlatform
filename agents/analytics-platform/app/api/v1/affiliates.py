"""Affiliate Analytics API endpoints."""

from datetime import date, datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Query

from app.api.deps import (
    get_current_user,
    get_tenant_id,
    CurrentUser,
)
from app.services.affiliate_service import AffiliateService
from app.db.session import get_db
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter()


async def _get_affiliate_service(
    db: AsyncSession = Depends(get_db),
) -> AffiliateService:
    """Get affiliate service with DB session."""
    return AffiliateService(db=db)


@router.get("/summary")
async def get_affiliate_summary(
    start_date: date = Query(..., alias="startDate", description="Start date (ISO 8601)"),
    end_date: date = Query(..., alias="endDate", description="End date (ISO 8601)"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    affiliate_id: Optional[str] = Query(None, alias="affiliateId", description="Filter by specific affiliate"),
    period: Optional[str] = Query("daily", description="Period type: daily|weekly|monthly"),
    current_user: CurrentUser = Depends(get_current_user),
    affiliate_service: AffiliateService = Depends(_get_affiliate_service),
) -> Dict[str, Any]:
    """
    Get affiliate analytics summary.

    Returns affiliate performance metrics including:
    - Registration counts and FTD attribution
    - Revenue (GGR/NGR) per affiliate
    - Commission earned
    - Top performing affiliates
    - Commission trend over time
    """
    tid = tenant_id or current_user.tenant_id or "default"

    return await affiliate_service.get_affiliate_summary(
        tenant_id=tid,
        start_date=datetime.combine(start_date, datetime.min.time(), tzinfo=timezone.utc),
        end_date=datetime.combine(end_date, datetime.max.time(), tzinfo=timezone.utc),
        period_type=period or "daily",
        affiliate_id=affiliate_id,
    )
