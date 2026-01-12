"""
Regulatory Reporting Service.

Generates compliance reports for various jurisdictions:
- GLI-19 Responsible Gaming Reports
- AML Transaction Reports
- Player Activity Reports
- Tax Reports (GGR, NGR)
- Self-Exclusion Reports
"""

import logging
from datetime import datetime, date, timedelta, timezone
from typing import Any, Dict, List, Optional
from dataclasses import dataclass, field
from enum import Enum
import uuid

from app.config import settings
from app.audit.logger import get_audit_logger

logger = logging.getLogger(__name__)


class ReportType(str, Enum):
    """Types of regulatory reports."""
    GLI19_RG = "gli19_responsible_gaming"
    AML_TRANSACTION = "aml_transaction"
    PLAYER_ACTIVITY = "player_activity"
    GGR_TAX = "ggr_tax"
    NGR_TAX = "ngr_tax"
    SELF_EXCLUSION = "self_exclusion"
    DEPOSIT_LIMITS = "deposit_limits"
    MONTHLY_SUMMARY = "monthly_summary"
    QUARTERLY_REVIEW = "quarterly_review"


class ReportFormat(str, Enum):
    """Report output formats."""
    JSON = "json"
    CSV = "csv"
    PDF = "pdf"
    XML = "xml"


class ReportStatus(str, Enum):
    """Report generation status."""
    PENDING = "pending"
    GENERATING = "generating"
    COMPLETED = "completed"
    FAILED = "failed"
    SUBMITTED = "submitted"


@dataclass
class ReportMetadata:
    """Metadata for a generated report."""
    report_id: str
    report_type: ReportType
    tenant_id: str
    jurisdiction: str
    period_start: date
    period_end: date
    format: ReportFormat
    status: ReportStatus
    created_at: datetime
    completed_at: Optional[datetime] = None
    submitted_at: Optional[datetime] = None
    file_path: Optional[str] = None
    file_size_bytes: Optional[int] = None
    record_count: int = 0
    error_message: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "report_id": self.report_id,
            "report_type": self.report_type.value,
            "tenant_id": self.tenant_id,
            "jurisdiction": self.jurisdiction,
            "period_start": self.period_start.isoformat(),
            "period_end": self.period_end.isoformat(),
            "format": self.format.value,
            "status": self.status.value,
            "created_at": self.created_at.isoformat(),
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "submitted_at": self.submitted_at.isoformat() if self.submitted_at else None,
            "file_path": self.file_path,
            "file_size_bytes": self.file_size_bytes,
            "record_count": self.record_count,
            "error_message": self.error_message,
        }


@dataclass
class GLI19Report:
    """GLI-19 Responsible Gaming Report data structure."""
    report_id: str
    tenant_id: str
    period_start: date
    period_end: date

    # Player Protection Metrics
    total_players: int = 0
    players_with_deposit_limits: int = 0
    players_with_loss_limits: int = 0
    players_with_session_limits: int = 0
    players_with_reality_checks: int = 0

    # Limit Utilization
    deposit_limit_hits: int = 0
    loss_limit_hits: int = 0
    session_limit_hits: int = 0

    # Self-Exclusion
    new_self_exclusions: int = 0
    active_self_exclusions: int = 0
    expired_self_exclusions: int = 0
    self_exclusion_reinstatements: int = 0

    # Cooling-Off Periods
    new_cooling_off_periods: int = 0
    active_cooling_off_periods: int = 0

    # Risk Indicators
    high_risk_players_identified: int = 0
    interventions_triggered: int = 0
    mandatory_breaks_enforced: int = 0

    # Reality Checks
    reality_checks_sent: int = 0
    reality_checks_dismissed: int = 0
    reality_checks_action_taken: int = 0

    generated_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def to_dict(self) -> Dict[str, Any]:
        return {
            "report_id": self.report_id,
            "tenant_id": self.tenant_id,
            "period": {
                "start": self.period_start.isoformat(),
                "end": self.period_end.isoformat(),
            },
            "player_protection": {
                "total_players": self.total_players,
                "with_deposit_limits": self.players_with_deposit_limits,
                "with_loss_limits": self.players_with_loss_limits,
                "with_session_limits": self.players_with_session_limits,
                "with_reality_checks": self.players_with_reality_checks,
                "limit_adoption_rate": round(
                    (self.players_with_deposit_limits / self.total_players * 100)
                    if self.total_players > 0 else 0, 2
                ),
            },
            "limit_utilization": {
                "deposit_limit_hits": self.deposit_limit_hits,
                "loss_limit_hits": self.loss_limit_hits,
                "session_limit_hits": self.session_limit_hits,
            },
            "self_exclusion": {
                "new": self.new_self_exclusions,
                "active": self.active_self_exclusions,
                "expired": self.expired_self_exclusions,
                "reinstatements": self.self_exclusion_reinstatements,
            },
            "cooling_off": {
                "new": self.new_cooling_off_periods,
                "active": self.active_cooling_off_periods,
            },
            "risk_management": {
                "high_risk_identified": self.high_risk_players_identified,
                "interventions_triggered": self.interventions_triggered,
                "mandatory_breaks": self.mandatory_breaks_enforced,
            },
            "reality_checks": {
                "sent": self.reality_checks_sent,
                "dismissed": self.reality_checks_dismissed,
                "action_taken": self.reality_checks_action_taken,
                "effectiveness_rate": round(
                    (self.reality_checks_action_taken / self.reality_checks_sent * 100)
                    if self.reality_checks_sent > 0 else 0, 2
                ),
            },
            "generated_at": self.generated_at.isoformat(),
        }


