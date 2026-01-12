"""Analytics API endpoints."""
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query

from app.api.deps import (
    get_analytics_service,
    get_current_user,
    get_tenant_id,
    CurrentUser,
)
from app.models.analytics import (
    AnalyticsPeriod,
    RevenueAnalyticsParams,
    PlayerAnalyticsParams,
    GameAnalyticsParams,
    BonusAnalyticsParams,
    RevenueAnalyticsResponse,
    PlayerAnalyticsResponse,
    GameAnalyticsResponse,
    BonusAnalyticsResponse,
)
from app.services.analytics_service import AnalyticsService

router = APIRouter()


@router.get("/revenue", response_model=RevenueAnalyticsResponse)
async def get_revenue_analytics(
    start_date: date = Query(..., alias="startDate", description="Start date (ISO 8601)"),
    end_date: date = Query(..., alias="endDate", description="End date (ISO 8601)"),
    currency: Optional[str] = Query(None, description="Currency filter"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    group_by: Optional[AnalyticsPeriod] = Query(None, alias="groupBy"),
    current_user: CurrentUser = Depends(get_current_user),
    analytics_service: AnalyticsService = Depends(get_analytics_service),
):
    """
    Get revenue analytics.
    
    Returns revenue metrics including deposits, withdrawals, GGR, and NGR
    for the specified date range.
    """
    params = RevenueAnalyticsParams(
        startDate=start_date,
        endDate=end_date,
        currency=currency,
        tenantId=tenant_id or current_user.tenant_id,
        groupBy=group_by,
    )
    return await analytics_service.get_revenue_analytics(params)


@router.get("/players", response_model=PlayerAnalyticsResponse)
async def get_player_analytics(
    start_date: date = Query(..., alias="startDate", description="Start date (ISO 8601)"),
    end_date: date = Query(..., alias="endDate", description="End date (ISO 8601)"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    country: Optional[str] = Query(None, description="Country filter"),
    channel: Optional[str] = Query(None, description="Acquisition channel"),
    group_by: Optional[AnalyticsPeriod] = Query(None, alias="groupBy"),
    current_user: CurrentUser = Depends(get_current_user),
    analytics_service: AnalyticsService = Depends(get_analytics_service),
):
    """
    Get player analytics.
    
    Returns player metrics including registrations, active players,
    FTD counts, churn rate, and retention.
    """
    params = PlayerAnalyticsParams(
        startDate=start_date,
        endDate=end_date,
        tenantId=tenant_id or current_user.tenant_id,
        country=country,
        channel=channel,
        groupBy=group_by,
    )
    return await analytics_service.get_player_analytics(params)


@router.get("/games", response_model=GameAnalyticsResponse)
async def get_game_analytics(
    start_date: date = Query(..., alias="startDate", description="Start date (ISO 8601)"),
    end_date: date = Query(..., alias="endDate", description="End date (ISO 8601)"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    provider_code: Optional[str] = Query(None, alias="providerCode", description="Provider code filter"),
    game_type: Optional[str] = Query(None, alias="gameType", description="Game type filter"),
    group_by: Optional[AnalyticsPeriod] = Query(None, alias="groupBy"),
    current_user: CurrentUser = Depends(get_current_user),
    analytics_service: AnalyticsService = Depends(get_analytics_service),
):
    """
    Get game analytics.
    
    Returns game metrics including sessions, bets, wins, GGR,
    and top performing games.
    """
    params = GameAnalyticsParams(
        startDate=start_date,
        endDate=end_date,
        tenantId=tenant_id or current_user.tenant_id,
        providerCode=provider_code,
        gameType=game_type,
        groupBy=group_by,
    )
    return await analytics_service.get_game_analytics(params)


@router.get("/bonuses", response_model=BonusAnalyticsResponse)
async def get_bonus_analytics(
    start_date: date = Query(..., alias="startDate", description="Start date (ISO 8601)"),
    end_date: date = Query(..., alias="endDate", description="End date (ISO 8601)"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    bonus_type: Optional[str] = Query(None, alias="bonusType", description="Bonus type filter"),
    campaign_id: Optional[str] = Query(None, alias="campaignId", description="Campaign ID filter"),
    current_user: CurrentUser = Depends(get_current_user),
    analytics_service: AnalyticsService = Depends(get_analytics_service),
):
    """
    Get bonus analytics.
    
    Returns bonus metrics including awarded bonuses, values,
    conversion rates, and campaign performance.
    """
    params = BonusAnalyticsParams(
        startDate=start_date,
        endDate=end_date,
        tenantId=tenant_id or current_user.tenant_id,
        bonusType=bonus_type,
        campaignId=campaign_id,
    )
    return await analytics_service.get_bonus_analytics(params)
