"""Analytics Platform - Main FastAPI application."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.api.v1.router import api_router
from app.core.middleware import TenantMiddleware, AuditMiddleware
from app.db.session import init_db, close_db
from app.consumers.event_consumer import get_event_consumer

logger = logging.getLogger(__name__)

# Configure root logger
logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager for startup/shutdown events."""
    # Startup
    await init_db()

    # Start Kafka consumer (only if brokers are configured)
    consumer = get_event_consumer()
    if settings.KAFKA_BROKERS and settings.KAFKA_BROKERS != "localhost:9092":
        try:
            await consumer.start()
            logger.info("Kafka event consumer started")
        except Exception as e:
            logger.warning(f"Kafka consumer failed to start (non-fatal): {e}")
    else:
        logger.info("Kafka consumer skipped (no production brokers configured)")

    yield

    # Shutdown
    if consumer.is_running:
        await consumer.stop()
        logger.info("Kafka event consumer stopped")
    await close_db()


def create_application() -> FastAPI:
    """Create and configure the FastAPI application."""
    application = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "Analytics Platform Service - Data analytics, dashboards, "
            "real-time KPIs, affiliate metrics, and regulatory reporting "
            "with GDPR-compliant PII filtering and multi-tenant support."
        ),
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
    consumer = get_event_consumer()
    return {
        "status": "healthy",
        "service": "analytics-platform",
        "version": settings.APP_VERSION,
        "kafka_consumer": consumer.stats,
    }


@app.get("/api/v1/ready", tags=["Health"])
async def readiness_check():
    """Readiness check endpoint for Kubernetes."""
    return {
        "status": "ready",
        "service": "analytics-platform",
    }
