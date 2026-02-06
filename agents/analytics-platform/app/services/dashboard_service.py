"""
Dashboard service for KPIs, real-time stats, and combined dashboard data.

Reads from dashboard_snapshots table and falls back to
direct queries on metrics tables when no snapshot is available.
"""

from datetime import datetime, date, timedelta, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional
import logging

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings

logger = logging.getLogger(__name__)


def _fmt(val) -> str:
    if val is None:
        return "0.00"
    return f"{val:.2f}"


class DashboardService:
    """
    Service for dashboard data and KPIs.

    Provides:
    - Real-time statistics (from latest snapshot or live query)
    - KPI summaries
    - Widget data for dashboards
    - Combined dashboard endpoint
    """

    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db

    async def get_dashboard_overview(
        self,
        tenant_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Get complete dashboard overview with all widgets."""
        tid = tenant_id or "default"
        logger.info(f"Fetching dashboard overview for tenant: {tid}")

        return {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "tenantId": tid,
            "widgets": {
                "revenue": await self.get_widget("revenue", tid),
                "players": await self.get_widget("players", tid),
                "games": await self.get_widget("games", tid),
                "alerts": await self.get_widget("alerts", tid),
            },
        }

    async def get_widget(
        self,
        widget_id: str,
        tenant_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Get data for a specific widget."""
        tid = tenant_id or "default"
        logger.info(f"Fetching widget {widget_id} for tenant: {tid}")

        widgets = {
            "revenue": self._get_revenue_widget,
            "players": self._get_players_widget,
            "games": self._get_games_widget,
            "alerts": self._get_alerts_widget,
        }

        if widget_id in widgets:
            return await widgets[widget_id](tid)

        return {"error": f"Widget {widget_id} not found"}

    async def get_kpi_summary(
        self,
        tenant_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Get KPI summary for quick stats."""
        tid = tenant_id or "default"
        logger.info(f"Fetching KPI summary for tenant: {tid}")

        if self.db is None:
            return self._empty_kpi(tid)

        today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        tomorrow = today + timedelta(days=1)

        # Today's revenue
        rev_row = await self.db.execute(
            text("""
                SELECT
                    COALESCE(SUM(total_deposits), 0) AS daily_deposits,
                    COALESCE(SUM(ggr), 0) AS daily_revenue,
                    COALESCE(SUM(deposit_count), 0) AS daily_deposit_count
                FROM revenue_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = 'daily'
                  AND period_date >= :today
                  AND period_date < :tomorrow
            """),
            {"tenant_id": tid, "today": today, "tomorrow": tomorrow},
        )
        rev = rev_row.mappings().first()

        # Today's players
        player_row = await self.db.execute(
            text("""
                SELECT
                    COALESCE(SUM(active_players), 0) AS active_today,
                    COALESCE(SUM(new_registrations), 0) AS new_reg
                FROM player_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = 'daily'
                  AND period_date >= :today
                  AND period_date < :tomorrow
            """),
            {"tenant_id": tid, "today": today, "tomorrow": tomorrow},
        )
        pl = player_row.mappings().first()

        return {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "tenantId": tid,
            "kpis": {
                "dailyRevenue": _fmt(rev["daily_revenue"]) if rev else "0.00",
                "dailyDeposits": int(rev["daily_deposit_count"]) if rev else 0,
                "activePlayersToday": int(pl["active_today"]) if pl else 0,
                "newRegistrations": int(pl["new_reg"]) if pl else 0,
                "conversionRate": 0.0,
                "avgSessionDuration": 0,
            },
        }

    async def get_real_time_stats(
        self,
        tenant_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Get real-time statistics from the latest dashboard snapshot."""
        tid = tenant_id or "default"
        logger.info(f"Fetching real-time stats for tenant: {tid}")

        if self.db is None:
            return self._empty_realtime(tid)

        # Get the latest snapshot
        snap_row = await self.db.execute(
            text("""
                SELECT *
                FROM dashboard_snapshots
                WHERE tenant_id = :tenant_id
                ORDER BY snapshot_time DESC
                LIMIT 1
            """),
            {"tenant_id": tid},
        )
        snap = snap_row.mappings().first()

        if snap:
            return {
                "timestamp": snap["snapshot_time"].isoformat(),
                "tenantId": tid,
                "realtime": {
                    "onlinePlayers": snap["online_players"],
                    "activeSessions": snap["active_sessions"],
                    "depositsToday": _fmt(snap["deposits_today"]),
                    "depositCountToday": snap["deposit_count_today"],
                    "ggrToday": _fmt(snap["ggr_today"]),
                    "registrationsToday": snap["registrations_today"],
                },
            }

        return self._empty_realtime(tid)

    async def get_combined_dashboard(
        self,
        tenant_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Get combined dashboard data including KPIs, widgets, and realtime."""
        tid = tenant_id or "default"
        kpis = await self.get_kpi_summary(tid)
        realtime = await self.get_real_time_stats(tid)
        overview = await self.get_dashboard_overview(tid)

        return {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "tenantId": tid,
            "kpis": kpis.get("kpis", {}),
            "realtime": realtime.get("realtime", {}),
            "widgets": overview.get("widgets", {}),
        }

    # ------------------------------------------------------------------
    # Widget implementations
    # ------------------------------------------------------------------
    async def _get_revenue_widget(
        self,
        tenant_id: str,
    ) -> Dict[str, Any]:
        """Revenue widget data."""
        if self.db is None:
            return {
                "type": "revenue",
                "title": "Revenue Overview",
                "data": {"today": "0.00", "yesterday": "0.00", "thisWeek": "0.00", "thisMonth": "0.00", "trend": 0.0},
            }

        today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        yesterday = today - timedelta(days=1)
        week_start = today - timedelta(days=today.weekday())
        month_start = today.replace(day=1)

        row = await self.db.execute(
            text("""
                SELECT
                    COALESCE(SUM(CASE WHEN period_date >= :today THEN ggr ELSE 0 END), 0) AS today_ggr,
                    COALESCE(SUM(CASE WHEN period_date >= :yesterday AND period_date < :today THEN ggr ELSE 0 END), 0) AS yesterday_ggr,
                    COALESCE(SUM(CASE WHEN period_date >= :week_start THEN ggr ELSE 0 END), 0) AS week_ggr,
                    COALESCE(SUM(CASE WHEN period_date >= :month_start THEN ggr ELSE 0 END), 0) AS month_ggr
                FROM revenue_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = 'daily'
                  AND period_date >= :month_start
            """),
            {
                "tenant_id": tenant_id,
                "today": today,
                "yesterday": yesterday,
                "week_start": week_start,
                "month_start": month_start,
            },
        )
        r = row.mappings().first()

        today_val = float(r["today_ggr"]) if r else 0.0
        yesterday_val = float(r["yesterday_ggr"]) if r else 0.0
        trend = ((today_val - yesterday_val) / yesterday_val * 100) if yesterday_val > 0 else 0.0

        return {
            "type": "revenue",
            "title": "Revenue Overview",
            "data": {
                "today": _fmt(r["today_ggr"]) if r else "0.00",
                "yesterday": _fmt(r["yesterday_ggr"]) if r else "0.00",
                "thisWeek": _fmt(r["week_ggr"]) if r else "0.00",
                "thisMonth": _fmt(r["month_ggr"]) if r else "0.00",
                "trend": round(trend, 2),
            },
        }

    async def _get_players_widget(
        self,
        tenant_id: str,
    ) -> Dict[str, Any]:
        """Players widget data."""
        if self.db is None:
            return {
                "type": "players",
                "title": "Player Activity",
                "data": {"online": 0, "registeredToday": 0, "ftdToday": 0, "activeThisWeek": 0},
            }

        today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        week_start = today - timedelta(days=today.weekday())

        row = await self.db.execute(
            text("""
                SELECT
                    COALESCE(SUM(CASE WHEN period_date >= :today THEN new_registrations ELSE 0 END), 0) AS reg_today,
                    COALESCE(SUM(CASE WHEN period_date >= :today THEN ftd_count ELSE 0 END), 0) AS ftd_today,
                    COALESCE(SUM(CASE WHEN period_date >= :week_start THEN active_players ELSE 0 END), 0) AS active_week
                FROM player_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = 'daily'
                  AND period_date >= :week_start
            """),
            {"tenant_id": tenant_id, "today": today, "week_start": week_start},
        )
        r = row.mappings().first()

        return {
            "type": "players",
            "title": "Player Activity",
            "data": {
                "online": 0,  # Would come from Redis/real-time tracking
                "registeredToday": int(r["reg_today"]) if r else 0,
                "ftdToday": int(r["ftd_today"]) if r else 0,
                "activeThisWeek": int(r["active_week"]) if r else 0,
            },
        }

    async def _get_games_widget(
        self,
        tenant_id: str,
    ) -> Dict[str, Any]:
        """Games widget data."""
        if self.db is None:
            return {
                "type": "games",
                "title": "Game Performance",
                "data": {"activeSessions": 0, "topGame": None, "ggrToday": "0.00"},
            }

        today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

        # Top game today
        top_row = await self.db.execute(
            text("""
                SELECT game_id, game_name, total_ggr
                FROM game_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = 'daily'
                  AND period_date >= :today
                  AND game_id IS NOT NULL
                ORDER BY total_ggr DESC
                LIMIT 1
            """),
            {"tenant_id": tenant_id, "today": today},
        )
        top = top_row.mappings().first()

        # Total GGR today
        ggr_row = await self.db.execute(
            text("""
                SELECT COALESCE(SUM(total_ggr), 0) AS ggr_today
                FROM game_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = 'daily'
                  AND period_date >= :today
                  AND game_id IS NOT NULL
            """),
            {"tenant_id": tenant_id, "today": today},
        )
        ggr = ggr_row.mappings().first()

        return {
            "type": "games",
            "title": "Game Performance",
            "data": {
                "activeSessions": 0,
                "topGame": {
                    "gameId": top["game_id"],
                    "gameName": top["game_name"] or top["game_id"],
                    "ggr": _fmt(top["total_ggr"]),
                } if top else None,
                "ggrToday": _fmt(ggr["ggr_today"]) if ggr else "0.00",
            },
        }

    async def _get_alerts_widget(
        self,
        tenant_id: str,
    ) -> Dict[str, Any]:
        """Alerts widget data. Pulls from latest snapshot or returns zeros."""
        if self.db is None:
            return {
                "type": "alerts",
                "title": "Compliance Alerts",
                "data": {"pendingReview": 0, "highPriority": 0, "resolvedToday": 0},
            }

        snap_row = await self.db.execute(
            text("""
                SELECT pending_alerts, high_priority_alerts
                FROM dashboard_snapshots
                WHERE tenant_id = :tenant_id
                ORDER BY snapshot_time DESC
                LIMIT 1
            """),
            {"tenant_id": tenant_id},
        )
        snap = snap_row.mappings().first()

        return {
            "type": "alerts",
            "title": "Compliance Alerts",
            "data": {
                "pendingReview": snap["pending_alerts"] if snap else 0,
                "highPriority": snap["high_priority_alerts"] if snap else 0,
                "resolvedToday": 0,
            },
        }

    # ------------------------------------------------------------------
    # Empty response helpers
    # ------------------------------------------------------------------
    def _empty_kpi(self, tenant_id: str) -> Dict[str, Any]:
        return {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "tenantId": tenant_id,
            "kpis": {
                "dailyRevenue": "0.00",
                "dailyDeposits": 0,
                "activePlayersToday": 0,
                "newRegistrations": 0,
                "conversionRate": 0.0,
                "avgSessionDuration": 0,
            },
        }

    def _empty_realtime(self, tenant_id: str) -> Dict[str, Any]:
        return {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "tenantId": tenant_id,
            "realtime": {
                "onlinePlayers": 0,
                "activeSessions": 0,
                "depositsToday": "0.00",
                "depositCountToday": 0,
                "ggrToday": "0.00",
                "registrationsToday": 0,
            },
        }
