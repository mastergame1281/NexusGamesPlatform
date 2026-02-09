"""Affiliate Analytics API endpoints."""

from datetime import date, datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Query

from app.api.deps import (
    get_current_user,
    get_affiliate_service,
    CurrentUser,
)
from app.services.affiliate_service import AffiliateService

router = APIRouter()


@router.get("/summary")
async def get_affiliate_summary(
    start_date: Optional[date] = Query(None, alias="startDate"),
    end_date: Optional[date] = Query(None, alias="endDate"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    currency: Optional[str] = Query(None),
    current_user: CurrentUser = Depends(get_current_user),
    affiliate_service: AffiliateService = Depends(get_affiliate_service),
) -> Dict[str, Any]:
    """
    Get affiliate analytics summary.

    Returns: totalAffiliates, activeAffiliates, totalCommissions,
             totalReferrals, conversionRate, topAffiliates
    """
    tid = tenant_id or current_user.tenant_id or "default"

    return await affiliate_service.get_affiliate_summary(
        tenant_id=tid,
        start_date=start_date,
        end_date=end_date,
        currency=currency,
    )
