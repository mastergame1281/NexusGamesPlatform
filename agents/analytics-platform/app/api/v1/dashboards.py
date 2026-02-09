"""Dashboard API endpoints."""
from datetime import date
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Query

from app.api.deps import (
    get_dashboard_service,
    get_current_user,
    CurrentUser,
)
from app.services.dashboard_service import DashboardService

router = APIRouter()


@router.get("/realtime")
async def get_realtime(
    current_user: CurrentUser = Depends(get_current_user),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> Dict[str, Any]:
    """
    Get real-time dashboard statistics. Polled every 30 seconds by the frontend.

    Returns: activePlayers, revenueToday, betsPerMinute, ggr,
             depositsToday, withdrawalsToday, activeGames, timestamp
    """
    return await dashboard_service.get_realtime(
        tenant_id=current_user.tenant_id,
    )


@router.get("/overview")
async def get_overview(
    start_date: Optional[date] = Query(None, alias="startDate"),
    end_date: Optional[date] = Query(None, alias="endDate"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    currency: Optional[str] = Query(None),
    current_user: CurrentUser = Depends(get_current_user),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> Dict[str, Any]:
    """
    Get dashboard overview with aggregate metrics.

    Returns: totalRevenue, totalPlayers, activePlayers, totalBets,
             ggr, ngr, depositsTotal, withdrawalsTotal, conversionRate, period
    """
    return await dashboard_service.get_overview(
        tenant_id=tenant_id or current_user.tenant_id,
        start_date=start_date,
        end_date=end_date,
        currency=currency,
    )


@router.get("/kpi")
async def get_kpi(
    start_date: Optional[date] = Query(None, alias="startDate"),
    end_date: Optional[date] = Query(None, alias="endDate"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    currency: Optional[str] = Query(None),
    current_user: CurrentUser = Depends(get_current_user),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> Dict[str, Any]:
    """
    Get KPI summary with trend comparison against previous period.

    Returns: kpis (array of KPI objects), period
    """
    return await dashboard_service.get_kpi(
        tenant_id=tenant_id or current_user.tenant_id,
        start_date=start_date,
        end_date=end_date,
        currency=currency,
    )


@router.get("/widgets/{widget_id}")
async def get_widget(
    widget_id: str,
    start_date: Optional[date] = Query(None, alias="startDate"),
    end_date: Optional[date] = Query(None, alias="endDate"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    currency: Optional[str] = Query(None),
    current_user: CurrentUser = Depends(get_current_user),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> Dict[str, Any]:
    """
    Get specific widget data.

    Returns: widgetId, title, type, data, config
    """
    return await dashboard_service.get_widget(
        widget_id=widget_id,
        tenant_id=tenant_id or current_user.tenant_id,
        start_date=start_date,
        end_date=end_date,
        currency=currency,
    )
