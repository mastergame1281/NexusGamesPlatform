"""Analytics Platform - Main FastAPI application."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.api.v1.router import api_router
from app.core.middleware import TenantMiddleware, AuditMiddleware
from app.db.session import init_db, close_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager for startup/shutdown events."""
    await init_db()
    yield
    await close_db()


def create_application() -> FastAPI:
    """Create and configure the FastAPI application."""
    application = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description="Analytics Platform Service - Data analytics, dashboards, and regulatory reporting with GDPR-compliant PII filtering",
        lifespan=lifespan,
        docs_url="/api/v1/docs" if not settings.is_production else None,
        redoc_url="/api/v1/redoc" if not settings.is_production else None,
        openapi_url="/api/v1/openapi.json" if not settings.is_production else None,
    )

    # Add CORS middleware
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Add custom middleware (order matters - last added runs first)
    application.add_middleware(AuditMiddleware)
    application.add_middleware(TenantMiddleware)

    # Include API router
    application.include_router(api_router, prefix="/api/v1")

    return application


app = create_application()


@app.get("/api/v1/health", tags=["Health"])
async def health_check():
    """Health check endpoint for container orchestration."""
    return {
        "status": "healthy",
        "service": "analytics-platform",
        "version": settings.APP_VERSION,
    }


@app.get("/api/v1/ready", tags=["Health"])
async def readiness_check():
    """Readiness check endpoint for Kubernetes."""
    # In production, this would check database connectivity
    return {
        "status": "ready",
        "service": "analytics-platform",
    }
