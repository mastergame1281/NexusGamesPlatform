"""
Player Segmentation Module.

Implements ML-based player segmentation for:
- Behavioral clustering
- Value-based tiering
- Churn prediction
- Lifecycle stage identification
"""

import logging
from enum import Enum
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
import statistics

logger = logging.getLogger(__name__)


class PlayerSegment(str, Enum):
    """Player segment classifications."""
    # Value-based segments
    VIP = "vip"
    HIGH_VALUE = "high_value"
    MEDIUM_VALUE = "medium_value"
    LOW_VALUE = "low_value"
    RECREATIONAL = "recreational"

    # Lifecycle segments
    NEW_PLAYER = "new_player"
    ACTIVE = "active"
    AT_RISK = "at_risk"
    DORMANT = "dormant"
    CHURNED = "churned"
    REACTIVATED = "reactivated"

    # Behavioral segments
    SLOTS_ENTHUSIAST = "slots_enthusiast"
    TABLE_GAMES_PLAYER = "table_games_player"
    SPORTS_BETTOR = "sports_bettor"
    MIXED_PLAYER = "mixed_player"
    BONUS_SEEKER = "bonus_seeker"


class ChurnRisk(str, Enum):
    """Churn risk levels."""
    VERY_LOW = "very_low"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


@dataclass
class PlayerMetrics:
    """Player metrics for segmentation."""
    player_id: str
    tenant_id: str

    # Registration info
    registration_date: datetime
    days_since_registration: int = 0

    # Monetary metrics
    lifetime_deposits: float = 0
    lifetime_wagered: float = 0
    lifetime_ggr: float = 0  # Gross Gaming Revenue
    deposits_last_30d: float = 0
    ggr_last_30d: float = 0

    # Activity metrics
    total_sessions: int = 0
    sessions_last_7d: int = 0
    sessions_last_30d: int = 0
    days_since_last_session: int = 0
    avg_session_duration_minutes: float = 0

    # Game preferences
    slots_wagered_pct: float = 0
    table_games_wagered_pct: float = 0
    live_casino_wagered_pct: float = 0
    sports_wagered_pct: float = 0

    # Bonus behavior
    bonuses_claimed: int = 0
    bonus_conversion_rate: float = 0
    wagering_completion_rate: float = 0

    # Engagement
    logins_last_30d: int = 0
    deposit_frequency_30d: int = 0


@dataclass
class SegmentationResult:
    """Result of player segmentation analysis."""
    player_id: str
    tenant_id: str

    # Primary segments
    value_segment: PlayerSegment
    lifecycle_segment: PlayerSegment
    behavioral_segment: PlayerSegment

    # Scores
    ltv_score: float  # Lifetime value score (0-100)
    engagement_score: float  # Engagement score (0-100)
    churn_risk: ChurnRisk
    churn_probability: float  # 0-1

    # Recommendations
    recommended_actions: List[str]
    personalization_tags: List[str]

    # Metadata
    analyzed_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def to_dict(self) -> Dict[str, Any]:
        return {
            "player_id": self.player_id,
            "tenant_id": self.tenant_id,
            "value_segment": self.value_segment.value,
            "lifecycle_segment": self.lifecycle_segment.value,
            "behavioral_segment": self.behavioral_segment.value,
            "ltv_score": self.ltv_score,
            "engagement_score": self.engagement_score,
            "churn_risk": self.churn_risk.value,
            "churn_probability": self.churn_probability,
            "recommended_actions": self.recommended_actions,
            "personalization_tags": self.personalization_tags,
            "analyzed_at": self.analyzed_at.isoformat(),
        }


