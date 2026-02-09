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


@router.get("/overview")
async def get_overview(
    start_date: Optional[date] = Query(None, alias="startDate"),
    end_date: Optional[date] = Query(None, alias="endDate"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    current_user: CurrentUser = Depends(get_current_user),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> Dict[str, Any]:
    """
    Get dashboard overview with all widgets.

    Returns a complete dashboard view with revenue, player,
    game, and alert widgets.
    """
    return await dashboard_service.get_dashboard_overview(
        tenant_id=tenant_id or current_user.tenant_id
    )


@router.get("/widgets/{widget_id}")
async def get_widget(
    widget_id: str,
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    current_user: CurrentUser = Depends(get_current_user),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> Dict[str, Any]:
    """
    Get specific widget data.

    Available widgets: revenue, players, games, alerts
    """
    return await dashboard_service.get_widget(
        widget_id=widget_id,
        tenant_id=tenant_id or current_user.tenant_id,
    )


@router.get("/kpi")
async def get_kpi_summary(
    start_date: Optional[date] = Query(None, alias="startDate"),
    end_date: Optional[date] = Query(None, alias="endDate"),
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    current_user: CurrentUser = Depends(get_current_user),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> Dict[str, Any]:
    """
    Get KPI summary for quick stats.

    Returns key performance indicators including daily revenue,
    active players, and conversion rates.
    """
    return await dashboard_service.get_kpi_summary(
        tenant_id=tenant_id or current_user.tenant_id
    )


@router.get("/realtime")
async def get_real_time_stats(
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    current_user: CurrentUser = Depends(get_current_user),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> Dict[str, Any]:
    """
    Get real-time statistics.

    Returns live metrics including online players,
    active sessions, and recent activity.
    """
    return await dashboard_service.get_real_time_stats(
        tenant_id=tenant_id or current_user.tenant_id
    )


@router.get("")
async def get_combined_dashboard(
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    current_user: CurrentUser = Depends(get_current_user),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> Dict[str, Any]:
    """
    Get combined dashboard data.

    Returns all KPIs, real-time stats, and widget data in a single response.
    This is the recommended endpoint for populating a full dashboard view.
    """
    return await dashboard_service.get_combined_dashboard(
        tenant_id=tenant_id or current_user.tenant_id
    )
