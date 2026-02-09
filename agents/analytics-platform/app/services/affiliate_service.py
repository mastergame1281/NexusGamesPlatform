"""
Affiliate analytics service for querying partner/affiliate performance metrics.

Reads from the affiliate_metrics table populated by the Kafka consumer.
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


class AffiliateService:
    """
    Service for affiliate/partner analytics.

    Provides:
    - Affiliate performance summary
    - Top affiliates ranking
    - Commission totals
    - Referral and conversion metrics
    """

    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db

    async def get_affiliate_summary(
        self,
        tenant_id: str,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        currency: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Get affiliate summary matching the required response shape:
        totalAffiliates, activeAffiliates, totalCommissions,
        totalReferrals, conversionRate, topAffiliates
        """
        end_d = end_date or date.today()
        start_d = start_date or (end_d - timedelta(days=30))

        start_dt = datetime.combine(start_d, datetime.min.time(), tzinfo=timezone.utc)
        end_dt = datetime.combine(end_d, datetime.max.time().replace(microsecond=0), tzinfo=timezone.utc)

        if self.db is None:
            return self._empty_summary(tenant_id)

        params: Dict[str, Any] = {
            "tid": tenant_id,
            "start": start_dt,
            "end": end_dt,
        }

        try:
            result = await self.db.execute(
                text("""
                    SELECT
                        COUNT(DISTINCT affiliate_id) AS total_affiliates,
                        COUNT(DISTINCT CASE WHEN active_players > 0 THEN affiliate_id END) AS active_affiliates,
                        COALESCE(SUM(commission_earned), 0) AS total_commissions,
                        COALESCE(SUM(registrations), 0) AS total_referrals,
                        COALESCE(AVG(conversion_rate), 0) AS avg_conversion_rate
                    FROM affiliate_metrics
                    WHERE tenant_id = :tid
                      AND period_type = 'daily'
                      AND period_date >= :start
                      AND period_date <= :end
                      AND affiliate_id IS NOT NULL
                """),
                params,
            )
            row = result.mappings().first()

            top_result = await self.db.execute(
                text("""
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
                    WHERE tenant_id = :tid
                      AND period_type = 'daily'
                      AND period_date >= :start
                      AND period_date <= :end
                      AND affiliate_id IS NOT NULL
                    GROUP BY affiliate_id, affiliate_name
                    ORDER BY ggr DESC
                    LIMIT 10
                """),
                params,
            )
            top_affiliates = [
                {
                    "affiliateId": r["affiliate_id"],
                    "affiliateName": r["affiliate_name"] or r["affiliate_id"],
                    "registrations": _safe_int(r["registrations"]),
                    "ftdCount": _safe_int(r["ftd_count"]),
                    "ggr": _fmt(r["ggr"]),
                    "commission": _fmt(r["commission"]),
                    "activePlayers": _safe_int(r["active_players"]),
                    "conversionRate": round(float(r["conversion_rate"]), 2),
                }
                for r in top_result.mappings()
            ]

            return {
                "totalAffiliates": _safe_int(row["total_affiliates"]) if row else 0,
                "activeAffiliates": _safe_int(row["active_affiliates"]) if row else 0,
                "totalCommissions": _fmt(row["total_commissions"]) if row else "0.00",
                "totalReferrals": _safe_int(row["total_referrals"]) if row else 0,
                "conversionRate": round(float(row["avg_conversion_rate"]), 2) if row else 0.0,
                "topAffiliates": top_affiliates,
            }
        except Exception as e:
            logger.warning(f"Failed to query affiliate metrics: {e}")
            return self._empty_summary(tenant_id)

    def _empty_summary(self, tenant_id: str) -> Dict[str, Any]:
        return {
            "totalAffiliates": 0,
            "activeAffiliates": 0,
            "totalCommissions": "0.00",
            "totalReferrals": 0,
            "conversionRate": 0.0,
            "topAffiliates": [],
        }
