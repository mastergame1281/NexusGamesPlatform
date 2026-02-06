"""
Analytics service for querying pre-aggregated metrics from PostgreSQL.

Replaces the mock data implementation with real database queries
against player_metrics, revenue_metrics, game_metrics, and affiliate_metrics.
"""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional
import logging

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.analytics import (
    AnalyticsPeriod,
    RevenueAnalyticsParams,
    PlayerAnalyticsParams,
    GameAnalyticsParams,
    BonusAnalyticsParams,
    RevenueAnalyticsResponse,
    PlayerAnalyticsResponse,
    GameAnalyticsResponse,
    BonusAnalyticsResponse,
    RevenueSummary,
    PlayerSummary,
    GameSummary,
    BonusSummary,
    TimeSeriesDataPoint,
    CategoryBreakdown,
    TopGame,
    CampaignPerformance,
)
from app.core.pii_filter import PIIFilter
from app.config import settings

logger = logging.getLogger(__name__)

# Map API period enum to DB period_type value
PERIOD_TYPE_MAP = {
    AnalyticsPeriod.DAILY: "daily",
    AnalyticsPeriod.WEEKLY: "weekly",
    AnalyticsPeriod.MONTHLY: "monthly",
    AnalyticsPeriod.YEARLY: "yearly",
    None: "daily",
}


def _fmt(val: Optional[Decimal]) -> str:
    """Format a Decimal or None to a string with 2 decimal places."""
    if val is None:
        return "0.00"
    return f"{val:.2f}"


