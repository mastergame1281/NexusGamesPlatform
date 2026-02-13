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
# Analytics endpoints: /api/v1/analytics/revenue, /api/v1/analytics/players, etc.
api_router.include_router(
    analytics_router,
    prefix="/analytics",
    tags=["Analytics"],
)
# Dashboard endpoints nested under analytics to match Kong routing:
# Kong transforms /analytics/dashboard/* -> /api/v1/analytics/dashboard/*
api_router.include_router(
    dashboards_router,
    prefix="/analytics/dashboard",
    tags=["Dashboard"],
)
# Reports endpoints nested under analytics to match Kong routing:
# Kong transforms /analytics/reports/* -> /api/v1/analytics/reports/*
api_router.include_router(
    reports_router,
    prefix="/analytics/reports",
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
