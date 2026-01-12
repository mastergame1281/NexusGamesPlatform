"""
Responsible Gaming Risk Scorer.

GLI-19 compliant player risk assessment using behavioral indicators.
This module implements machine learning-based risk scoring for:
- Problem gambling detection
- Session pattern analysis
- Spending behavior monitoring
- Chasing losses detection
"""

import logging
from enum import Enum
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
import statistics

logger = logging.getLogger(__name__)


class RGRiskLevel(str, Enum):
    """Risk levels for responsible gaming assessment."""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


@dataclass
class RGRiskScore:
    """Responsible gaming risk score result."""
    player_id: str
    overall_score: float  # 0-100
    risk_level: RGRiskLevel
    risk_factors: List[str]
    recommendations: List[str]
    behavioral_indicators: Dict[str, float]
    assessed_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def to_dict(self) -> Dict[str, Any]:
        return {
            "player_id": self.player_id,
            "overall_score": self.overall_score,
            "risk_level": self.risk_level.value,
            "risk_factors": self.risk_factors,
            "recommendations": self.recommendations,
            "behavioral_indicators": self.behavioral_indicators,
            "assessed_at": self.assessed_at.isoformat(),
        }


@dataclass
class PlayerBehaviorData:
    """Player behavior data for risk assessment."""
    player_id: str
    tenant_id: str

    # Session patterns
    sessions_last_7d: int = 0
    sessions_last_30d: int = 0
    avg_session_duration_minutes: float = 0
    max_session_duration_minutes: float = 0
    late_night_sessions_pct: float = 0  # Sessions between 00:00-05:00

    # Spending patterns
    deposits_last_7d: float = 0
    deposits_last_30d: float = 0
    deposit_frequency_7d: int = 0
    deposit_velocity_increase_pct: float = 0  # Week-over-week increase
    largest_single_deposit: float = 0
    avg_deposit_amount: float = 0

    # Wagering patterns
    total_wagered_7d: float = 0
    total_wagered_30d: float = 0
    avg_bet_size: float = 0
    max_bet_size: float = 0
    bet_size_variance: float = 0

    # Win/loss patterns
    net_loss_7d: float = 0
    net_loss_30d: float = 0
    loss_chasing_events: int = 0  # Increased bets after losses
    win_chasing_events: int = 0  # Continued play after big wins

    # Limit interactions
    deposit_limit_hits: int = 0
    loss_limit_hits: int = 0
    session_limit_hits: int = 0
    limit_increase_requests: int = 0
    limit_decrease_requests: int = 0

    # Reality check responses
    reality_check_dismissals: int = 0
    reality_check_break_taken: int = 0

    # Self-exclusion history
    previous_cooling_off_periods: int = 0
    days_since_last_cooling_off: Optional[int] = None