class AnalyticsService:
    """
    Service for generating analytics data from the metrics tables.

    All queries are multi-tenant filtered. The service reads
    from pre-aggregated tables populated by the Kafka consumer.
    """

    def __init__(
        self,
        db: Optional[AsyncSession] = None,
        pii_filter: Optional[PIIFilter] = None,
    ):
        self.db = db
        self.pii_filter = pii_filter or PIIFilter(salt=settings.PII_SALT)

    # ------------------------------------------------------------------
    # Revenue Analytics
    # ------------------------------------------------------------------
    async def get_revenue_analytics(
        self,
        params: RevenueAnalyticsParams,
    ) -> RevenueAnalyticsResponse:
        """Get revenue analytics for the specified period."""
        tenant_id = params.tenant_id or "default"
        period_type = PERIOD_TYPE_MAP.get(params.group_by, "daily")
        currency = params.currency or "USD"
        logger.info(
            f"Fetching revenue analytics: tenant={tenant_id} "
            f"from={params.start_date} to={params.end_date}"
        )

        if self.db is None:
            return self._empty_revenue_response(params)

        # Summary query
        summary_row = await self.db.execute(
            text("""
                SELECT
                    COALESCE(SUM(total_deposits), 0) AS total_deposits,
                    COALESCE(SUM(total_withdrawals), 0) AS total_withdrawals,
                    COALESCE(SUM(net_deposits), 0) AS net_revenue,
                    COALESCE(SUM(ggr), 0) AS ggr,
                    COALESCE(SUM(ngr), 0) AS ngr,
                    COALESCE(SUM(transaction_count), 0) AS transaction_count
                FROM revenue_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND currency = :currency
                  AND period_date >= :start_date
                  AND period_date <= :end_date
            """),
            {
                "tenant_id": tenant_id,
                "period_type": period_type,
                "currency": currency,
                "start_date": datetime.combine(params.start_date, datetime.min.time(), tzinfo=timezone.utc),
                "end_date": datetime.combine(params.end_date, datetime.max.time(), tzinfo=timezone.utc),
            },
        )
        row = summary_row.mappings().first()

        # Time series query
        ts_rows = await self.db.execute(
            text("""
                SELECT period_date, total_deposits, ggr
                FROM revenue_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND currency = :currency
                  AND period_date >= :start_date
                  AND period_date <= :end_date
                ORDER BY period_date
            """),
            {
                "tenant_id": tenant_id,
                "period_type": period_type,
                "currency": currency,
                "start_date": datetime.combine(params.start_date, datetime.min.time(), tzinfo=timezone.utc),
                "end_date": datetime.combine(params.end_date, datetime.max.time(), tzinfo=timezone.utc),
            },
        )

        time_series = [
            TimeSeriesDataPoint(
                date=r["period_date"].strftime("%Y-%m-%d"),
                value=float(r["ggr"]),
                label="GGR",
            )
            for r in ts_rows.mappings()
        ]

        return RevenueAnalyticsResponse(
            period={
                "startDate": params.start_date.isoformat(),
                "endDate": params.end_date.isoformat(),
            },
            currency=currency,
            summary=RevenueSummary(
                totalDeposits=_fmt(row["total_deposits"]) if row else "0.00",
                totalWithdrawals=_fmt(row["total_withdrawals"]) if row else "0.00",
                netRevenue=_fmt(row["net_revenue"]) if row else "0.00",
                ggr=_fmt(row["ggr"]) if row else "0.00",
                ngr=_fmt(row["ngr"]) if row else "0.00",
                transactionCount=int(row["transaction_count"]) if row else 0,
            ),
            timeSeries=time_series,
            byPaymentMethod=[],
            byPlayerSegment=[],
        )

    # ------------------------------------------------------------------
    # Player Analytics
    # ------------------------------------------------------------------
    async def get_player_analytics(
        self,
        params: PlayerAnalyticsParams,
    ) -> PlayerAnalyticsResponse:
        """Get player analytics for the specified period."""
        tenant_id = params.tenant_id or "default"
        period_type = PERIOD_TYPE_MAP.get(params.group_by, "daily")
        logger.info(
            f"Fetching player analytics: tenant={tenant_id} "
            f"from={params.start_date} to={params.end_date}"
        )

        if self.db is None:
            return self._empty_player_response(params)

        summary_row = await self.db.execute(
            text("""
                SELECT
                    COALESCE(SUM(new_registrations), 0) AS new_registrations,
                    COALESCE(MAX(total_players), 0) AS total_players,
                    COALESCE(SUM(active_players), 0) AS active_players,
                    COALESCE(SUM(ftd_count), 0) AS ftd_count,
                    COALESCE(SUM(ftd_amount), 0) AS ftd_amount,
                    COALESCE(AVG(churn_rate), 0) AS churn_rate,
                    COALESCE(AVG(retention_rate), 0) AS retention_rate
                FROM player_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND period_date >= :start_date
                  AND period_date <= :end_date
            """),
            {
                "tenant_id": tenant_id,
                "period_type": period_type,
                "start_date": datetime.combine(params.start_date, datetime.min.time(), tzinfo=timezone.utc),
                "end_date": datetime.combine(params.end_date, datetime.max.time(), tzinfo=timezone.utc),
            },
        )
        row = summary_row.mappings().first()

        # Time series
        ts_rows = await self.db.execute(
            text("""
                SELECT period_date, new_registrations, active_players
                FROM player_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND period_date >= :start_date
                  AND period_date <= :end_date
                ORDER BY period_date
            """),
            {
                "tenant_id": tenant_id,
                "period_type": period_type,
                "start_date": datetime.combine(params.start_date, datetime.min.time(), tzinfo=timezone.utc),
                "end_date": datetime.combine(params.end_date, datetime.max.time(), tzinfo=timezone.utc),
            },
        )
        time_series = [
            TimeSeriesDataPoint(
                date=r["period_date"].strftime("%Y-%m-%d"),
                value=r["active_players"],
                label="Active Players",
            )
            for r in ts_rows.mappings()
        ]

        return PlayerAnalyticsResponse(
            period={
                "startDate": params.start_date.isoformat(),
                "endDate": params.end_date.isoformat(),
            },
            summary=PlayerSummary(
                totalPlayers=int(row["total_players"]) if row else 0,
                newRegistrations=int(row["new_registrations"]) if row else 0,
                activePlayerCount=int(row["active_players"]) if row else 0,
                ftdCount=int(row["ftd_count"]) if row else 0,
                ftdAmount=_fmt(row["ftd_amount"]) if row else "0.00",
                churnRate=float(row["churn_rate"]) if row else 0.0,
                retentionRate=float(row["retention_rate"]) if row else 0.0,
            ),
            timeSeries=time_series,
            byCountry=[],
            byAcquisitionChannel=[],
            retentionCohort=[],
        )

    # ------------------------------------------------------------------
    # Game Analytics
    # ------------------------------------------------------------------
    async def get_game_analytics(
        self,
        params: GameAnalyticsParams,
    ) -> GameAnalyticsResponse:
        """Get game analytics for the specified period."""
        tenant_id = params.tenant_id or "default"
        period_type = PERIOD_TYPE_MAP.get(params.group_by, "daily")
        logger.info(
            f"Fetching game analytics: tenant={tenant_id} "
            f"from={params.start_date} to={params.end_date}"
        )

        if self.db is None:
            return self._empty_game_response(params)

        # Build filter conditions
        extra_where = ""
        bind_params: Dict[str, Any] = {
            "tenant_id": tenant_id,
            "period_type": period_type,
            "start_date": datetime.combine(params.start_date, datetime.min.time(), tzinfo=timezone.utc),
            "end_date": datetime.combine(params.end_date, datetime.max.time(), tzinfo=timezone.utc),
        }
        if params.provider_code:
            extra_where += " AND provider_code = :provider_code"
            bind_params["provider_code"] = params.provider_code
        if params.game_type:
            extra_where += " AND game_type = :game_type"
            bind_params["game_type"] = params.game_type

        # Summary
        summary_row = await self.db.execute(
            text(f"""
                SELECT
                    COALESCE(SUM(total_sessions), 0) AS total_sessions,
                    COALESCE(SUM(total_bets), 0) AS total_bets,
                    COALESCE(SUM(total_wins), 0) AS total_wins,
                    COALESCE(SUM(total_ggr), 0) AS total_ggr,
                    COALESCE(SUM(unique_players), 0) AS unique_players,
                    COALESCE(AVG(avg_session_duration_seconds), 0) AS avg_session_duration,
                    COALESCE(SUM(bet_count), 0) AS bet_count
                FROM game_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND period_date >= :start_date
                  AND period_date <= :end_date
                  AND game_id IS NOT NULL
                  {extra_where}
            """),
            bind_params,
        )
        row = summary_row.mappings().first()
        bet_count = int(row["bet_count"]) if row else 0
        total_bets_val = row["total_bets"] if row else Decimal("0")
        avg_bet = (total_bets_val / bet_count) if bet_count > 0 else Decimal("0")

        # Top games
        top_rows = await self.db.execute(
            text(f"""
                SELECT
                    game_id, game_name, provider_code,
                    SUM(total_sessions) AS sessions,
                    SUM(total_bets) AS bets,
                    SUM(total_ggr) AS ggr,
                    SUM(unique_players) AS unique_players
                FROM game_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND period_date >= :start_date
                  AND period_date <= :end_date
                  AND game_id IS NOT NULL
                  {extra_where}
                GROUP BY game_id, game_name, provider_code
                ORDER BY ggr DESC
                LIMIT 10
            """),
            bind_params,
        )
        top_games = [
            TopGame(
                gameId=r["game_id"],
                gameName=r["game_name"] or r["game_id"],
                providerCode=r["provider_code"] or "unknown",
                sessions=int(r["sessions"]),
                bets=_fmt(r["bets"]),
                ggr=_fmt(r["ggr"]),
                uniquePlayers=int(r["unique_players"]),
            )
            for r in top_rows.mappings()
        ]

        # By provider
        provider_rows = await self.db.execute(
            text(f"""
                SELECT
                    provider_code AS category,
                    SUM(total_ggr) AS value,
                    SUM(total_sessions) AS count
                FROM game_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND period_date >= :start_date
                  AND period_date <= :end_date
                  AND game_id IS NOT NULL
                  AND provider_code IS NOT NULL
                  {extra_where}
                GROUP BY provider_code
                ORDER BY value DESC
            """),
            bind_params,
        )
        total_ggr_all = float(row["total_ggr"]) if row and row["total_ggr"] else 1.0
        by_provider = [
            CategoryBreakdown(
                category=r["category"] or "unknown",
                value=float(r["value"]),
                percentage=round(float(r["value"]) / total_ggr_all * 100, 2) if total_ggr_all else 0.0,
                count=int(r["count"]),
            )
            for r in provider_rows.mappings()
        ]

        return GameAnalyticsResponse(
            period={
                "startDate": params.start_date.isoformat(),
                "endDate": params.end_date.isoformat(),
            },
            summary=GameSummary(
                totalSessions=int(row["total_sessions"]) if row else 0,
                totalBets=_fmt(row["total_bets"]) if row else "0.00",
                totalWins=_fmt(row["total_wins"]) if row else "0.00",
                totalGgr=_fmt(row["total_ggr"]) if row else "0.00",
                uniquePlayers=int(row["unique_players"]) if row else 0,
                avgSessionDuration=int(row["avg_session_duration"]) if row else 0,
                avgBetSize=_fmt(avg_bet),
            ),
            topGames=top_games,
            byProvider=by_provider,
            byCategory=[],
        )

    # ------------------------------------------------------------------
    # Bonus Analytics (still partially stubbed; no dedicated table yet)
    # ------------------------------------------------------------------
    async def get_bonus_analytics(
        self,
        params: BonusAnalyticsParams,
    ) -> BonusAnalyticsResponse:
        """Get bonus analytics for the specified period."""
        logger.info(f"Fetching bonus analytics from {params.start_date} to {params.end_date}")

        if self.db is None:
            return self._empty_bonus_response(params)

        # Bonus data comes from revenue_metrics.bonus_cost
        tenant_id = params.tenant_id or "default"
        period_type = PERIOD_TYPE_MAP.get(params.group_by, "daily")

        bonus_row = await self.db.execute(
            text("""
                SELECT COALESCE(SUM(bonus_cost), 0) AS bonus_cost
                FROM revenue_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND period_date >= :start_date
                  AND period_date <= :end_date
            """),
            {
                "tenant_id": tenant_id,
                "period_type": period_type,
                "start_date": datetime.combine(params.start_date, datetime.min.time(), tzinfo=timezone.utc),
                "end_date": datetime.combine(params.end_date, datetime.max.time(), tzinfo=timezone.utc),
            },
        )
        row = bonus_row.mappings().first()

        return BonusAnalyticsResponse(
            period={
                "startDate": params.start_date.isoformat(),
                "endDate": params.end_date.isoformat(),
            },
            summary=BonusSummary(
                totalBonusesAwarded=0,
                totalBonusValue="0.00",
                totalBonusUsed="0.00",
                bonusConversionRate=0.0,
                wageringCompletion=0.0,
                bonusCost=_fmt(row["bonus_cost"]) if row else "0.00",
            ),
            byCampaign=[],
            byType=[],
        )

    # ------------------------------------------------------------------
    # Empty response factories (used when DB is unavailable)
    # ------------------------------------------------------------------
    def _empty_revenue_response(self, params: RevenueAnalyticsParams) -> RevenueAnalyticsResponse:
        return RevenueAnalyticsResponse(
            period={"startDate": params.start_date.isoformat(), "endDate": params.end_date.isoformat()},
            currency=params.currency or "USD",
            summary=RevenueSummary(
                totalDeposits="0.00", totalWithdrawals="0.00", netRevenue="0.00",
                ggr="0.00", ngr="0.00", transactionCount=0,
            ),
            timeSeries=[], byPaymentMethod=[], byPlayerSegment=[],
        )

    def _empty_player_response(self, params: PlayerAnalyticsParams) -> PlayerAnalyticsResponse:
        return PlayerAnalyticsResponse(
            period={"startDate": params.start_date.isoformat(), "endDate": params.end_date.isoformat()},
            summary=PlayerSummary(
                totalPlayers=0, newRegistrations=0, activePlayerCount=0,
                ftdCount=0, ftdAmount="0.00", churnRate=0.0, retentionRate=0.0,
            ),
            timeSeries=[], byCountry=[], byAcquisitionChannel=[], retentionCohort=[],
        )

    def _empty_game_response(self, params: GameAnalyticsParams) -> GameAnalyticsResponse:
        return GameAnalyticsResponse(
            period={"startDate": params.start_date.isoformat(), "endDate": params.end_date.isoformat()},
            summary=GameSummary(
                totalSessions=0, totalBets="0.00", totalWins="0.00", totalGgr="0.00",
                uniquePlayers=0, avgSessionDuration=0, avgBetSize="0.00",
            ),
            topGames=[], byProvider=[], byCategory=[],
        )

    def _empty_bonus_response(self, params: BonusAnalyticsParams) -> BonusAnalyticsResponse:
        return BonusAnalyticsResponse(
            period={"startDate": params.start_date.isoformat(), "endDate": params.end_date.isoformat()},
            summary=BonusSummary(
                totalBonusesAwarded=0, totalBonusValue="0.00", totalBonusUsed="0.00",
                bonusConversionRate=0.0, wageringCompletion=0.0, bonusCost="0.00",
            ),
            byCampaign=[], byType=[],
        )
