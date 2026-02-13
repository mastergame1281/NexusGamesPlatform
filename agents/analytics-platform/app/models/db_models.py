"""
SQLAlchemy ORM models for analytics metrics tables.

These tables store pre-aggregated metrics computed from Kafka events.
Raw events are stored by data-hub-go; these are the materialized summaries.
"""

from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    Float,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB

from app.db.session import Base


class PlayerMetrics(Base):
    """
    Aggregated player metrics per tenant per period.

    Populated by consuming events from nexusgames.events.player
    and nexusgames.events.session topics.
    """

    __tablename__ = "player_metrics"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    tenant_id = Column(String(64), nullable=False, index=True)
    period_date = Column(DateTime(timezone=True), nullable=False, index=True)
    period_type = Column(
        String(16), nullable=False, default="daily"
    )  # daily, weekly, monthly, yearly

    # Registration metrics
    new_registrations = Column(Integer, nullable=False, default=0)
    total_players = Column(Integer, nullable=False, default=0)

    # Activity metrics
    active_players = Column(Integer, nullable=False, default=0)
    unique_logins = Column(Integer, nullable=False, default=0)
    total_sessions = Column(Integer, nullable=False, default=0)
    avg_session_duration_seconds = Column(Float, nullable=False, default=0.0)

    # Deposit metrics
    ftd_count = Column(Integer, nullable=False, default=0)  # First Time Depositors
    ftd_amount = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    depositing_players = Column(Integer, nullable=False, default=0)

    # Retention & churn
    retention_rate = Column(Float, nullable=False, default=0.0)
    churn_rate = Column(Float, nullable=False, default=0.0)
    returning_players = Column(Integer, nullable=False, default=0)
    churned_players = Column(Integer, nullable=False, default=0)

    # Geo breakdown (top countries as JSON)
    country_breakdown = Column(JSONB, nullable=True)

    # Acquisition channel breakdown
    channel_breakdown = Column(JSONB, nullable=True)

    # Timestamps
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        UniqueConstraint("tenant_id", "period_date", "period_type", name="uq_player_metrics_period"),
        Index("idx_player_metrics_tenant_period", "tenant_id", "period_date", "period_type"),
    )


class RevenueMetrics(Base):
    """
    Aggregated revenue metrics per tenant per period.

    Populated by consuming events from nexusgames.events.transaction topic.
    """

    __tablename__ = "revenue_metrics"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    tenant_id = Column(String(64), nullable=False, index=True)
    period_date = Column(DateTime(timezone=True), nullable=False, index=True)
    period_type = Column(String(16), nullable=False, default="daily")
    currency = Column(String(3), nullable=False, default="USD")

    # Deposit / Withdrawal
    total_deposits = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    total_withdrawals = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    deposit_count = Column(Integer, nullable=False, default=0)
    withdrawal_count = Column(Integer, nullable=False, default=0)
    net_deposits = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))

    # Gaming revenue
    total_bets = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    total_wins = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    ggr = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    ngr = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    bonus_cost = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))

    # Transaction count
    transaction_count = Column(Integer, nullable=False, default=0)

    # Breakdown
    payment_method_breakdown = Column(JSONB, nullable=True)
    player_segment_breakdown = Column(JSONB, nullable=True)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        UniqueConstraint(
            "tenant_id", "period_date", "period_type", "currency",
            name="uq_revenue_metrics_period",
        ),
        Index("idx_revenue_metrics_tenant_period", "tenant_id", "period_date", "period_type"),
    )


