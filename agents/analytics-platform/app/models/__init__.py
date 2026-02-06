"""Models module for analytics platform."""

from app.models.analytics import (
    AnalyticsPeriod,
    DateRangeParams,
    RevenueAnalyticsParams,
    PlayerAnalyticsParams,
    GameAnalyticsParams,
    BonusAnalyticsParams,
    RevenueSummary,
    PlayerSummary,
    GameSummary,
    BonusSummary,
    TimeSeriesDataPoint,
    CategoryBreakdown,
)
from app.models.report import (
    ReportType,
    ReportFormat,
    ReportStatus,
    ReportRequest,
    ReportResponse,
    SARStatus,
    SARReport,
)
from app.models.db_models import (
    PlayerMetrics,
    RevenueMetrics,
    GameMetrics,
    AffiliateMetrics,
    DashboardSnapshot,
)

__all__ = [
    # Pydantic API models
    "AnalyticsPeriod",
    "DateRangeParams",
    "RevenueAnalyticsParams",
    "PlayerAnalyticsParams",
    "GameAnalyticsParams",
    "BonusAnalyticsParams",
    "RevenueSummary",
    "PlayerSummary",
    "GameSummary",
    "BonusSummary",
    "TimeSeriesDataPoint",
    "CategoryBreakdown",
    "ReportType",
    "ReportFormat",
    "ReportStatus",
    "ReportRequest",
    "ReportResponse",
    "SARStatus",
    "SARReport",
    # SQLAlchemy ORM models
    "PlayerMetrics",
    "RevenueMetrics",
    "GameMetrics",
    "AffiliateMetrics",
    "DashboardSnapshot",
]