@dataclass
class TaxReport:
    """Tax report data structure (GGR/NGR)."""
    report_id: str
    tenant_id: str
    jurisdiction: str
    period_start: date
    period_end: date
    currency: str = "USD"

    # Revenue figures
    total_bets: float = 0
    total_wins: float = 0
    ggr: float = 0  # Gross Gaming Revenue (bets - wins)
    bonuses_awarded: float = 0
    bonuses_wagered: float = 0
    ngr: float = 0  # Net Gaming Revenue (GGR - bonus cost)

    # Breakdown by product
    slots_ggr: float = 0
    table_games_ggr: float = 0
    live_casino_ggr: float = 0
    sports_ggr: float = 0

    # Player counts
    unique_players: int = 0
    depositing_players: int = 0
    ftd_count: int = 0  # First-time depositors

    # Transaction counts
    total_deposits: float = 0
    total_withdrawals: float = 0
    deposit_count: int = 0
    withdrawal_count: int = 0

    # Tax calculations (jurisdiction-specific rates)
    tax_rate: float = 0
    calculated_tax: float = 0

    generated_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def to_dict(self) -> Dict[str, Any]:
        return {
            "report_id": self.report_id,
            "tenant_id": self.tenant_id,
            "jurisdiction": self.jurisdiction,
            "period": {
                "start": self.period_start.isoformat(),
                "end": self.period_end.isoformat(),
            },
            "currency": self.currency,
            "revenue": {
                "total_bets": self.total_bets,
                "total_wins": self.total_wins,
                "ggr": self.ggr,
                "bonuses_awarded": self.bonuses_awarded,
                "ngr": self.ngr,
            },
            "ggr_breakdown": {
                "slots": self.slots_ggr,
                "table_games": self.table_games_ggr,
                "live_casino": self.live_casino_ggr,
                "sports": self.sports_ggr,
            },
            "players": {
                "unique_active": self.unique_players,
                "depositing": self.depositing_players,
                "first_time_depositors": self.ftd_count,
            },
            "transactions": {
                "total_deposits": self.total_deposits,
                "total_withdrawals": self.total_withdrawals,
                "deposit_count": self.deposit_count,
                "withdrawal_count": self.withdrawal_count,
            },
            "tax": {
                "rate": self.tax_rate,
                "calculated_amount": self.calculated_tax,
            },
            "generated_at": self.generated_at.isoformat(),
        }


