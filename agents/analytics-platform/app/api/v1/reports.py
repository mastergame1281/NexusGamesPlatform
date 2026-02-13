"""Reports and SAR API endpoints."""
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.responses import JSONResponse

from app.api.deps import (
    get_report_service,
    get_sar_service,
    get_current_user,
    require_roles,
    CurrentUser,
)
from app.models.report import (
    ReportType,
    ReportFormat,
    ReportRequest,
    ReportResponse,
    ReportTemplate,
    SARStatus,
    SARReport,
    SARCreateRequest,
    SARUpdateRequest,
)
from app.services.report_service import ReportService
from app.services.sar_service import SARService

router = APIRouter()


# Report endpoints

@router.get("/templates", response_model=List[ReportTemplate])
async def get_templates(
    current_user: CurrentUser = Depends(get_current_user),
    report_service: ReportService = Depends(get_report_service),
):
    """Get available report templates."""
    return report_service.get_report_templates()


@router.post("/generate", response_model=ReportResponse, status_code=status.HTTP_202_ACCEPTED)
async def generate_report(
    request: ReportRequest,
    current_user: CurrentUser = Depends(get_current_user),
    report_service: ReportService = Depends(get_report_service),
):
    """
    Generate a new report.
    
    Report generation is asynchronous. Check the status
    using GET /reports/{id} endpoint.
    """
    return await report_service.generate_report(request)


@router.get("", response_model=List[ReportResponse])
async def list_reports(
    tenant_id: Optional[str] = Query(None, alias="tenantId"),
    limit: int = Query(20, ge=1, le=100),
    current_user: CurrentUser = Depends(get_current_user),
    report_service: ReportService = Depends(get_report_service),
):
    """List all reports for the tenant."""
    return await report_service.list_reports(
        tenant_id=tenant_id or current_user.tenant_id,
        limit=limit,
    )


@router.get("/{report_id}", response_model=ReportResponse)
async def get_report(
    report_id: str,
    current_user: CurrentUser = Depends(get_current_user),
    report_service: ReportService = Depends(get_report_service),
):
    """Get report status and details."""
    report = await report_service.get_report(report_id)
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found",
        )
    return report


@router.get("/{report_id}/download")
async def download_report(
    report_id: str,
    format: Optional[ReportFormat] = Query(None),
    current_user: CurrentUser = Depends(get_current_user),
    report_service: ReportService = Depends(get_report_service),
):
    """Download report in the specified format."""
    result = await report_service.get_report_download(report_id, format)

    if "error" in result:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND if result["error"] == "Report not found" else status.HTTP_400_BAD_REQUEST,
            detail=result["error"],
        )

    return JSONResponse(
        content=result["data"],
        media_type=result["contentType"],
        headers={
            "Content-Disposition": f'attachment; filename="report-{report_id}.json"'
        },
    )


# SAR (Suspicious Activity Report) endpoints

@router.post("/sar", response_model=SARReport, status_code=status.HTTP_201_CREATED)
async def create_sar(
    request: SARCreateRequest,
    current_user: CurrentUser = Depends(require_roles("analyst", "compliance_officer", "admin")),
    sar_service: SARService = Depends(get_sar_service),
):
    """
    Create a new Suspicious Activity Report.
    
    Requires analyst, compliance_officer, or admin role.
    """
    return await sar_service.create_sar(
        request=request,
        analyst_id=current_user.id,
        tenant_id=current_user.tenant_id or "default",
    )


@router.get("/sar", response_model=List[SARReport])
async def list_sars(
    status: Optional[SARStatus] = Query(None),
    page: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_user: CurrentUser = Depends(require_roles("analyst", "compliance_officer", "admin")),
    sar_service: SARService = Depends(get_sar_service),
):
    """List SARs for the tenant."""
    return await sar_service.list_sars(
        tenant_id=current_user.tenant_id or "default",
        status=status,
        limit=limit,
        offset=page * limit,
    )


@router.get("/sar/{sar_id}", response_model=SARReport)
async def get_sar(
    sar_id: str,
    current_user: CurrentUser = Depends(require_roles("analyst", "compliance_officer", "admin")),
    sar_service: SARService = Depends(get_sar_service),
):
    """Get SAR details."""
    sar = await sar_service.get_sar(sar_id, current_user.tenant_id)
    if not sar:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="SAR not found",
        )
    return sar


@router.patch("/sar/{sar_id}", response_model=SARReport)
async def update_sar(
    sar_id: str,
    request: SARUpdateRequest,
    current_user: CurrentUser = Depends(require_roles("analyst", "compliance_officer", "admin")),
    sar_service: SARService = Depends(get_sar_service),
):
    """Update a SAR (only in DRAFT or PENDING_REVIEW status)."""
    sar = await sar_service.update_sar(
        sar_id=sar_id,
        request=request,
        analyst_id=current_user.id,
    )
    if not sar:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot update SAR (not found or invalid status)",
        )
    return sar


@router.post("/sar/{sar_id}/submit-review", response_model=SARReport)
async def submit_sar_for_review(
    sar_id: str,
    current_user: CurrentUser = Depends(require_roles("analyst", "compliance_officer", "admin")),
    sar_service: SARService = Depends(get_sar_service),
):
    """Submit SAR for review."""
    sar = await sar_service.submit_for_review(sar_id, current_user.id)
    if not sar:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot submit SAR for review",
        )
    return sar


@router.post("/sar/{sar_id}/approve", response_model=SARReport)
async def approve_sar(
    sar_id: str,
    current_user: CurrentUser = Depends(require_roles("compliance_officer", "admin")),
    sar_service: SARService = Depends(get_sar_service),
):
    """Approve a SAR after review (compliance officer only)."""
    sar = await sar_service.approve_sar(sar_id, current_user.id)
    if not sar:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot approve SAR",
        )
    return sar


@router.post("/sar/{sar_id}/submit-regulator", response_model=SARReport)
async def submit_sar_to_regulator(
    sar_id: str,
    current_user: CurrentUser = Depends(require_roles("compliance_officer", "admin")),
    sar_service: SARService = Depends(get_sar_service),
):
    """Submit approved SAR to regulatory authority."""
    sar = await sar_service.submit_to_regulator(sar_id, current_user.id)
    if not sar:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot submit SAR to regulator (must be approved first)",
        )
    return sar
