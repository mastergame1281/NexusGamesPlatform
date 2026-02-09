"""
Dashboard service for real-time stats, overview, KPIs, and widget data.

Reads from dashboard_snapshots, revenue_metrics, player_metrics, and
game_metrics tables. Falls back to zero-value responses when the DB
session is unavailable (e.g. service scaled to 0 with no DB).
"""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional
import logging

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


def _fmt(val) -> str:
    if val is None:
        return "0.00"
    return f"{float(val):.2f}"


def _safe_int(val) -> int:
    if val is None:
        return 0
    return int(val)


def _safe_float(val) -> float:
    if val is None:
        return 0.0
    return round(float(val), 2)


def _pct_change(current: float, previous: float) -> float:
    if previous == 0:
        return 100.0 if current > 0 else 0.0
    return round(((current - previous) / abs(previous)) * 100, 2)


def _trend_dir(change: float) -> str:
    if change > 0:
        return "up"
    elif change < 0:
        return "down"
    return "flat"


class DashboardService:
    """Service for dashboard data consumed by the backoffice frontend."""

    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db

    # ------------------------------------------------------------------
    # 1. GET /dashboard/realtime
    # ------------------------------------------------------------------
    async def get_realtime(
        self,
        tenant_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Return real-time snapshot data."""
        tid = tenant_id or "default"
        now = datetime.now(timezone.utc)

        if self.db is None:
            return self._empty_realtime(tid, now)

        try:
            snap_row = await self.db.execute(
                text("""
                    SELECT *
                    FROM dashboard_snapshots
                    WHERE tenant_id = :tid
                    ORDER BY snapshot_time DESC
                    LIMIT 1
                """),
                {"tid": tid},
            )
            snap = snap_row.mappings().first()
        except Exception as e:
            logger.warning(f"Failed to query dashboard_snapshots: {e}")
            snap = None

        if snap:
            return {
                "activePlayers": _safe_int(snap.get("active_players_today", snap.get("online_players", 0))),
                "revenueToday": _fmt(snap.get("revenue_today")),
                "betsPerMinute": 0,
                "ggr": _fmt(snap.get("ggr_today")),
                "depositsToday": _fmt(snap.get("deposits_today")),
                "withdrawalsToday": _fmt(snap.get("withdrawals_today")),
                "activeGames": 0,
                "timestamp": snap["snapshot_time"].isoformat(),
            }

        return self._empty_realtime(tid, now)

    # ------------------------------------------------------------------
    # 2. GET /dashboard/overview
    # ------------------------------------------------------------------
    async def get_overview(
        self,
        tenant_id: Optional[str] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        currency: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Return aggregate overview metrics for a date range."""
        tid = tenant_id or "default"
        end_d = end_date or date.today()
        start_d = start_date or (end_d - timedelta(days=30))

        start_dt = datetime.combine(start_d, datetime.min.time(), tzinfo=timezone.utc)
        end_dt = datetime.combine(end_d, datetime.max.time().replace(microsecond=0), tzinfo=timezone.utc)

        period = {"start": start_d.isoformat(), "end": end_d.isoformat()}

        if self.db is None:
            return self._empty_overview(tid, period)

        currency_filter = ""
        params: Dict[str, Any] = {
            "tid": tid,
            "start": start_dt,
            "end": end_dt,
        }
        if currency:
            currency_filter = " AND currency = :currency"
            params["currency"] = currency

        try:
            rev_row = await self.db.execute(
                text(f"""
                    SELECT
                        COALESCE(SUM(ggr), 0) AS ggr,
                        COALESCE(SUM(ngr), 0) AS ngr,
                        COALESCE(SUM(total_deposits), 0) AS deposits_total,
                        COALESCE(SUM(total_withdrawals), 0) AS withdrawals_total,
                        COALESCE(SUM(total_bets), 0) AS total_bets,
                        COALESCE(SUM(ggr + total_deposits - total_withdrawals), 0) AS total_revenue
                    FROM revenue_metrics
                    WHERE tenant_id = :tid
                      AND period_type = 'daily'
                      AND period_date >= :start
                      AND period_date <= :end
                      {currency_filter}
                """),
                params,
            )
            rev = rev_row.mappings().first()

            pl_row = await self.db.execute(
                text("""
                    SELECT
                        COALESCE(SUM(total_players), 0) AS total_players,
                        COALESCE(SUM(active_players), 0) AS active_players,
                        COALESCE(SUM(new_registrations), 0) AS new_reg,
                        COALESCE(SUM(ftd_count), 0) AS ftd
                    FROM player_metrics
                    WHERE tenant_id = :tid
                      AND period_type = 'daily'
                      AND period_date >= :start
                      AND period_date <= :end
                """),
                {"tid": tid, "start": start_dt, "end": end_dt},
            )
            pl = pl_row.mappings().first()

            total_players = _safe_int(pl["total_players"]) if pl else 0
            ftd = _safe_int(pl["ftd"]) if pl else 0
            new_reg = _safe_int(pl["new_reg"]) if pl else 0
            conversion = round((ftd / new_reg * 100), 2) if new_reg > 0 else 0.0

            return {
                "totalRevenue": _fmt(rev["total_revenue"]) if rev else "0.00",
                "totalPlayers": total_players,
                "activePlayers": _safe_int(pl["active_players"]) if pl else 0,
                "totalBets": _fmt(rev["total_bets"]) if rev else "0.00",
                "ggr": _fmt(rev["ggr"]) if rev else "0.00",
                "ngr": _fmt(rev["ngr"]) if rev else "0.00",
                "depositsTotal": _fmt(rev["deposits_total"]) if rev else "0.00",
                "withdrawalsTotal": _fmt(rev["withdrawals_total"]) if rev else "0.00",
                "conversionRate": conversion,
                "period": period,
            }
        except Exception as e:
            logger.warning(f"Failed to query overview metrics: {e}")
            return self._empty_overview(tid, period)

    # ------------------------------------------------------------------
    # 3. GET /dashboard/kpi
    # ------------------------------------------------------------------
    async def get_kpi(
        self,
        tenant_id: Optional[str] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        currency: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Return KPI array with trend vs previous period."""
        tid = tenant_id or "default"
        end_d = end_date or date.today()
        start_d = start_date or (end_d - timedelta(days=30))

        days = (end_d - start_d).days or 1
        prev_end = start_d - timedelta(days=1)
        prev_start = prev_end - timedelta(days=days - 1)

        period = {"start": start_d.isoformat(), "end": end_d.isoformat()}

        if self.db is None:
            return {"kpis": self._empty_kpis(), "period": period}

        try:
            current = await self._query_kpi_data(tid, start_d, end_d, currency)
            previous = await self._query_kpi_data(tid, prev_start, prev_end, currency)
        except Exception as e:
            logger.warning(f"Failed to query KPI data: {e}")
            return {"kpis": self._empty_kpis(), "period": period}

        kpis = self._build_kpi_list(current, previous)
        return {"kpis": kpis, "period": period}

    # ------------------------------------------------------------------
    # 4. GET /dashboard/widgets/{widgetId}
    # ------------------------------------------------------------------
    async def get_widget(
        self,
        widget_id: str,
        tenant_id: Optional[str] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        currency: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Return widget data in standard envelope."""
        tid = tenant_id or "default"
        end_d = end_date or date.today()
        start_d = start_date or (end_d - timedelta(days=30))

        widget_map = {
            "revenue": ("Revenue Overview", "chart"),
            "players": ("Player Activity", "chart"),
            "games": ("Game Performance", "table"),
            "alerts": ("Compliance Alerts", "counter"),
            "deposits": ("Deposit Trend", "chart"),
            "registrations": ("Registration Trend", "chart"),
        }

        title, wtype = widget_map.get(widget_id, (widget_id.replace("_", " ").title(), "generic"))

        data = await self._get_widget_data(widget_id, tid, start_d, end_d, currency)

        return {
            "widgetId": widget_id,
            "title": title,
            "type": wtype,
            "data": data,
            "config": {
                "refreshInterval": 30 if widget_id in ("revenue", "players") else 60,
                "period": {"start": start_d.isoformat(), "end": end_d.isoformat()},
            },
        }

    # ==================================================================
    # Internal helpers
    # ==================================================================

    async def _query_kpi_data(
        self,
        tenant_id: str,
        start_d: date,
        end_d: date,
        currency: Optional[str] = None,
    ) -> Dict[str, float]:
        """Query raw KPI values for a date range."""
        start_dt = datetime.combine(start_d, datetime.min.time(), tzinfo=timezone.utc)
        end_dt = datetime.combine(end_d, datetime.max.time().replace(microsecond=0), tzinfo=timezone.utc)

        currency_filter = ""
        params: Dict[str, Any] = {"tid": tenant_id, "start": start_dt, "end": end_dt}
        if currency:
            currency_filter = " AND currency = :currency"
            params["currency"] = currency

        rev_row = await self.db.execute(
            text(f"""
                SELECT
                    COALESCE(SUM(ggr), 0) AS ggr,
                    COALESCE(SUM(ngr), 0) AS ngr,
                    COALESCE(SUM(total_deposits), 0) AS deposits,
                    COALESCE(SUM(total_withdrawals), 0) AS withdrawals,
                    COALESCE(SUM(total_bets), 0) AS total_bets,
                    COALESCE(SUM(ggr + total_deposits - total_withdrawals), 0) AS total_revenue,
                    COALESCE(AVG(CASE WHEN total_bets > 0 AND transaction_count > 0
                        THEN total_bets / transaction_count ELSE 0 END), 0) AS avg_bet_size
                FROM revenue_metrics
                WHERE tenant_id = :tid
                  AND period_type = 'daily'
                  AND period_date >= :start
                  AND period_date <= :end
                  {currency_filter}
            """),
            params,
        )
        rev = rev_row.mappings().first()

        pl_row = await self.db.execute(
            text("""
                SELECT
                    COALESCE(SUM(active_players), 0) AS active_players,
                    COALESCE(SUM(new_registrations), 0) AS new_reg,
                    COALESCE(SUM(ftd_count), 0) AS ftd,
                    COALESCE(AVG(CASE WHEN ftd_count > 0 AND active_players > 0
                        THEN (total_deposits / NULLIF(active_players, 0)) ELSE 0 END), 0) AS player_ltv
                FROM player_metrics
                WHERE tenant_id = :tid
                  AND period_type = 'daily'
                  AND period_date >= :start
                  AND period_date <= :end
            """),
            {"tid": tenant_id, "start": start_dt, "end": end_dt},
        )
        pl = pl_row.mappings().first()

        new_reg = _safe_float(pl["new_reg"]) if pl else 0.0
        ftd = _safe_float(pl["ftd"]) if pl else 0.0
        conversion = round((ftd / new_reg * 100), 2) if new_reg > 0 else 0.0

        return {
            "ggr": _safe_float(rev["ggr"]) if rev else 0.0,
            "ngr": _safe_float(rev["ngr"]) if rev else 0.0,
            "total_revenue": _safe_float(rev["total_revenue"]) if rev else 0.0,
            "active_players": _safe_float(pl["active_players"]) if pl else 0.0,
            "new_registrations": _safe_float(pl["new_reg"]) if pl else 0.0,
            "deposits": _safe_float(rev["deposits"]) if rev else 0.0,
            "withdrawals": _safe_float(rev["withdrawals"]) if rev else 0.0,
            "conversion_rate": conversion,
            "avg_bet_size": _safe_float(rev["avg_bet_size"]) if rev else 0.0,
            "player_ltv": _safe_float(pl["player_ltv"]) if pl else 0.0,
        }

    def _build_kpi_list(
        self,
        current: Dict[str, float],
        previous: Dict[str, float],
    ) -> List[Dict[str, Any]]:
        """Build the kpis array with trend data."""
        definitions = [
            ("ggr", "Gross Gaming Revenue", "currency"),
            ("ngr", "Net Gaming Revenue", "currency"),
            ("total_revenue", "Total Revenue", "currency"),
            ("active_players", "Active Players", "number"),
            ("new_registrations", "New Registrations", "number"),
            ("deposits", "Deposits", "currency"),
            ("withdrawals", "Withdrawals", "currency"),
            ("conversion_rate", "Conversion Rate", "percent"),
            ("avg_bet_size", "Avg Bet Size", "currency"),
            ("player_ltv", "Player LTV", "currency"),
        ]

        kpis = []
        for key, label, fmt in definitions:
            cur_val = current.get(key, 0.0)
            prev_val = previous.get(key, 0.0)
            change = _pct_change(cur_val, prev_val)
            kpis.append({
                "key": key,
                "label": label,
                "value": cur_val,
                "previousValue": prev_val,
                "changePercent": change,
                "trend": _trend_dir(change),
                "format": fmt,
            })
        return kpis

    def _empty_kpis(self) -> List[Dict[str, Any]]:
        return self._build_kpi_list(
            {k: 0.0 for k in [
                "ggr", "ngr", "total_revenue", "active_players",
                "new_registrations", "deposits", "withdrawals",
                "conversion_rate", "avg_bet_size", "player_ltv",
            ]},
            {k: 0.0 for k in [
                "ggr", "ngr", "total_revenue", "active_players",
                "new_registrations", "deposits", "withdrawals",
                "conversion_rate", "avg_bet_size", "player_ltv",
            ]},
        )

    async def _get_widget_data(
        self,
        widget_id: str,
        tenant_id: str,
        start_d: date,
        end_d: date,
        currency: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Dispatch to the correct widget data fetcher."""
        if self.db is None:
            return {}

        start_dt = datetime.combine(start_d, datetime.min.time(), tzinfo=timezone.utc)
        end_dt = datetime.combine(end_d, datetime.max.time().replace(microsecond=0), tzinfo=timezone.utc)

        try:
            if widget_id == "revenue":
                return await self._widget_revenue(tenant_id, start_dt, end_dt, currency)
            elif widget_id == "players":
                return await self._widget_players(tenant_id, start_dt, end_dt)
            elif widget_id == "games":
                return await self._widget_games(tenant_id, start_dt, end_dt)
            elif widget_id == "alerts":
                return await self._widget_alerts(tenant_id)
            else:
                return {}
        except Exception as e:
            logger.warning(f"Failed to query widget {widget_id}: {e}")
            return {}

    async def _widget_revenue(
        self, tid: str, start_dt: datetime, end_dt: datetime, currency: Optional[str]
    ) -> Dict[str, Any]:
        currency_filter = ""
        params: Dict[str, Any] = {"tid": tid, "start": start_dt, "end": end_dt}
        if currency:
            currency_filter = " AND currency = :currency"
            params["currency"] = currency

        row = await self.db.execute(
            text(f"""
                SELECT
                    COALESCE(SUM(ggr), 0) AS ggr,
                    COALESCE(SUM(total_deposits), 0) AS deposits,
                    COALESCE(SUM(total_withdrawals), 0) AS withdrawals,
                    COALESCE(SUM(total_bets), 0) AS bets
                FROM revenue_metrics
                WHERE tenant_id = :tid
                  AND period_type = 'daily'
                  AND period_date >= :start
                  AND period_date <= :end
                  {currency_filter}
            """),
            params,
        )
        r = row.mappings().first()
        return {
            "ggr": _fmt(r["ggr"]) if r else "0.00",
            "deposits": _fmt(r["deposits"]) if r else "0.00",
            "withdrawals": _fmt(r["withdrawals"]) if r else "0.00",
            "totalBets": _fmt(r["bets"]) if r else "0.00",
        }

    async def _widget_players(
        self, tid: str, start_dt: datetime, end_dt: datetime
    ) -> Dict[str, Any]:
        row = await self.db.execute(
            text("""
                SELECT
                    COALESCE(SUM(active_players), 0) AS active,
                    COALESCE(SUM(new_registrations), 0) AS new_reg,
                    COALESCE(SUM(ftd_count), 0) AS ftd
                FROM player_metrics
                WHERE tenant_id = :tid
                  AND period_type = 'daily'
                  AND period_date >= :start
                  AND period_date <= :end
            """),
            {"tid": tid, "start": start_dt, "end": end_dt},
        )
        r = row.mappings().first()
        return {
            "activePlayers": _safe_int(r["active"]) if r else 0,
            "newRegistrations": _safe_int(r["new_reg"]) if r else 0,
            "firstTimeDepositors": _safe_int(r["ftd"]) if r else 0,
        }

    async def _widget_games(
        self, tid: str, start_dt: datetime, end_dt: datetime
    ) -> Dict[str, Any]:
        row = await self.db.execute(
            text("""
                SELECT game_id, game_name, total_ggr
                FROM game_metrics
                WHERE tenant_id = :tid
                  AND period_type = 'daily'
                  AND period_date >= :start
                  AND period_date <= :end
                  AND game_id IS NOT NULL
                ORDER BY total_ggr DESC
                LIMIT 5
            """),
            {"tid": tid, "start": start_dt, "end": end_dt},
        )
        top = [
            {"gameId": r["game_id"], "gameName": r["game_name"] or r["game_id"], "ggr": _fmt(r["total_ggr"])}
            for r in row.mappings()
        ]
        return {"topGames": top}

    async def _widget_alerts(self, tid: str) -> Dict[str, Any]:
        row = await self.db.execute(
            text("""
                SELECT pending_alerts, high_priority_alerts
                FROM dashboard_snapshots
                WHERE tenant_id = :tid
                ORDER BY snapshot_time DESC
                LIMIT 1
            """),
            {"tid": tid},
        )
        snap = row.mappings().first()
        return {
            "pendingReview": _safe_int(snap["pending_alerts"]) if snap else 0,
            "highPriority": _safe_int(snap["high_priority_alerts"]) if snap else 0,
            "resolvedToday": 0,
        }

    # ------------------------------------------------------------------
    # Empty response helpers
    # ------------------------------------------------------------------
    def _empty_realtime(self, tid: str, now: datetime) -> Dict[str, Any]:
        return {
            "activePlayers": 0,
            "revenueToday": "0.00",
            "betsPerMinute": 0,
            "ggr": "0.00",
            "depositsToday": "0.00",
            "withdrawalsToday": "0.00",
            "activeGames": 0,
            "timestamp": now.isoformat(),
        }

    def _empty_overview(self, tid: str, period: Dict[str, str]) -> Dict[str, Any]:
        return {
            "totalRevenue": "0.00",
            "totalPlayers": 0,
            "activePlayers": 0,
            "totalBets": "0.00",
            "ggr": "0.00",
            "ngr": "0.00",
            "depositsTotal": "0.00",
            "withdrawalsTotal": "0.00",
            "conversionRate": 0.0,
            "period": period,
        }
