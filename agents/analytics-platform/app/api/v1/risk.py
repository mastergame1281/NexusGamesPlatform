"""
Risk Assessment API endpoints.

Provides:
- RG (Responsible Gaming) risk scoring
- AML (Anti-Money Laundering) detection
- Player segmentation
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import logging

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.ml.rg_risk_scorer import (
    RGRiskScorer,
    RGRiskScore,
    RGRiskLevel,
    PlayerBehaviorData,
)
from app.ml.aml_detector import (
    AMLDetector,
    AMLAlert,
    AMLAlertType,
    Transaction,
    PlayerAMLProfile,
)
from app.ml.player_segmentation import (
    PlayerSegmentation,
    SegmentationResult,
    PlayerMetrics,
)
from app.api.deps import get_current_user, require_roles

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/risk", tags=["Risk Assessment"])

# Initialize services
rg_scorer = RGRiskScorer()
aml_detector = AMLDetector()
segmentation = PlayerSegmentation()


# ============ Request/Response Models ============

class PlayerBehaviorRequest(BaseModel):
    """Request model for RG risk assessment."""
    player_id: str
    tenant_id: str
    sessions_last_7d: int = 0
    sessions_last_30d: int = 0
    avg_session_duration_minutes: float = 0
    max_session_duration_minutes: float = 0
    late_night_sessions_pct: float = 0
    deposits_last_7d: float = 0
    deposits_last_30d: float = 0
    deposit_frequency_7d: int = 0
    deposit_velocity_increase_pct: float = 0
    total_wagered_7d: float = 0
    total_wagered_30d: float = 0
    net_loss_7d: float = 0
    net_loss_30d: float = 0
    loss_chasing_events: int = 0
    deposit_limit_hits: int = 0
    loss_limit_hits: int = 0
    session_limit_hits: int = 0
    limit_increase_requests: int = 0
    limit_decrease_requests: int = 0
    reality_check_dismissals: int = 0
    reality_check_break_taken: int = 0
    previous_cooling_off_periods: int = 0
    days_since_last_cooling_off: Optional[int] = None


class TransactionRequest(BaseModel):
    """Request model for transaction analysis."""
    transaction_id: str
    player_id: str
    tenant_id: str
    type: str  # deposit, withdrawal, bet, win
    amount: float
    currency: str = "USD"
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    payment_method: Optional[str] = None
    ip_address: Optional[str] = None
    country: Optional[str] = None


class PlayerAMLProfileRequest(BaseModel):
    """Request model for AML profile analysis."""
    player_id: str
    tenant_id: str
    kyc_level: str = "basic"
    country: str = ""
    total_deposits_30d: float = 0
    total_withdrawals_30d: float = 0
    deposit_count_30d: int = 0
    withdrawal_count_30d: int = 0
    total_wagered_30d: float = 0
    total_won_30d: float = 0
    play_through_ratio: float = 0
    pep_status: bool = False
    sanctions_match: bool = False
    adverse_media: bool = False
    linked_accounts: List[str] = []
    shared_device_accounts: List[str] = []


class PlayerMetricsRequest(BaseModel):
    """Request model for player segmentation."""
    player_id: str
    tenant_id: str
    registration_date: datetime
    days_since_registration: int = 0
    lifetime_deposits: float = 0
    lifetime_wagered: float = 0
    lifetime_ggr: float = 0
    deposits_last_30d: float = 0
    ggr_last_30d: float = 0
    total_sessions: int = 0
    sessions_last_7d: int = 0
    sessions_last_30d: int = 0
    days_since_last_session: int = 0
    avg_session_duration_minutes: float = 0
    slots_wagered_pct: float = 0
    table_games_wagered_pct: float = 0
    live_casino_wagered_pct: float = 0
    sports_wagered_pct: float = 0
    bonuses_claimed: int = 0
    bonus_conversion_rate: float = 0
    wagering_completion_rate: float = 0
    logins_last_30d: int = 0
    deposit_frequency_30d: int = 0


class RiskScoreResponse(BaseModel):
    """Response model for RG risk score."""
    player_id: str
    overall_score: float
    risk_level: str
    risk_factors: List[str]
    recommendations: List[str]
    behavioral_indicators: Dict[str, float]
    assessed_at: str


class AMLAlertResponse(BaseModel):
    """Response model for AML alerts."""
    alerts: List[Dict[str, Any]]
    alert_count: int
    highest_severity: Optional[str] = None


class SegmentationResponse(BaseModel):
    """Response model for player segmentation."""
    player_id: str
    tenant_id: str
    value_segment: str
    lifecycle_segment: str
    behavioral_segment: str
    ltv_score: float
    engagement_score: float
    churn_risk: str
    churn_probability: float
    recommended_actions: List[str]
    personalization_tags: List[str]


# ============ RG Risk Assessment Endpoints ============

@router.post("/rg/score", response_model=RiskScoreResponse)
async def calculate_rg_risk_score(
    request: PlayerBehaviorRequest,
    # current_user: dict = Depends(require_role(["analyst", "admin"])),
) -> RiskScoreResponse:
    """
    Calculate responsible gaming risk score for a player.

    Returns a comprehensive risk assessment including:
    - Overall risk score (0-100)
    - Risk level (low, medium, high, critical)
    - Identified risk factors
    - Recommended interventions
    """
    behavior = PlayerBehaviorData(
        player_id=request.player_id,
        tenant_id=request.tenant_id,
        sessions_last_7d=request.sessions_last_7d,
        sessions_last_30d=request.sessions_last_30d,
        avg_session_duration_minutes=request.avg_session_duration_minutes,
        max_session_duration_minutes=request.max_session_duration_minutes,
        late_night_sessions_pct=request.late_night_sessions_pct,
        deposits_last_7d=request.deposits_last_7d,
        deposits_last_30d=request.deposits_last_30d,
        deposit_frequency_7d=request.deposit_frequency_7d,
        deposit_velocity_increase_pct=request.deposit_velocity_increase_pct,
        total_wagered_7d=request.total_wagered_7d,
        total_wagered_30d=request.total_wagered_30d,
        net_loss_7d=request.net_loss_7d,
        net_loss_30d=request.net_loss_30d,
        loss_chasing_events=request.loss_chasing_events,
        deposit_limit_hits=request.deposit_limit_hits,
        loss_limit_hits=request.loss_limit_hits,
        session_limit_hits=request.session_limit_hits,
        limit_increase_requests=request.limit_increase_requests,
        limit_decrease_requests=request.limit_decrease_requests,
        reality_check_dismissals=request.reality_check_dismissals,
        reality_check_break_taken=request.reality_check_break_taken,
        previous_cooling_off_periods=request.previous_cooling_off_periods,
        days_since_last_cooling_off=request.days_since_last_cooling_off,
    )

    score = await rg_scorer.calculate_risk_score(behavior)

    return RiskScoreResponse(
        player_id=score.player_id,
        overall_score=score.overall_score,
        risk_level=score.risk_level.value,
        risk_factors=score.risk_factors,
        recommendations=score.recommendations,
        behavioral_indicators=score.behavioral_indicators,
        assessed_at=score.assessed_at.isoformat(),
    )


@router.get("/rg/interventions/{player_id}")
async def get_rg_interventions(
    player_id: str,
    risk_level: RGRiskLevel = Query(...),
    risk_score: float = Query(...),
) -> Dict[str, Any]:
    """Get recommended RG interventions for a player."""
    # Create a minimal risk score object for intervention lookup
    score = RGRiskScore(
        player_id=player_id,
        overall_score=risk_score,
        risk_level=risk_level,
        risk_factors=[],
        recommendations=[],
        behavioral_indicators={},
    )

    interventions = await rg_scorer.get_intervention_recommendations(score)

    return {
        "player_id": player_id,
        "risk_level": risk_level.value,
        "interventions": interventions,
    }


# ============ AML Detection Endpoints ============

@router.post("/aml/analyze-transaction", response_model=AMLAlertResponse)
async def analyze_transaction_for_aml(
    transaction: TransactionRequest,
    recent_transactions: List[TransactionRequest] = [],
    profile: Optional[PlayerAMLProfileRequest] = None,
) -> AMLAlertResponse:
    """
    Analyze a transaction for AML indicators.

    Returns any generated alerts for suspicious activity.
    """
    tx = Transaction(
        transaction_id=transaction.transaction_id,
        player_id=transaction.player_id,
        tenant_id=transaction.tenant_id,
        type=transaction.type,
        amount=transaction.amount,
        currency=transaction.currency,
        timestamp=transaction.timestamp,
        payment_method=transaction.payment_method,
        ip_address=transaction.ip_address,
        country=transaction.country,
    )

    recent = [
        Transaction(
            transaction_id=t.transaction_id,
            player_id=t.player_id,
            tenant_id=t.tenant_id,
            type=t.type,
            amount=t.amount,
            currency=t.currency,
            timestamp=t.timestamp,
            payment_method=t.payment_method,
            ip_address=t.ip_address,
            country=t.country,
        )
        for t in recent_transactions
    ]

    player_profile = PlayerAMLProfile(
        player_id=profile.player_id if profile else transaction.player_id,
        tenant_id=profile.tenant_id if profile else transaction.tenant_id,
        kyc_level=profile.kyc_level if profile else "basic",
        country=profile.country if profile else "",
        total_deposits_30d=profile.total_deposits_30d if profile else 0,
        total_withdrawals_30d=profile.total_withdrawals_30d if profile else 0,
        pep_status=profile.pep_status if profile else False,
        sanctions_match=profile.sanctions_match if profile else False,
    )

    alerts = await aml_detector.analyze_transaction(tx, recent, player_profile)

    highest = None
    if alerts:
        severity_order = ["critical", "high", "medium", "low"]
        for sev in severity_order:
            if any(a.severity.value == sev for a in alerts):
                highest = sev
                break

    return AMLAlertResponse(
        alerts=[a.to_dict() for a in alerts],
        alert_count=len(alerts),
        highest_severity=highest,
    )


@router.post("/aml/analyze-profile")
async def analyze_player_aml_profile(
    profile: PlayerAMLProfileRequest,
    transactions: List[TransactionRequest] = [],
) -> Dict[str, Any]:
    """
    Analyze a player's overall AML risk profile.

    Returns comprehensive AML assessment including:
    - Risk score and tier
    - Generated alerts
    - Recommended actions
    """
    player_profile = PlayerAMLProfile(
        player_id=profile.player_id,
        tenant_id=profile.tenant_id,
        kyc_level=profile.kyc_level,
        country=profile.country,
        total_deposits_30d=profile.total_deposits_30d,
        total_withdrawals_30d=profile.total_withdrawals_30d,
        deposit_count_30d=profile.deposit_count_30d,
        withdrawal_count_30d=profile.withdrawal_count_30d,
        total_wagered_30d=profile.total_wagered_30d,
        total_won_30d=profile.total_won_30d,
        play_through_ratio=profile.play_through_ratio,
        pep_status=profile.pep_status,
        sanctions_match=profile.sanctions_match,
        adverse_media=profile.adverse_media,
        linked_accounts=profile.linked_accounts,
        shared_device_accounts=profile.shared_device_accounts,
    )

    txns = [
        Transaction(
            transaction_id=t.transaction_id,
            player_id=t.player_id,
            tenant_id=t.tenant_id,
            type=t.type,
            amount=t.amount,
            currency=t.currency,
            timestamp=t.timestamp,
        )
        for t in transactions
    ]

    alerts = await aml_detector.analyze_player_profile(player_profile, txns)
    risk_score, risk_tier = await aml_detector.calculate_player_risk_score(
        player_profile, alerts
    )

    return {
        "player_id": profile.player_id,
        "risk_score": risk_score,
        "risk_tier": risk_tier,
        "alerts": [a.to_dict() for a in alerts],
        "alert_count": len(alerts),
        "requires_enhanced_due_diligence": risk_tier in ["high", "prohibited"],
        "kyc_level_required": "full" if risk_tier in ["high", "prohibited"] else "enhanced" if risk_tier == "medium" else "basic",
    }


# ============ Player Segmentation Endpoints ============

@router.post("/segmentation/analyze", response_model=SegmentationResponse)
async def segment_player(
    metrics: PlayerMetricsRequest,
) -> SegmentationResponse:
    """
    Analyze and segment a player.

    Returns:
    - Value segment (VIP, high_value, etc.)
    - Lifecycle segment (new, active, at_risk, churned)
    - Behavioral segment (slots_enthusiast, sports_bettor, etc.)
    - LTV and engagement scores
    - Churn prediction
    - Personalization recommendations
    """
    player_metrics = PlayerMetrics(
        player_id=metrics.player_id,
        tenant_id=metrics.tenant_id,
        registration_date=metrics.registration_date,
        days_since_registration=metrics.days_since_registration,
        lifetime_deposits=metrics.lifetime_deposits,
        lifetime_wagered=metrics.lifetime_wagered,
        lifetime_ggr=metrics.lifetime_ggr,
        deposits_last_30d=metrics.deposits_last_30d,
        ggr_last_30d=metrics.ggr_last_30d,
        total_sessions=metrics.total_sessions,
        sessions_last_7d=metrics.sessions_last_7d,
        sessions_last_30d=metrics.sessions_last_30d,
        days_since_last_session=metrics.days_since_last_session,
        avg_session_duration_minutes=metrics.avg_session_duration_minutes,
        slots_wagered_pct=metrics.slots_wagered_pct,
        table_games_wagered_pct=metrics.table_games_wagered_pct,
        live_casino_wagered_pct=metrics.live_casino_wagered_pct,
        sports_wagered_pct=metrics.sports_wagered_pct,
        bonuses_claimed=metrics.bonuses_claimed,
        bonus_conversion_rate=metrics.bonus_conversion_rate,
        wagering_completion_rate=metrics.wagering_completion_rate,
        logins_last_30d=metrics.logins_last_30d,
        deposit_frequency_30d=metrics.deposit_frequency_30d,
    )

    result = await segmentation.segment_player(player_metrics)

    return SegmentationResponse(
        player_id=result.player_id,
        tenant_id=result.tenant_id,
        value_segment=result.value_segment.value,
        lifecycle_segment=result.lifecycle_segment.value,
        behavioral_segment=result.behavioral_segment.value,
        ltv_score=result.ltv_score,
        engagement_score=result.engagement_score,
        churn_risk=result.churn_risk.value,
        churn_probability=result.churn_probability,
        recommended_actions=result.recommended_actions,
        personalization_tags=result.personalization_tags,
    )


@router.post("/segmentation/batch")
async def batch_segment_players(
    players: List[PlayerMetricsRequest],
) -> Dict[str, Any]:
    """
    Segment multiple players in batch.

    Returns individual results and aggregate distribution.
    """
    player_metrics_list = [
        PlayerMetrics(
            player_id=m.player_id,
            tenant_id=m.tenant_id,
            registration_date=m.registration_date,
            days_since_registration=m.days_since_registration,
            lifetime_deposits=m.lifetime_deposits,
            lifetime_wagered=m.lifetime_wagered,
            lifetime_ggr=m.lifetime_ggr,
            deposits_last_30d=m.deposits_last_30d,
            ggr_last_30d=m.ggr_last_30d,
            total_sessions=m.total_sessions,
            sessions_last_7d=m.sessions_last_7d,
            sessions_last_30d=m.sessions_last_30d,
            days_since_last_session=m.days_since_last_session,
            avg_session_duration_minutes=m.avg_session_duration_minutes,
            slots_wagered_pct=m.slots_wagered_pct,
            table_games_wagered_pct=m.table_games_wagered_pct,
            live_casino_wagered_pct=m.live_casino_wagered_pct,
            sports_wagered_pct=m.sports_wagered_pct,
            bonuses_claimed=m.bonuses_claimed,
            bonus_conversion_rate=m.bonus_conversion_rate,
            wagering_completion_rate=m.wagering_completion_rate,
            logins_last_30d=m.logins_last_30d,
            deposit_frequency_30d=m.deposit_frequency_30d,
        )
        for m in players
    ]

    results = await segmentation.batch_segment_players(player_metrics_list)
    distribution = await segmentation.get_segment_distribution(results)

    return {
        "results": [r.to_dict() for r in results],
        "count": len(results),
        "distribution": distribution,
    }
