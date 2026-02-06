"""
Affiliate analytics service for querying partner/affiliate performance metrics.

Reads from the affiliate_metrics table populated by the Kafka consumer.
"""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional
import logging

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings

logger = logging.getLogger(__name__)


def _fmt(val: Optional[Decimal]) -> str:
    if val is None:
        return "0.00"
    return f"{val:.2f}"


class AffiliateService:
    """
    Service for affiliate/partner analytics.

    Provides:
    - Affiliate performance summary
    - Top affiliates ranking
    - Commission trends
    - Player attribution metrics
    """

    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db

    async def get_affiliate_summary(
        self,
        tenant_id: str,
        start_date: datetime,
        end_date: datetime,
        period_type: str = "daily",
        affiliate_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Get aggregated affiliate summary for the period."""
        logger.info(
            f"Fetching affiliate summary: tenant={tenant_id} "
            f"from={start_date} to={end_date}"
        )

        if self.db is None:
            return self._empty_summary(tenant_id, start_date, end_date)

        extra_where = ""
        bind_params: Dict[str, Any] = {
            "tenant_id": tenant_id,
            "period_type": period_type,
            "start_date": start_date,
            "end_date": end_date,
        }
        if affiliate_id:
            extra_where = " AND affiliate_id = :affiliate_id"
            bind_params["affiliate_id"] = affiliate_id

        # Summary
        result = await self.db.execute(
            text(f"""
                SELECT
                    COUNT(DISTINCT affiliate_id) AS total_affiliates,
                    COALESCE(SUM(registrations), 0) AS total_registrations,
                    COALESCE(SUM(ftd_count), 0) AS total_ftd,
                    COALESCE(SUM(ftd_amount), 0) AS total_ftd_amount,
                    COALESCE(SUM(active_players), 0) AS total_active_players,
                    COALESCE(SUM(total_deposits), 0) AS total_deposits,
                    COALESCE(SUM(total_ggr), 0) AS total_ggr,
                    COALESCE(SUM(total_ngr), 0) AS total_ngr,
                    COALESCE(SUM(commission_earned), 0) AS total_commission,
                    COALESCE(AVG(conversion_rate), 0) AS avg_conversion_rate
                FROM affiliate_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND period_date >= :start_date
                  AND period_date <= :end_date
                  AND affiliate_id IS NOT NULL
                  {extra_where}
            """),
            bind_params,
        )
        row = result.mappings().first()

        # Top affiliates
        top_result = await self.db.execute(
            text(f"""
                SELECT
                    affiliate_id,
                    affiliate_name,
                    SUM(registrations) AS registrations,
                    SUM(ftd_count) AS ftd_count,
                    SUM(total_ggr) AS ggr,
                    SUM(commission_earned) AS commission,
                    SUM(active_players) AS active_players,
                    AVG(conversion_rate) AS conversion_rate
                FROM affiliate_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND period_date >= :start_date
                  AND period_date <= :end_date
                  AND affiliate_id IS NOT NULL
                  {extra_where}
                GROUP BY affiliate_id, affiliate_name
                ORDER BY ggr DESC
                LIMIT 10
            """),
            bind_params,
        )
        top_affiliates = [
            {
                "affiliateId": r["affiliate_id"],
                "affiliateName": r["affiliate_name"] or r["affiliate_id"],
                "registrations": int(r["registrations"]),
                "ftdCount": int(r["ftd_count"]),
                "ggr": _fmt(r["ggr"]),
                "commission": _fmt(r["commission"]),
                "activePlayers": int(r["active_players"]),
                "conversionRate": round(float(r["conversion_rate"]), 2),
            }
            for r in top_result.mappings()
        ]

        # Commission trends (time series)
        ts_result = await self.db.execute(
            text(f"""
                SELECT
                    period_date,
                    SUM(commission_earned) AS commission,
                    SUM(total_ggr) AS ggr,
                    SUM(registrations) AS registrations
                FROM affiliate_metrics
                WHERE tenant_id = :tenant_id
                  AND period_type = :period_type
                  AND period_date >= :start_date
                  AND period_date <= :end_date
                  AND affiliate_id IS NOT NULL
                  {extra_where}
                GROUP BY period_date
                ORDER BY period_date
            """),
            bind_params,
        )
        commission_trends = [
            {
                "date": r["period_date"].strftime("%Y-%m-%d"),
                "commission": float(r["commission"]),
                "ggr": float(r["ggr"]),
                "registrations": int(r["registrations"]),
            }
            for r in ts_result.mappings()
        ]

        return {
            "period": {
                "startDate": start_date.isoformat(),
                "endDate": end_date.isoformat(),
            },
            "tenantId": tenant_id,
            "summary": {
                "totalAffiliates": int(row["total_affiliates"]) if row else 0,
                "totalRegistrations": int(row["total_registrations"]) if row else 0,
                "totalFTD": int(row["total_ftd"]) if row else 0,
                "totalFTDAmount": _fmt(row["total_ftd_amount"]) if row else "0.00",
                "totalActivePlayers": int(row["total_active_players"]) if row else 0,
                "totalDeposits": _fmt(row["total_deposits"]) if row else "0.00",
                "totalGGR": _fmt(row["total_ggr"]) if row else "0.00",
                "totalNGR": _fmt(row["total_ngr"]) if row else "0.00",
                "totalCommission": _fmt(row["total_commission"]) if row else "0.00",
                "avgConversionRate": round(float(row["avg_conversion_rate"]), 2) if row else 0.0,
            },
            "topAffiliates": top_affiliates,
            "commissionTrends": commission_trends,
        }

    def _empty_summary(
        self, tenant_id: str, start_date: datetime, end_date: datetime
    ) -> Dict[str, Any]:
        return {
            "period": {
                "startDate": start_date.isoformat(),
                "endDate": end_date.isoformat(),
            },
            "tenantId": tenant_id,
            "summary": {
                "totalAffiliates": 0,
                "totalRegistrations": 0,
                "totalFTD": 0,
                "totalFTDAmount": "0.00",
                "totalActivePlayers": 0,
                "totalDeposits": "0.00",
                "totalGGR": "0.00",
                "totalNGR": "0.00",
                "totalCommission": "0.00",
                "avgConversionRate": 0.0,
            },
            "topAffiliates": [],
            "commissionTrends": [],
        }
