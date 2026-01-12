"""Analytics data models matching the existing NestJS DTOs."""
from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class AnalyticsPeriod(str, Enum):
    """Time period grouping for analytics."""
    DAILY = "DAILY"
    WEEKLY = "WEEKLY"
    MONTHLY = "MONTHLY"
    YEARLY = "YEARLY"


class DateRangeParams(BaseModel):
    """Base parameters for date-ranged queries."""
    start_date: date = Field(..., alias="startDate", description="Start date (ISO 8601)")
    end_date: date = Field(..., alias="endDate", description="End date (ISO 8601)")
    tenant_id: Optional[str] = Field(None, alias="tenantId", description="Tenant ID for multi-tenant filtering")
    group_by: Optional[AnalyticsPeriod] = Field(None, alias="groupBy", description="Time period grouping")

    class Config:
        populate_by_name = True


class RevenueAnalyticsParams(DateRangeParams):
    """Parameters for revenue analytics queries."""
    currency: Optional[str] = Field(None, description="Currency filter")


class PlayerAnalyticsParams(DateRangeParams):
    """Parameters for player analytics queries."""
    country: Optional[str] = Field(None, description="Country filter")
    channel: Optional[str] = Field(None, description="Acquisition channel")


class GameAnalyticsParams(DateRangeParams):
    """Parameters for game analytics queries."""
    provider_code: Optional[str] = Field(None, alias="providerCode", description="Provider code filter")
    game_type: Optional[str] = Field(None, alias="gameType", description="Game type filter")


class BonusAnalyticsParams(DateRangeParams):
    """Parameters for bonus analytics queries."""
    bonus_type: Optional[str] = Field(None, alias="bonusType", description="Bonus type filter")
    campaign_id: Optional[str] = Field(None, alias="campaignId", description="Campaign ID filter")


class RevenueSummary(BaseModel):
    """Revenue analytics summary."""
    total_deposits: str = Field(alias="totalDeposits")
    total_withdrawals: str = Field(alias="totalWithdrawals")
    net_revenue: str = Field(alias="netRevenue")
    ggr: str  # Gross Gaming Revenue
    ngr: str  # Net Gaming Revenue
    transaction_count: int = Field(alias="transactionCount")

    class Config:
        populate_by_name = True


class PlayerSummary(BaseModel):
    """Player analytics summary."""
    total_players: int = Field(alias="totalPlayers")
    new_registrations: int = Field(alias="newRegistrations")
    active_player_count: int = Field(alias="activePlayerCount")
    ftd_count: int = Field(alias="ftdCount")  # First Time Depositors
    ftd_amount: str = Field(alias="ftdAmount")
    churn_rate: float = Field(alias="churnRate")
    retention_rate: float = Field(alias="retentionRate")

    class Config:
        populate_by_name = True


class GameSummary(BaseModel):
    """Game analytics summary."""
    total_sessions: int = Field(alias="totalSessions")
    total_bets: str = Field(alias="totalBets")
    total_wins: str = Field(alias="totalWins")
    total_ggr: str = Field(alias="totalGgr")
    unique_players: int = Field(alias="uniquePlayers")
    avg_session_duration: int = Field(alias="avgSessionDuration")
    avg_bet_size: str = Field(alias="avgBetSize")

    class Config:
        populate_by_name = True


class BonusSummary(BaseModel):
    """Bonus analytics summary."""
    total_bonuses_awarded: int = Field(alias="totalBonusesAwarded")
    total_bonus_value: str = Field(alias="totalBonusValue")
    total_bonus_used: str = Field(alias="totalBonusUsed")
    bonus_conversion_rate: float = Field(alias="bonusConversionRate")
    wagering_completion: float = Field(alias="wageringCompletion")
    bonus_cost: str = Field(alias="bonusCost")

    class Config:
        populate_by_name = True


class TimeSeriesDataPoint(BaseModel):
    """Single data point in a time series."""
    date: str
    value: float | str
    label: Optional[str] = None


class CategoryBreakdown(BaseModel):
    """Breakdown by category."""
    category: str
    value: float | str
    percentage: float
    count: Optional[int] = None


class TopGame(BaseModel):
    """Top game analytics."""
    game_id: str = Field(alias="gameId")
    game_name: str = Field(alias="gameName")
    provider_code: str = Field(alias="providerCode")
    sessions: int
    bets: str
    ggr: str
    unique_players: int = Field(alias="uniquePlayers")

    class Config:
        populate_by_name = True


class CampaignPerformance(BaseModel):
    """Campaign performance metrics."""
    campaign_id: str = Field(alias="campaignId")
    campaign_name: str = Field(alias="campaignName")
    bonuses_awarded: int = Field(alias="bonusesAwarded")
    total_value: str = Field(alias="totalValue")
    conversions: int
    roi: float

    class Config:
        populate_by_name = True


class RevenueAnalyticsResponse(BaseModel):
    """Full revenue analytics response."""
    period: Dict[str, str]
    currency: str
    summary: RevenueSummary
    time_series: List[TimeSeriesDataPoint] = Field(alias="timeSeries")
    by_payment_method: List[CategoryBreakdown] = Field(alias="byPaymentMethod")
    by_player_segment: List[CategoryBreakdown] = Field(alias="byPlayerSegment")

    class Config:
        populate_by_name = True


class PlayerAnalyticsResponse(BaseModel):
    """Full player analytics response."""
    period: Dict[str, str]
    summary: PlayerSummary
    time_series: List[TimeSeriesDataPoint] = Field(alias="timeSeries")
    by_country: List[CategoryBreakdown] = Field(alias="byCountry")
    by_acquisition_channel: List[CategoryBreakdown] = Field(alias="byAcquisitionChannel")
    retention_cohort: List[Any] = Field(alias="retentionCohort")

    class Config:
        populate_by_name = True


class GameAnalyticsResponse(BaseModel):
    """Full game analytics response."""
    period: Dict[str, str]
    summary: GameSummary
    top_games: List[TopGame] = Field(alias="topGames")
    by_provider: List[CategoryBreakdown] = Field(alias="byProvider")
    by_category: List[CategoryBreakdown] = Field(alias="byCategory")

    class Config:
        populate_by_name = True


class BonusAnalyticsResponse(BaseModel):
    """Full bonus analytics response."""
    period: Dict[str, str]
    summary: BonusSummary
    by_campaign: List[CampaignPerformance] = Field(alias="byCampaign")
    by_type: List[CategoryBreakdown] = Field(alias="byType")

    class Config:
        populate_by_name = True
