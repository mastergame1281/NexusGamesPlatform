"""Report generation service."""
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional
import uuid
import logging

from app.models.report import (
    ReportType,
    ReportFormat,
    ReportStatus,
    ReportRequest,
    ReportResponse,
    ReportTemplate,
)
from app.config import settings

logger = logging.getLogger(__name__)


# In-memory storage for demo (would use database in production)
_reports_store: Dict[str, ReportResponse] = {}


class ReportService:
    """
    Service for generating and managing reports.

    Features:
    - Async report generation
    - Multiple output formats (JSON, CSV, PDF, Excel)
    - Report templates
    - Download management
    """

    def get_report_templates(self) -> List[ReportTemplate]:
        """Get available report templates."""
        return [
            ReportTemplate(
                id="revenue-daily",
                name="Daily Revenue Report",
                description="Daily breakdown of revenue by payment method and segment",
                type=ReportType.REVENUE,
                supportedFormats=[ReportFormat.JSON, ReportFormat.CSV, ReportFormat.EXCEL],
                defaultFilters={"groupBy": "DAILY"},
            ),
            ReportTemplate(
                id="player-activity",
                name="Player Activity Report",
                description="Player registration, activity, and retention metrics",
                type=ReportType.PLAYER,
                supportedFormats=[ReportFormat.JSON, ReportFormat.CSV, ReportFormat.EXCEL],
                defaultFilters=None,
            ),
            ReportTemplate(
                id="game-performance",
                name="Game Performance Report",
                description="Game sessions, bets, and GGR by provider and category",
                type=ReportType.GAME,
                supportedFormats=[ReportFormat.JSON, ReportFormat.CSV, ReportFormat.EXCEL],
                defaultFilters=None,
            ),
            ReportTemplate(
                id="bonus-roi",
                name="Bonus ROI Report",
                description="Bonus campaign performance and ROI analysis",
                type=ReportType.BONUS,
                supportedFormats=[ReportFormat.JSON, ReportFormat.CSV, ReportFormat.EXCEL],
                defaultFilters=None,
            ),
            ReportTemplate(
                id="compliance-audit",
                name="Compliance Audit Report",
                description="AML/KYC compliance status and SAR summary",
                type=ReportType.COMPLIANCE,
                supportedFormats=[ReportFormat.JSON, ReportFormat.PDF],
                defaultFilters=None,
            ),
            ReportTemplate(
                id="regulatory-submission",
                name="Regulatory Submission Report",
                description="Formatted report for regulatory submission",
                type=ReportType.REGULATORY,
                supportedFormats=[ReportFormat.PDF, ReportFormat.EXCEL],
                defaultFilters=None,
            ),
        ]

    async def generate_report(
        self,
        request: ReportRequest,
    ) -> ReportResponse:
        """
        Start async report generation.

        In production, this would:
        1. Create a report job in the queue
        2. Return immediately with pending status
        3. Worker processes the report async
        4. Updates status when complete
        """
        report_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc)

        report = ReportResponse(
            id=report_id,
            type=request.type,
            format=request.format,
            status=ReportStatus.PENDING,
            createdAt=now,
            completedAt=None,
            downloadUrl=None,
            expiresAt=now + timedelta(days=7),
            errorMessage=None,
        )

        # Store report (in production, this goes to database)
        _reports_store[report_id] = report

        logger.info(f"Report generation started: {report_id} type={request.type}")

        # In production, queue the job here
        # For demo, we immediately "complete" the report
        report.status = ReportStatus.COMPLETED
        report.completedAt = datetime.now(timezone.utc)
        report.downloadUrl = f"/api/v1/reports/{report_id}/download"

        return report

    async def list_reports(
        self,
        tenant_id: Optional[str] = None,
        limit: int = 20,
    ) -> List[ReportResponse]:
        """List reports for a tenant."""
        reports = list(_reports_store.values())

        # Filter by tenant if specified
        if tenant_id:
            # In production, filter by tenant_id from database
            pass

        # Sort by created_at descending
        reports.sort(key=lambda r: r.created_at, reverse=True)

        return reports[:limit]

    async def get_report(
        self,
        report_id: str,
    ) -> Optional[ReportResponse]:
        """Get report by ID."""
        return _reports_store.get(report_id)

    async def get_report_download(
        self,
        report_id: str,
        format: Optional[ReportFormat] = None,
    ) -> Dict[str, Any]:
        """
        Get report content for download.

        Returns the report data in the requested format.
        """
        report = await self.get_report(report_id)
        if not report:
            return {"error": "Report not found"}

        if report.status != ReportStatus.COMPLETED:
            return {"error": f"Report not ready: {report.status}"}

        # In production, retrieve from storage (S3, etc.)
        output_format = format or report.format

        content_types = {
            ReportFormat.JSON: "application/json",
            ReportFormat.CSV: "text/csv",
            ReportFormat.PDF: "application/pdf",
            ReportFormat.EXCEL: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }

        return {
            "contentType": content_types.get(output_format, "application/json"),
            "data": {
                "reportId": report_id,
                "type": report.type,
                "generatedAt": report.completed_at.isoformat() if report.completed_at else None,
                "data": [],  # Actual report data would go here
            },
        }
