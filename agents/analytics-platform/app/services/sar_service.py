"""
SAR (Suspicious Activity Report) Service for AML Compliance.

This service handles:
- SAR creation and management
- Transaction analysis for suspicious patterns
- Regulatory submission preparation
- Audit trail for compliance
"""
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional
import uuid
import logging

from app.models.report import (
    SARStatus,
    SARReason,
    SARReport,
    SARCreateRequest,
    SARUpdateRequest,
    TransactionSummary,
)
from app.audit.logger import get_audit_logger
from app.config import settings

logger = logging.getLogger(__name__)

# In-memory storage for demo (would use database in production)
_sar_store: Dict[str, SARReport] = {}


class SARService:
    """
    Service for Suspicious Activity Report management.

    Implements AML compliance requirements:
    - SAR creation with proper documentation
    - Review workflow
    - Regulatory submission tracking
    - Full audit trail
    """

    def __init__(self):
        self.audit_logger = get_audit_logger()

    async def create_sar(
        self,
        request: SARCreateRequest,
        analyst_id: str,
        tenant_id: str,
    ) -> SARReport:
        """
        Create a new Suspicious Activity Report.

        Args:
            request: SAR creation request with player and reason details.
            analyst_id: ID of the analyst creating the SAR.
            tenant_id: Tenant context.

        Returns:
            Created SAR report.
        """
        sar_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc)

        # Fetch transaction summary for the player (last 90 days)
        transaction_summary = await self._get_player_transaction_summary(
            request.player_id,
            tenant_id,
            days=90,
        )

        sar = SARReport(
            id=sar_id,
            playerId=request.player_id,
            tenantId=tenant_id,
            alertId=request.alert_id,
            status=SARStatus.DRAFT,
            reason=request.reason,
            reasonDetails=request.reason_details,
            transactionSummary=transaction_summary,
            narrative=request.narrative,
            createdBy=analyst_id,
            createdAt=now,
            reviewedBy=None,
            reviewedAt=None,
            submittedAt=None,
            regulatoryReference=None,
        )

        _sar_store[sar_id] = sar

        # Log SAR creation for audit
        await self.audit_logger.log_sar_event(
            actor_id=analyst_id,
            sar_id=sar_id,
            action="created",
            player_id=request.player_id,
            tenant_id=tenant_id,
        )

        logger.info(f"SAR created: {sar_id} for player {request.player_id}")
        return sar

    async def get_sar(
        self,
        sar_id: str,
        tenant_id: Optional[str] = None,
    ) -> Optional[SARReport]:
        """Get SAR by ID."""
        sar = _sar_store.get(sar_id)
        if sar and tenant_id and sar.tenant_id != tenant_id:
            return None
        return sar

    async def list_sars(
        self,
        tenant_id: str,
        status: Optional[SARStatus] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> List[SARReport]:
        """List SARs for a tenant."""
        sars = [s for s in _sar_store.values() if s.tenant_id == tenant_id]

        if status:
            sars = [s for s in sars if s.status == status]

        sars.sort(key=lambda s: s.created_at, reverse=True)
        return sars[offset:offset + limit]

    async def update_sar(
        self,
        sar_id: str,
        request: SARUpdateRequest,
        analyst_id: str,
    ) -> Optional[SARReport]:
        """Update an existing SAR."""
        sar = await self.get_sar(sar_id)
        if not sar:
            return None

        # Only allow updates in DRAFT or PENDING_REVIEW status
        if sar.status not in [SARStatus.DRAFT, SARStatus.PENDING_REVIEW]:
            logger.warning(f"Cannot update SAR {sar_id} in status {sar.status}")
            return None

        # Apply updates
        if request.reason:
            sar.reason = request.reason
        if request.reason_details:
            sar.reason_details = request.reason_details
        if request.narrative:
            sar.narrative = request.narrative
        if request.status:
            sar.status = request.status

        # Log update
        await self.audit_logger.log_sar_event(
            actor_id=analyst_id,
            sar_id=sar_id,
            action="updated",
            player_id=sar.player_id,
            tenant_id=sar.tenant_id,
        )

        return sar

    async def submit_for_review(
        self,
        sar_id: str,
        analyst_id: str,
    ) -> Optional[SARReport]:
        """Submit SAR for review."""
        sar = await self.get_sar(sar_id)
        if not sar or sar.status != SARStatus.DRAFT:
            return None

        sar.status = SARStatus.PENDING_REVIEW

        await self.audit_logger.log_sar_event(
            actor_id=analyst_id,
            sar_id=sar_id,
            action="submitted_for_review",
            player_id=sar.player_id,
            tenant_id=sar.tenant_id,
        )

        return sar

    async def approve_sar(
        self,
        sar_id: str,
        reviewer_id: str,
    ) -> Optional[SARReport]:
        """Approve a SAR after review."""
        sar = await self.get_sar(sar_id)
        if not sar or sar.status != SARStatus.PENDING_REVIEW:
            return None

        sar.status = SARStatus.APPROVED
        sar.reviewed_by = reviewer_id
        sar.reviewed_at = datetime.now(timezone.utc)

        await self.audit_logger.log_sar_event(
            actor_id=reviewer_id,
            sar_id=sar_id,
            action="approved",
            player_id=sar.player_id,
            tenant_id=sar.tenant_id,
        )

        return sar

    async def submit_to_regulator(
        self,
        sar_id: str,
        submitter_id: str,
    ) -> Optional[SARReport]:
        """
        Submit SAR to regulatory authority.

        In production, this would:
        1. Format SAR according to regulatory requirements
        2. Submit via secure API or portal
        3. Store regulatory reference number
        """
        sar = await self.get_sar(sar_id)
        if not sar or sar.status != SARStatus.APPROVED:
            return None

        # Generate regulatory reference (in production, comes from regulator)
        sar.regulatory_reference = f"REG-{datetime.now().strftime(chr(37)+'Y%m%d')}-{sar_id[:8].upper()}"
        sar.status = SARStatus.SUBMITTED
        sar.submitted_at = datetime.now(timezone.utc)

        await self.audit_logger.log_sar_event(
            actor_id=submitter_id,
            sar_id=sar_id,
            action="submitted_to_regulator",
            player_id=sar.player_id,
            tenant_id=sar.tenant_id,
        )

        logger.info(f"SAR {sar_id} submitted to regulator: {sar.regulatory_reference}")
        return sar

    async def _get_player_transaction_summary(
        self,
        player_id: str,
        tenant_id: str,
        days: int = 90,
    ) -> TransactionSummary:
        """
        Get transaction summary for a player.

        In production, this would query the transaction database.
        """
        # Mock implementation
        return TransactionSummary(
            totalDeposits="0.00",
            totalWithdrawals="0.00",
            transactionCount=0,
            periodDays=days,
            largestTransaction="0.00",
            averageTransaction="0.00",
        )