class RGRiskScorer:
    """
    Machine learning-based responsible gaming risk scorer.

    Implements behavioral analysis to identify at-risk players.
    Compliant with GLI-19 responsible gaming requirements.
    """

    # Risk factor weights (would be trained in production ML model)
    WEIGHTS = {
        "session_frequency": 0.10,
        "session_duration": 0.12,
        "late_night_play": 0.08,
        "deposit_velocity": 0.15,
        "spending_increase": 0.12,
        "loss_chasing": 0.18,
        "limit_interactions": 0.10,
        "reality_check_behavior": 0.08,
        "self_exclusion_history": 0.07,
    }

    # Thresholds for risk indicators
    THRESHOLDS = {
        "high_session_frequency": 5,  # sessions per day
        "long_session_minutes": 180,  # 3 hours
        "late_night_pct": 0.30,  # 30% late night sessions
        "deposit_velocity_increase": 0.50,  # 50% week-over-week increase
        "high_loss_chasing": 3,  # events per week
        "limit_hits_threshold": 3,  # hits per month
    }

    def __init__(self):
        logger.info("RG Risk Scorer initialized")

    async def calculate_risk_score(
        self,
        behavior: PlayerBehaviorData,
    ) -> RGRiskScore:
        """
        Calculate comprehensive risk score for a player.

        Args:
            behavior: Player behavior data

        Returns:
            RGRiskScore with detailed assessment
        """
        indicators = {}
        risk_factors = []
        recommendations = []

        # 1. Session Frequency Score (0-100)
        session_freq_score = self._score_session_frequency(behavior)
        indicators["session_frequency"] = session_freq_score
        if session_freq_score > 70:
            risk_factors.append("High session frequency")
            recommendations.append("Consider session limits")

        # 2. Session Duration Score
        duration_score = self._score_session_duration(behavior)
        indicators["session_duration"] = duration_score
        if duration_score > 70:
            risk_factors.append("Extended gaming sessions")
            recommendations.append("Enable reality checks every 30 minutes")

        # 3. Late Night Play Score
        late_night_score = self._score_late_night_play(behavior)
        indicators["late_night_play"] = late_night_score
        if late_night_score > 60:
            risk_factors.append("Significant late-night gambling activity")
            recommendations.append("Consider time-based session restrictions")

        # 4. Deposit Velocity Score
        deposit_velocity_score = self._score_deposit_velocity(behavior)
        indicators["deposit_velocity"] = deposit_velocity_score
        if deposit_velocity_score > 70:
            risk_factors.append("Rapidly increasing deposit amounts")
            recommendations.append("Review and adjust deposit limits")

        # 5. Spending Increase Score
        spending_score = self._score_spending_increase(behavior)
        indicators["spending_increase"] = spending_score
        if spending_score > 70:
            risk_factors.append("Significant increase in spending")
            recommendations.append("Apply cooling-off period")

        # 6. Loss Chasing Score (CRITICAL INDICATOR)
        loss_chasing_score = self._score_loss_chasing(behavior)
        indicators["loss_chasing"] = loss_chasing_score
        if loss_chasing_score > 60:
            risk_factors.append("Loss chasing behavior detected")
            recommendations.append("Mandatory responsible gaming intervention")

        # 7. Limit Interactions Score
        limit_score = self._score_limit_interactions(behavior)
        indicators["limit_interactions"] = limit_score
        if limit_score > 50:
            risk_factors.append("Frequent limit boundary testing")
            recommendations.append("Review limit settings with player")

        # 8. Reality Check Behavior Score
        reality_check_score = self._score_reality_check_behavior(behavior)
        indicators["reality_check_behavior"] = reality_check_score
        if reality_check_score > 60:
            risk_factors.append("Ignoring responsible gaming prompts")
            recommendations.append("Enforce mandatory breaks")

        # 9. Self-Exclusion History Score
        exclusion_score = self._score_self_exclusion_history(behavior)
        indicators["self_exclusion_history"] = exclusion_score
        if exclusion_score > 50:
            risk_factors.append("Previous self-exclusion history")
            recommendations.append("Enhanced monitoring required")

        # Calculate weighted overall score
        overall_score = sum(
            indicators[key] * self.WEIGHTS[key]
            for key in self.WEIGHTS.keys()
        )

        # Determine risk level
        risk_level = self._determine_risk_level(overall_score, risk_factors)

        # Add level-specific recommendations
        if risk_level == RGRiskLevel.CRITICAL:
            recommendations.insert(0, "IMMEDIATE INTERVENTION REQUIRED")
            recommendations.append("Consider mandatory cooling-off period")
        elif risk_level == RGRiskLevel.HIGH:
            recommendations.insert(0, "Schedule responsible gaming outreach")

        return RGRiskScore(
            player_id=behavior.player_id,
            overall_score=round(overall_score, 2),
            risk_level=risk_level,
            risk_factors=risk_factors,
            recommendations=recommendations,
            behavioral_indicators=indicators,
        )

    def _score_session_frequency(self, behavior: PlayerBehaviorData) -> float:
        """Score based on session frequency."""
        daily_avg = behavior.sessions_last_7d / 7
        threshold = self.THRESHOLDS["high_session_frequency"]

        if daily_avg <= 1:
            return 10
        elif daily_avg <= 2:
            return 30
        elif daily_avg <= 3:
            return 50
        elif daily_avg <= threshold:
            return 70
        else:
            return min(100, 70 + (daily_avg - threshold) * 10)

    def _score_session_duration(self, behavior: PlayerBehaviorData) -> float:
        """Score based on session duration."""
        avg = behavior.avg_session_duration_minutes
        max_dur = behavior.max_session_duration_minutes
        threshold = self.THRESHOLDS["long_session_minutes"]

        avg_score = min(100, (avg / threshold) * 100) if avg > 0 else 0
        max_score = min(100, (max_dur / threshold) * 100) if max_dur > 0 else 0

        return (avg_score * 0.6) + (max_score * 0.4)

    def _score_late_night_play(self, behavior: PlayerBehaviorData) -> float:
        """Score based on late night gambling activity."""
        threshold = self.THRESHOLDS["late_night_pct"]
        pct = behavior.late_night_sessions_pct

        if pct <= 0.10:
            return 10
        elif pct <= 0.20:
            return 30
        elif pct <= threshold:
            return 50
        elif pct <= 0.50:
            return 75
        else:
            return 100

    def _score_deposit_velocity(self, behavior: PlayerBehaviorData) -> float:
        """Score based on deposit frequency and velocity increase."""
        velocity_increase = behavior.deposit_velocity_increase_pct
        frequency = behavior.deposit_frequency_7d
        threshold = self.THRESHOLDS["deposit_velocity_increase"]

        velocity_score = min(100, (velocity_increase / threshold) * 100) if velocity_increase > 0 else 0
        frequency_score = min(100, frequency * 15)  # Each deposit adds 15 points

        return (velocity_score * 0.6) + (frequency_score * 0.4)

    def _score_spending_increase(self, behavior: PlayerBehaviorData) -> float:
        """Score based on spending increase patterns."""
        if behavior.deposits_last_30d == 0:
            return 0

        weekly_avg_30d = behavior.deposits_last_30d / 4
        weekly_7d = behavior.deposits_last_7d

        if weekly_avg_30d == 0:
            return 0 if weekly_7d == 0 else 50

        increase_ratio = weekly_7d / weekly_avg_30d

        if increase_ratio <= 1.0:
            return 10
        elif increase_ratio <= 1.25:
            return 30
        elif increase_ratio <= 1.5:
            return 50
        elif increase_ratio <= 2.0:
            return 75
        else:
            return 100

    def _score_loss_chasing(self, behavior: PlayerBehaviorData) -> float:
        """
        Score based on loss chasing behavior.

        This is a critical indicator of problem gambling.
        """
        events = behavior.loss_chasing_events
        threshold = self.THRESHOLDS["high_loss_chasing"]

        if events == 0:
            return 0
        elif events == 1:
            return 25
        elif events == 2:
            return 50
        elif events <= threshold:
            return 75
        else:
            return 100

    def _score_limit_interactions(self, behavior: PlayerBehaviorData) -> float:
        """Score based on limit hits and change requests."""
        total_hits = (
            behavior.deposit_limit_hits +
            behavior.loss_limit_hits +
            behavior.session_limit_hits
        )
        increase_requests = behavior.limit_increase_requests
        threshold = self.THRESHOLDS["limit_hits_threshold"]

        hits_score = min(100, (total_hits / threshold) * 100) if total_hits > 0 else 0
        request_score = min(100, increase_requests * 25)

        # Limit decrease requests are positive - reduce score
        decrease_bonus = behavior.limit_decrease_requests * 10

        return max(0, ((hits_score * 0.6) + (request_score * 0.4)) - decrease_bonus)

    def _score_reality_check_behavior(self, behavior: PlayerBehaviorData) -> float:
        """Score based on reality check responses."""
        dismissals = behavior.reality_check_dismissals
        breaks = behavior.reality_check_break_taken
        total = dismissals + breaks

        if total == 0:
            return 0

        dismissal_rate = dismissals / total

        if dismissal_rate <= 0.3:
            return 20
        elif dismissal_rate <= 0.5:
            return 40
        elif dismissal_rate <= 0.7:
            return 60
        elif dismissal_rate <= 0.9:
            return 80
        else:
            return 100

    def _score_self_exclusion_history(self, behavior: PlayerBehaviorData) -> float:
        """Score based on self-exclusion history."""
        previous = behavior.previous_cooling_off_periods
        days_since = behavior.days_since_last_cooling_off

        if previous == 0:
            return 0

        base_score = min(100, previous * 30)

        # Recent exclusion is higher risk
        if days_since is not None:
            if days_since < 30:
                base_score = min(100, base_score + 30)
            elif days_since < 90:
                base_score = min(100, base_score + 20)
            elif days_since < 180:
                base_score = min(100, base_score + 10)

        return base_score

    def _determine_risk_level(
        self,
        overall_score: float,
        risk_factors: List[str],
    ) -> RGRiskLevel:
        """Determine risk level based on score and factors."""
        # Critical if loss chasing detected with high score
        if "Loss chasing behavior detected" in risk_factors and overall_score > 60:
            return RGRiskLevel.CRITICAL

        # Score-based classification
        if overall_score >= 75:
            return RGRiskLevel.CRITICAL
        elif overall_score >= 55:
            return RGRiskLevel.HIGH
        elif overall_score >= 35:
            return RGRiskLevel.MEDIUM
        else:
            return RGRiskLevel.LOW

    async def get_intervention_recommendations(
        self,
        risk_score: RGRiskScore,
    ) -> List[Dict[str, Any]]:
        """Get specific intervention recommendations based on risk score."""
        interventions = []

        if risk_score.risk_level == RGRiskLevel.CRITICAL:
            interventions.append({
                "type": "mandatory_cooling_off",
                "priority": "immediate",
                "duration_hours": 24,
                "message": "Your gaming patterns indicate you may benefit from a break.",
            })

        if risk_score.risk_level in [RGRiskLevel.CRITICAL, RGRiskLevel.HIGH]:
            interventions.append({
                "type": "reality_check_frequency",
                "priority": "high",
                "interval_minutes": 15,
                "message": "Enhanced reality checks enabled for your protection.",
            })

        if risk_score.behavioral_indicators.get("loss_chasing", 0) > 50:
            interventions.append({
                "type": "loss_limit_suggestion",
                "priority": "high",
                "suggested_limit_pct": 50,
                "message": "Consider setting a daily loss limit.",
            })

        if risk_score.behavioral_indicators.get("late_night_play", 0) > 60:
            interventions.append({
                "type": "session_time_restriction",
                "priority": "medium",
                "blocked_hours": "00:00-06:00",
                "message": "Late-night gaming restrictions available.",
            })

        return interventions
