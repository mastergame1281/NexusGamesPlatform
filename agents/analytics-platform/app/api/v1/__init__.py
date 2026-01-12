"""API v1 endpoints."""

from app.api.v1.router import api_router
from app.api.v1.analytics import router as analytics_router
from app.api.v1.dashboards import router as dashboards_router
from app.api.v1.reports import router as reports_router

__all__ = ["api_router", "analytics_router", "dashboards_router", "reports_router"]