class RegulatoryReportingService:
    """
    Service for generating regulatory compliance reports.

    Supports multiple jurisdictions and report types.
    """

    # Jurisdiction-specific tax rates
    TAX_RATES = {
        "MGA": 0.05,  # Malta Gaming Authority - 5%
        "UKGC": 0.21,  # UK Gambling Commission - 21%
        "CURACAO": 0.02,  # Curacao - 2%
        "GIBRALTAR": 0.01,  # Gibraltar - 1%
        "ISLE_OF_MAN": 0.15,  # Isle of Man - 15%
        "NEW_JERSEY": 0.15,  # NJ - 15%
        "PENNSYLVANIA": 0.54,  # PA - 54% (slots), simplified here
        "DEFAULT": 0.10,
    }

    def __init__(self):
        self.audit_logger = get_audit_logger()
        logger.info("Regulatory Reporting Service initialized")

    async def generate_gli19_report(
        self,
        tenant_id: str,
        period_start: date,
        period_end: date,
    ) -> GLI19Report:
        """
        Generate GLI-19 Responsible Gaming compliance report.

        In production, this would query the data warehouse for actual metrics.
        """
        report_id = str(uuid.uuid4())

        # In production, query actual data
        report = GLI19Report(
            report_id=report_id,
            tenant_id=tenant_id,
            period_start=period_start,
            period_end=period_end,
        )

        # Log report generation
        await self.audit_logger.log_report_event(
            report_id=report_id,
            report_type=ReportType.GLI19_RG.value,
            tenant_id=tenant_id,
            action="generated",
        )

        logger.info(f"Generated GLI-19 report {report_id} for tenant {tenant_id}")
        return report

    async def generate_tax_report(
        self,
        tenant_id: str,
        jurisdiction: str,
        period_start: date,
        period_end: date,
        currency: str = "USD",
    ) -> TaxReport:
        """
        Generate GGR/NGR tax report for a jurisdiction.

        In production, this would:
        1. Query transaction and gaming data
        2. Calculate GGR/NGR per jurisdiction rules
        3. Apply correct tax rate
        """
        report_id = str(uuid.uuid4())
        tax_rate = self.TAX_RATES.get(jurisdiction.upper(), self.TAX_RATES["DEFAULT"])

        report = TaxReport(
            report_id=report_id,
            tenant_id=tenant_id,
            jurisdiction=jurisdiction,
            period_start=period_start,
            period_end=period_end,
            currency=currency,
            tax_rate=tax_rate,
        )

        # Calculate tax (would use actual figures in production)
        report.calculated_tax = report.ngr * tax_rate

        await self.audit_logger.log_report_event(
            report_id=report_id,
            report_type=ReportType.GGR_TAX.value,
            tenant_id=tenant_id,
            action="generated",
        )

        logger.info(f"Generated tax report {report_id} for {jurisdiction}")
        return report

    async def generate_aml_transaction_report(
        self,
        tenant_id: str,
        period_start: date,
        period_end: date,
        threshold: float = 10000,
    ) -> Dict[str, Any]:
        """
        Generate AML transaction report for regulatory submission.

        Includes:
        - Large transaction report (LTR)
        - Suspicious activity summary
        - High-risk customer list
        """
        report_id = str(uuid.uuid4())

        report = {
            "report_id": report_id,
            "tenant_id": tenant_id,
            "report_type": ReportType.AML_TRANSACTION.value,
            "period": {
                "start": period_start.isoformat(),
                "end": period_end.isoformat(),
            },
            "threshold": threshold,
            "large_transactions": [],  # Would be populated from data
            "suspicious_activity_count": 0,
            "sars_filed": 0,
            "high_risk_customers": 0,
            "pep_transactions": 0,
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }

        await self.audit_logger.log_report_event(
            report_id=report_id,
            report_type=ReportType.AML_TRANSACTION.value,
            tenant_id=tenant_id,
            action="generated",
        )

        return report

    async def generate_self_exclusion_report(
        self,
        tenant_id: str,
        period_start: date,
        period_end: date,
    ) -> Dict[str, Any]:
        """
        Generate self-exclusion compliance report.

        Required for most jurisdictions to demonstrate RG compliance.
        """
        report_id = str(uuid.uuid4())

        report = {
            "report_id": report_id,
            "tenant_id": tenant_id,
            "report_type": ReportType.SELF_EXCLUSION.value,
            "period": {
                "start": period_start.isoformat(),
                "end": period_end.isoformat(),
            },
            "statistics": {
                "new_exclusions": 0,
                "active_exclusions": 0,
                "expired_exclusions": 0,
                "breach_attempts": 0,  # Attempts to play while excluded
                "breach_prevented": 0,
                "reinstatements": 0,
            },
            "exclusion_periods": {
                "6_months": 0,
                "1_year": 0,
                "5_years": 0,
                "permanent": 0,
            },
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }

        await self.audit_logger.log_report_event(
            report_id=report_id,
            report_type=ReportType.SELF_EXCLUSION.value,
            tenant_id=tenant_id,
            action="generated",
        )

        return report

    async def generate_monthly_summary(
        self,
        tenant_id: str,
        year: int,
        month: int,
        jurisdiction: str,
    ) -> Dict[str, Any]:
        """
        Generate comprehensive monthly regulatory summary.

        Combines multiple report types for monthly submission.
        """
        period_start = date(year, month, 1)
        if month == 12:
            period_end = date(year + 1, 1, 1) - timedelta(days=1)
        else:
            period_end = date(year, month + 1, 1) - timedelta(days=1)

        report_id = str(uuid.uuid4())

        # Generate component reports
        gli19 = await self.generate_gli19_report(tenant_id, period_start, period_end)
        tax = await self.generate_tax_report(tenant_id, jurisdiction, period_start, period_end)
        aml = await self.generate_aml_transaction_report(tenant_id, period_start, period_end)
        exclusion = await self.generate_self_exclusion_report(tenant_id, period_start, period_end)

        summary = {
            "report_id": report_id,
            "tenant_id": tenant_id,
            "report_type": ReportType.MONTHLY_SUMMARY.value,
            "jurisdiction": jurisdiction,
            "period": {
                "year": year,
                "month": month,
                "start": period_start.isoformat(),
                "end": period_end.isoformat(),
            },
            "components": {
                "responsible_gaming": gli19.to_dict(),
                "tax": tax.to_dict(),
                "aml": aml,
                "self_exclusion": exclusion,
            },
            "compliance_status": {
                "rg_compliant": True,  # Would be calculated
                "aml_compliant": True,
                "tax_compliant": True,
            },
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }

        await self.audit_logger.log_report_event(
            report_id=report_id,
            report_type=ReportType.MONTHLY_SUMMARY.value,
            tenant_id=tenant_id,
            action="generated",
        )

        logger.info(f"Generated monthly summary {report_id} for {year}-{month:02d}")
        return summary

    async def schedule_report(
        self,
        tenant_id: str,
        report_type: ReportType,
        jurisdiction: str,
        schedule: str,  # cron expression
    ) -> str:
        """
        Schedule recurring report generation.

        Returns schedule ID.
        """
        schedule_id = str(uuid.uuid4())

        # In production, this would create a scheduled job
        logger.info(
            f"Scheduled {report_type.value} report for tenant {tenant_id} "
            f"with schedule: {schedule}"
        )

        return schedule_id

    async def submit_report_to_regulator(
        self,
        report_id: str,
        regulator_endpoint: str,
        credentials: Dict[str, str],
    ) -> Dict[str, Any]:
        """
        Submit a generated report to the regulator.

        Returns submission confirmation.
        """
        # In production, this would:
        # 1. Format report per regulator requirements
        # 2. Authenticate with regulator API
        # 3. Submit report
        # 4. Store confirmation

        submission = {
            "report_id": report_id,
            "submitted_at": datetime.now(timezone.utc).isoformat(),
            "regulator_reference": f"REG-{report_id[:8].upper()}",
            "status": "submitted",
        }

        logger.info(f"Report {report_id} submitted to regulator")
        return submission

    def get_jurisdiction_requirements(
        self,
        jurisdiction: str,
    ) -> Dict[str, Any]:
        """Get reporting requirements for a jurisdiction."""
        requirements = {
            "MGA": {
                "monthly_reports": [
                    ReportType.GGR_TAX,
                    ReportType.PLAYER_ACTIVITY,
                    ReportType.GLI19_RG,
                ],
                "quarterly_reports": [ReportType.QUARTERLY_REVIEW],
                "tax_rate": 0.05,
                "reporting_deadline_days": 15,
            },
            "UKGC": {
                "monthly_reports": [
                    ReportType.GGR_TAX,
                    ReportType.GLI19_RG,
                    ReportType.SELF_EXCLUSION,
                ],
                "quarterly_reports": [ReportType.QUARTERLY_REVIEW, ReportType.AML_TRANSACTION],
                "tax_rate": 0.21,
                "reporting_deadline_days": 30,
            },
            "CURACAO": {
                "monthly_reports": [ReportType.GGR_TAX],
                "quarterly_reports": [ReportType.PLAYER_ACTIVITY],
                "tax_rate": 0.02,
                "reporting_deadline_days": 30,
            },
        }

        return requirements.get(
            jurisdiction.upper(),
            {
                "monthly_reports": [ReportType.GGR_TAX],
                "quarterly_reports": [],
                "tax_rate": 0.10,
                "reporting_deadline_days": 30,
            },
        )
