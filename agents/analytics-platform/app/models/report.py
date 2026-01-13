"""Report and SAR (Suspicious Activity Report) models."""
from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class ReportType(str, Enum):
    """Types of reports that can be generated."""
    REVENUE = "REVENUE"
    PLAYER = "PLAYER"
    GAME = "GAME"
    BONUS = "BONUS"
    COMPLIANCE = "COMPLIANCE"
    REGULATORY = "REGULATORY"
    CUSTOM = "CUSTOM"


class ReportFormat(str, Enum):
    """Available report output formats."""
    JSON = "JSON"
    CSV = "CSV"
    PDF = "PDF"
    EXCEL = "EXCEL"


class ReportStatus(str, Enum):
    """Status of report generation."""
    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    EXPIRED = "EXPIRED"


class ReportRequest(BaseModel):
    """Request to generate a report."""
    type: ReportType
    format: ReportFormat
    start_date: str = Field(..., alias="startDate")
    end_date: str = Field(..., alias="endDate")
    tenant_id: Optional[str] = Field(None, alias="tenantId")
    filters: Optional[Dict[str, Any]] = None

    class Config:
        populate_by_name = True


class ReportResponse(BaseModel):
    """Report metadata and status."""
    id: str
    type: ReportType
    format: ReportFormat
    status: ReportStatus
    created_at: datetime = Field(alias="createdAt")
    completed_at: Optional[datetime] = Field(None, alias="completedAt")
    download_url: Optional[str] = Field(None, alias="downloadUrl")
    expires_at: Optional[datetime] = Field(None, alias="expiresAt")
    error_message: Optional[str] = Field(None, alias="errorMessage")

    class Config:
        populate_by_name = True


class ReportTemplate(BaseModel):
    """Report template definition."""
    id: str
    name: str
    description: str
    type: ReportType
    supported_formats: List[ReportFormat] = Field(alias="supportedFormats")
    default_filters: Optional[Dict[str, Any]] = Field(None, alias="defaultFilters")

    class Config:
        populate_by_name = True


# SAR (Suspicious Activity Report) Models for AML Compliance

class SARStatus(str, Enum):
    """Status of a Suspicious Activity Report."""
    DRAFT = "DRAFT"
    PENDING_REVIEW = "PENDING_REVIEW"
    APPROVED = "APPROVED"
    SUBMITTED = "SUBMITTED"
    REJECTED = "REJECTED"
    CLOSED = "CLOSED"


class SARReason(str, Enum):
    """Reasons for filing a SAR."""
    UNUSUAL_TRANSACTION_PATTERN = "UNUSUAL_TRANSACTION_PATTERN"
    HIGH_VELOCITY_DEPOSITS = "HIGH_VELOCITY_DEPOSITS"
    STRUCTURING = "STRUCTURING"
    SUSPICIOUS_SOURCE_OF_FUNDS = "SUSPICIOUS_SOURCE_OF_FUNDS"
    IDENTITY_MISMATCH = "IDENTITY_MISMATCH"
    THIRD_PARTY_DEPOSITS = "THIRD_PARTY_DEPOSITS"
    CHIP_DUMPING = "CHIP_DUMPING"
    BONUS_ABUSE = "BONUS_ABUSE"
    OTHER = "OTHER"


class TransactionSummary(BaseModel):
    """Summary of transactions related to a SAR."""
    total_deposits: str = Field(alias="totalDeposits")
    total_withdrawals: str = Field(alias="totalWithdrawals")
    transaction_count: int = Field(alias="transactionCount")
    period_days: int = Field(alias="periodDays")
    largest_transaction: str = Field(alias="largestTransaction")
    average_transaction: str = Field(alias="averageTransaction")

    class Config:
        populate_by_name = True


class SARReport(BaseModel):
    """Suspicious Activity Report for regulatory compliance."""
    id: str
    player_id: str = Field(alias="playerId")
    tenant_id: str = Field(alias="tenantId")
    alert_id: Optional[str] = Field(None, alias="alertId")
    status: SARStatus
    reason: SARReason
    reason_details: str = Field(alias="reasonDetails")
    transaction_summary: TransactionSummary = Field(alias="transactionSummary")
    narrative: str
    created_by: str = Field(alias="createdBy")
    created_at: datetime = Field(alias="createdAt")
    reviewed_by: Optional[str] = Field(None, alias="reviewedBy")
    reviewed_at: Optional[datetime] = Field(None, alias="reviewedAt")
    submitted_at: Optional[datetime] = Field(None, alias="submittedAt")
    regulatory_reference: Optional[str] = Field(None, alias="regulatoryReference")

    class Config:
        populate_by_name = True


class SARCreateRequest(BaseModel):
    """Request to create a new SAR."""
    player_id: str = Field(..., alias="playerId")
    alert_id: Optional[str] = Field(None, alias="alertId")
    reason: SARReason
    reason_details: str = Field(..., alias="reasonDetails")
    narrative: str

    class Config:
        populate_by_name = True


class SARUpdateRequest(BaseModel):
    """Request to update a SAR."""
    reason: Optional[SARReason] = None
    reason_details: Optional[str] = Field(None, alias="reasonDetails")
    narrative: Optional[str] = None
    status: Optional[SARStatus] = None

    class Config:
        populate_by_name = True