class PlayerSegmentation:
    """
    ML-based player segmentation system.

    Provides:
    - Value-based segmentation (LTV tiers)
    - Lifecycle stage identification
    - Behavioral clustering
    - Churn prediction
    - Personalization recommendations
    """

    # Value segment thresholds (monthly GGR)
    VALUE_THRESHOLDS = {
        "vip": 10000,
        "high_value": 2000,
        "medium_value": 500,
        "low_value": 100,
    }

    # Churn prediction weights
    CHURN_WEIGHTS = {
        "days_inactive": 0.30,
        "session_decline": 0.25,
        "deposit_decline": 0.20,
        "engagement_drop": 0.15,
        "lifecycle_stage": 0.10,
    }

    def __init__(self):
        logger.info("Player Segmentation initialized")

    async def segment_player(
        self,
        metrics: PlayerMetrics,
    ) -> SegmentationResult:
        """
        Perform comprehensive player segmentation.

        Args:
            metrics: Player metrics data

        Returns:
            SegmentationResult with all segment classifications
        """
        # Calculate segments
        value_segment = self._calculate_value_segment(metrics)
        lifecycle_segment = self._calculate_lifecycle_segment(metrics)
        behavioral_segment = self._calculate_behavioral_segment(metrics)

        # Calculate scores
        ltv_score = self._calculate_ltv_score(metrics)
        engagement_score = self._calculate_engagement_score(metrics)

        # Predict churn
        churn_probability = self._predict_churn_probability(metrics)
        churn_risk = self._get_churn_risk_level(churn_probability)

        # Generate recommendations
        recommended_actions = self._generate_recommendations(
            metrics, value_segment, lifecycle_segment, churn_risk
        )
        personalization_tags = self._generate_personalization_tags(
            metrics, behavioral_segment
        )

        return SegmentationResult(
            player_id=metrics.player_id,
            tenant_id=metrics.tenant_id,
            value_segment=value_segment,
            lifecycle_segment=lifecycle_segment,
            behavioral_segment=behavioral_segment,
            ltv_score=ltv_score,
            engagement_score=engagement_score,
            churn_risk=churn_risk,
            churn_probability=churn_probability,
            recommended_actions=recommended_actions,
            personalization_tags=personalization_tags,
        )

    def _calculate_value_segment(self, metrics: PlayerMetrics) -> PlayerSegment:
        """Calculate value-based segment."""
        monthly_ggr = metrics.ggr_last_30d

        if monthly_ggr >= self.VALUE_THRESHOLDS["vip"]:
            return PlayerSegment.VIP
        elif monthly_ggr >= self.VALUE_THRESHOLDS["high_value"]:
            return PlayerSegment.HIGH_VALUE
        elif monthly_ggr >= self.VALUE_THRESHOLDS["medium_value"]:
            return PlayerSegment.MEDIUM_VALUE
        elif monthly_ggr >= self.VALUE_THRESHOLDS["low_value"]:
            return PlayerSegment.LOW_VALUE
        else:
            return PlayerSegment.RECREATIONAL

    def _calculate_lifecycle_segment(self, metrics: PlayerMetrics) -> PlayerSegment:
        """Calculate lifecycle stage segment."""
        days_registered = metrics.days_since_registration
        days_inactive = metrics.days_since_last_session
        sessions_30d = metrics.sessions_last_30d

        # New player (< 30 days)
        if days_registered < 30:
            return PlayerSegment.NEW_PLAYER

        # Churned (> 90 days inactive)
        if days_inactive > 90:
            return PlayerSegment.CHURNED

        # Dormant (30-90 days inactive)
        if days_inactive > 30:
            return PlayerSegment.DORMANT

        # At risk (declining activity)
        if days_inactive > 14 or sessions_30d < 2:
            return PlayerSegment.AT_RISK

        # Check for reactivation (was dormant, now active)
        # This would need historical state in production
        if days_inactive < 7 and sessions_30d >= 3:
            return PlayerSegment.ACTIVE

        return PlayerSegment.ACTIVE

    def _calculate_behavioral_segment(self, metrics: PlayerMetrics) -> PlayerSegment:
        """Calculate behavioral segment based on game preferences."""
        # Check for bonus seeker
        if metrics.bonuses_claimed > 5 and metrics.wagering_completion_rate < 0.5:
            return PlayerSegment.BONUS_SEEKER

        # Determine primary game preference
        preferences = {
            "slots": metrics.slots_wagered_pct,
            "table": metrics.table_games_wagered_pct + metrics.live_casino_wagered_pct,
            "sports": metrics.sports_wagered_pct,
        }

        max_pref = max(preferences, key=preferences.get)
        max_pct = preferences[max_pref]

        # Need > 60% in one category to be classified
        if max_pct >= 60:
            if max_pref == "slots":
                return PlayerSegment.SLOTS_ENTHUSIAST
            elif max_pref == "table":
                return PlayerSegment.TABLE_GAMES_PLAYER
            elif max_pref == "sports":
                return PlayerSegment.SPORTS_BETTOR

        return PlayerSegment.MIXED_PLAYER

    def _calculate_ltv_score(self, metrics: PlayerMetrics) -> float:
        """
        Calculate lifetime value score (0-100).

        Factors:
        - Lifetime GGR
        - Deposit frequency
        - Session frequency
        - Account age
        """
        score = 0

        # GGR contribution (0-40 points)
        ggr_score = min(40, (metrics.lifetime_ggr / 5000) * 40)
        score += ggr_score

        # Deposit frequency (0-20 points)
        deposit_freq_score = min(20, metrics.deposit_frequency_30d * 2.5)
        score += deposit_freq_score

        # Session frequency (0-20 points)
        session_freq_score = min(20, metrics.sessions_last_30d * 1.5)
        score += session_freq_score

        # Account longevity (0-20 points)
        if metrics.days_since_registration >= 365:
            longevity_score = 20
        elif metrics.days_since_registration >= 180:
            longevity_score = 15
        elif metrics.days_since_registration >= 90:
            longevity_score = 10
        elif metrics.days_since_registration >= 30:
            longevity_score = 5
        else:
            longevity_score = 2

        score += longevity_score

        return round(min(100, score), 2)

    def _calculate_engagement_score(self, metrics: PlayerMetrics) -> float:
        """
        Calculate engagement score (0-100).

        Factors:
        - Login frequency
        - Session duration
        - Days since last activity
        - Multi-product usage
        """
        score = 0

        # Login frequency (0-30 points)
        login_score = min(30, metrics.logins_last_30d)
        score += login_score

        # Session duration (0-25 points)
        if metrics.avg_session_duration_minutes >= 60:
            duration_score = 25
        elif metrics.avg_session_duration_minutes >= 30:
            duration_score = 20
        elif metrics.avg_session_duration_minutes >= 15:
            duration_score = 15
        else:
            duration_score = 10
        score += duration_score

        # Recency (0-25 points)
        if metrics.days_since_last_session == 0:
            recency_score = 25
        elif metrics.days_since_last_session <= 3:
            recency_score = 20
        elif metrics.days_since_last_session <= 7:
            recency_score = 15
        elif metrics.days_since_last_session <= 14:
            recency_score = 10
        else:
            recency_score = max(0, 10 - metrics.days_since_last_session // 7)
        score += recency_score

        # Multi-product usage (0-20 points)
        products_used = sum([
            1 if metrics.slots_wagered_pct > 10 else 0,
            1 if metrics.table_games_wagered_pct > 10 else 0,
            1 if metrics.live_casino_wagered_pct > 10 else 0,
            1 if metrics.sports_wagered_pct > 10 else 0,
        ])
        multi_product_score = products_used * 5
        score += multi_product_score

        return round(min(100, score), 2)

    def _predict_churn_probability(self, metrics: PlayerMetrics) -> float:
        """
        Predict churn probability using weighted factors.

        Returns probability between 0 and 1.
        """
        factors = {}

        # Days inactive factor (0-1)
        if metrics.days_since_last_session == 0:
            factors["days_inactive"] = 0
        elif metrics.days_since_last_session <= 7:
            factors["days_inactive"] = 0.1
        elif metrics.days_since_last_session <= 14:
            factors["days_inactive"] = 0.3
        elif metrics.days_since_last_session <= 30:
            factors["days_inactive"] = 0.5
        elif metrics.days_since_last_session <= 60:
            factors["days_inactive"] = 0.7
        else:
            factors["days_inactive"] = 0.9

        # Session decline (comparing 7d to expected weekly avg)
        expected_weekly = metrics.sessions_last_30d / 4.3 if metrics.sessions_last_30d > 0 else 1
        if expected_weekly > 0:
            session_ratio = metrics.sessions_last_7d / expected_weekly
            factors["session_decline"] = max(0, min(1, 1 - session_ratio))
        else:
            factors["session_decline"] = 0.5

        # Deposit decline
        if metrics.lifetime_deposits > 0:
            monthly_ratio = metrics.deposits_last_30d / (metrics.lifetime_deposits / max(1, metrics.days_since_registration / 30))
            factors["deposit_decline"] = max(0, min(1, 1 - monthly_ratio))
        else:
            factors["deposit_decline"] = 0.3

        # Engagement drop (based on login frequency)
        expected_logins = 15  # Expected logins per month for active player
        factors["engagement_drop"] = max(0, min(1, 1 - (metrics.logins_last_30d / expected_logins)))

        # Lifecycle stage factor
        lifecycle = self._calculate_lifecycle_segment(metrics)
        lifecycle_factors = {
            PlayerSegment.NEW_PLAYER: 0.4,  # Higher churn risk for new players
            PlayerSegment.ACTIVE: 0.1,
            PlayerSegment.AT_RISK: 0.6,
            PlayerSegment.DORMANT: 0.8,
            PlayerSegment.CHURNED: 1.0,
            PlayerSegment.REACTIVATED: 0.3,
        }
        factors["lifecycle_stage"] = lifecycle_factors.get(lifecycle, 0.5)

        # Calculate weighted probability
        probability = sum(
            factors[key] * self.CHURN_WEIGHTS[key]
            for key in self.CHURN_WEIGHTS.keys()
        )

        return round(probability, 3)

    def _get_churn_risk_level(self, probability: float) -> ChurnRisk:
        """Convert probability to risk level."""
        if probability >= 0.8:
            return ChurnRisk.CRITICAL
        elif probability >= 0.6:
            return ChurnRisk.HIGH
        elif probability >= 0.4:
            return ChurnRisk.MEDIUM
        elif probability >= 0.2:
            return ChurnRisk.LOW
        else:
            return ChurnRisk.VERY_LOW

    def _generate_recommendations(
        self,
        metrics: PlayerMetrics,
        value_segment: PlayerSegment,
        lifecycle_segment: PlayerSegment,
        churn_risk: ChurnRisk,
    ) -> List[str]:
        """Generate actionable recommendations."""
        recommendations = []

        # Churn-based recommendations
        if churn_risk in [ChurnRisk.CRITICAL, ChurnRisk.HIGH]:
            recommendations.append("URGENT: Initiate retention outreach")
            recommendations.append("Offer personalized re-engagement bonus")

        if churn_risk == ChurnRisk.MEDIUM:
            recommendations.append("Schedule proactive check-in")

        # Value-based recommendations
        if value_segment == PlayerSegment.VIP:
            recommendations.append("Assign dedicated VIP manager")
            recommendations.append("Invite to exclusive events")
        elif value_segment == PlayerSegment.HIGH_VALUE:
            recommendations.append("Consider VIP program upgrade")
            recommendations.append("Offer loyalty rewards")

        # Lifecycle-based recommendations
        if lifecycle_segment == PlayerSegment.NEW_PLAYER:
            recommendations.append("Send onboarding journey emails")
            recommendations.append("Offer first deposit bonus if not claimed")
        elif lifecycle_segment == PlayerSegment.AT_RISK:
            recommendations.append("Send win-back campaign")
            recommendations.append("Highlight new games or features")
        elif lifecycle_segment == PlayerSegment.DORMANT:
            recommendations.append("Send reactivation offer")
            recommendations.append("Survey for feedback on experience")

        # Activity-based recommendations
        if metrics.sessions_last_7d == 0 and metrics.sessions_last_30d > 5:
            recommendations.append("Send 'We miss you' notification")

        return recommendations

    def _generate_personalization_tags(
        self,
        metrics: PlayerMetrics,
        behavioral_segment: PlayerSegment,
    ) -> List[str]:
        """Generate tags for personalization engines."""
        tags = []

        # Behavioral tags
        tags.append(f"segment:{behavioral_segment.value}")

        if metrics.slots_wagered_pct > 50:
            tags.append("prefers:slots")
        if metrics.table_games_wagered_pct > 30:
            tags.append("prefers:table_games")
        if metrics.live_casino_wagered_pct > 30:
            tags.append("prefers:live_casino")
        if metrics.sports_wagered_pct > 30:
            tags.append("prefers:sports")

        # Timing tags
        if metrics.avg_session_duration_minutes > 60:
            tags.append("session:long")
        elif metrics.avg_session_duration_minutes < 15:
            tags.append("session:short")

        # Frequency tags
        if metrics.sessions_last_7d >= 7:
            tags.append("frequency:daily")
        elif metrics.sessions_last_7d >= 3:
            tags.append("frequency:regular")
        else:
            tags.append("frequency:occasional")

        # Value tags
        if metrics.lifetime_deposits >= 10000:
            tags.append("value:whale")
        elif metrics.lifetime_deposits >= 1000:
            tags.append("value:high")

        # Bonus behavior
        if metrics.bonus_conversion_rate > 0.8:
            tags.append("bonus:converter")
        if metrics.wagering_completion_rate > 0.9:
            tags.append("bonus:completer")

        return tags

    async def batch_segment_players(
        self,
        players: List[PlayerMetrics],
    ) -> List[SegmentationResult]:
        """Segment multiple players in batch."""
        results = []
        for metrics in players:
            result = await self.segment_player(metrics)
            results.append(result)
        return results

    async def get_segment_distribution(
        self,
        results: List[SegmentationResult],
    ) -> Dict[str, Dict[str, int]]:
        """Get distribution of players across segments."""
        distribution = {
            "value": {},
            "lifecycle": {},
            "behavioral": {},
            "churn_risk": {},
        }

        for result in results:
            # Value segment
            val = result.value_segment.value
            distribution["value"][val] = distribution["value"].get(val, 0) + 1

            # Lifecycle segment
            life = result.lifecycle_segment.value
            distribution["lifecycle"][life] = distribution["lifecycle"].get(life, 0) + 1

            # Behavioral segment
            beh = result.behavioral_segment.value
            distribution["behavioral"][beh] = distribution["behavioral"].get(beh, 0) + 1

            # Churn risk
            churn = result.churn_risk.value
            distribution["churn_risk"][churn] = distribution["churn_risk"].get(churn, 0) + 1

        return distribution