class GameMetrics(Base):
    """
    Aggregated game metrics per tenant per period.

    Populated by consuming events from nexusgames.events.game topic.
    """

    __tablename__ = "game_metrics"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    tenant_id = Column(String(64), nullable=False, index=True)
    period_date = Column(DateTime(timezone=True), nullable=False, index=True)
    period_type = Column(String(16), nullable=False, default="daily")

    # Game identification (nullable for aggregated totals)
    game_id = Column(String(128), nullable=True, index=True)
    game_name = Column(String(256), nullable=True)
    provider_code = Column(String(64), nullable=True, index=True)
    game_type = Column(String(32), nullable=True)  # slots, table_games, live_casino, etc.

    # Session metrics
    total_sessions = Column(Integer, nullable=False, default=0)
    unique_players = Column(Integer, nullable=False, default=0)
    avg_session_duration_seconds = Column(Float, nullable=False, default=0.0)

    # Betting metrics
    total_bets = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    total_wins = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    total_ggr = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    bet_count = Column(Integer, nullable=False, default=0)
    avg_bet_size = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    win_rate = Column(Float, nullable=False, default=0.0)

    # Provider breakdown (only when game_id is NULL = aggregated row)
    provider_breakdown = Column(JSONB, nullable=True)
    category_breakdown = Column(JSONB, nullable=True)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        UniqueConstraint(
            "tenant_id", "period_date", "period_type", "game_id",
            name="uq_game_metrics_period",
        ),
        Index("idx_game_metrics_tenant_period", "tenant_id", "period_date", "period_type"),
        Index("idx_game_metrics_game", "tenant_id", "game_id", "period_date"),
    )


class AffiliateMetrics(Base):
    """
    Aggregated affiliate/partner metrics per tenant per period.

    Populated by consuming events tagged with affiliate tracking data.
    """

    __tablename__ = "affiliate_metrics"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    tenant_id = Column(String(64), nullable=False, index=True)
    period_date = Column(DateTime(timezone=True), nullable=False, index=True)
    period_type = Column(String(16), nullable=False, default="daily")

    # Affiliate identification (nullable for tenant-wide totals)
    affiliate_id = Column(String(128), nullable=True, index=True)
    affiliate_name = Column(String(256), nullable=True)

    # Player acquisition
    registrations = Column(Integer, nullable=False, default=0)
    ftd_count = Column(Integer, nullable=False, default=0)
    ftd_amount = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    active_players = Column(Integer, nullable=False, default=0)

    # Revenue attributed
    total_deposits = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    total_ggr = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    total_ngr = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))

    # Commission
    commission_earned = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    commission_type = Column(String(32), nullable=True)  # cpa, rev_share, hybrid
    commission_rate = Column(Float, nullable=True)

    # Performance
    conversion_rate = Column(Float, nullable=False, default=0.0)
    player_value = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        UniqueConstraint(
            "tenant_id", "period_date", "period_type", "affiliate_id",
            name="uq_affiliate_metrics_period",
        ),
        Index("idx_affiliate_metrics_tenant_period", "tenant_id", "period_date", "period_type"),
        Index("idx_affiliate_metrics_affiliate", "tenant_id", "affiliate_id", "period_date"),
    )


class DashboardSnapshot(Base):
    """
    Point-in-time dashboard snapshots for fast retrieval.

    Written periodically (every 5 minutes) by a background task,
    aggregating real-time data from Redis and the metrics tables.
    """

    __tablename__ = "dashboard_snapshots"

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    tenant_id = Column(String(64), nullable=False, index=True)
    snapshot_time = Column(DateTime(timezone=True), nullable=False, index=True)

    # Real-time KPIs
    online_players = Column(Integer, nullable=False, default=0)
    active_sessions = Column(Integer, nullable=False, default=0)

    # Today's metrics
    revenue_today = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    deposits_today = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    deposit_count_today = Column(Integer, nullable=False, default=0)
    withdrawals_today = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    ggr_today = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    registrations_today = Column(Integer, nullable=False, default=0)
    ftd_today = Column(Integer, nullable=False, default=0)
    active_players_today = Column(Integer, nullable=False, default=0)

    # Comparison (yesterday)
    revenue_yesterday = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    deposits_yesterday = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))

    # Week / month
    revenue_this_week = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))
    revenue_this_month = Column(Numeric(18, 2), nullable=False, default=Decimal("0.00"))

    # Trends (percentage change)
    revenue_trend = Column(Float, nullable=False, default=0.0)
    player_trend = Column(Float, nullable=False, default=0.0)

    # Alerts summary
    pending_alerts = Column(Integer, nullable=False, default=0)
    high_priority_alerts = Column(Integer, nullable=False, default=0)

    # Full widget data as JSON
    widget_data = Column(JSONB, nullable=True)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (
        Index("idx_dashboard_snapshot_tenant_time", "tenant_id", "snapshot_time"),
    )
