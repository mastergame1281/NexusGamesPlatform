"""Main API v1 router."""
from fastapi import APIRouter

from app.api.v1.analytics import router as analytics_router
from app.api.v1.dashboards import router as dashboards_router
from app.api.v1.reports import router as reports_router
from app.api.v1.risk import router as risk_router
from app.api.v1.affiliates import router as affiliates_router
from app.api.v1.websocket import router as websocket_router

api_router = APIRouter()

# Include sub-routers
api_router.include_router(
    analytics_router,
    prefix="/analytics",
    tags=["Analytics"],
)
api_router.include_router(
    dashboards_router,
    prefix="/dashboard",
    tags=["Dashboard"],
)
api_router.include_router(
    reports_router,
    prefix="/reports",
    tags=["Reports"],
)
api_router.include_router(
    risk_router,
    tags=["Risk Assessment"],
)
api_router.include_router(
    affiliates_router,
    prefix="/analytics/affiliates",
    tags=["Affiliate Analytics"],
)
api_router.include_router(
    websocket_router,
    tags=["WebSocket"],
)
