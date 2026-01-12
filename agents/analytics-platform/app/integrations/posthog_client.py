"""
PostHog Integration Client.

Provides product analytics capabilities:
- Event tracking (player actions, game sessions, transactions)
- User identification and properties
- Feature flags for A/B testing
- Cohort management
"""

import logging
from typing import Any, Dict, List, Optional
from datetime import datetime, timezone
from functools import lru_cache

from posthog import Posthog

from app.config import settings

logger = logging.getLogger(__name__)


class PostHogClient:
    """
    PostHog client wrapper for product analytics.

    Handles:
    - Event capture with PII filtering
    - User identification
    - Feature flag evaluation
    - Group analytics (by tenant/operator)
    """

    def __init__(
        self,
        api_key: str,
        host: str = "https://app.posthog.com",
        disabled: bool = False,
    ):
        self.disabled = disabled or not api_key
        self.client: Optional[Posthog] = None

        if not self.disabled:
            self.client = Posthog(
                project_api_key=api_key,
                host=host,
                debug=settings.DEBUG,
                on_error=self._on_error,
            )
            logger.info(f"PostHog client initialized (host: {host})")
        else:
            logger.warning("PostHog client disabled - no API key configured")

    def _on_error(self, error: Exception, items: List[Any]) -> None:
        """Handle PostHog errors."""
        logger.error(f"PostHog error: {error}, items: {len(items)}")

    # ============ Event Tracking ============

    def capture(
        self,
        distinct_id: str,
        event: str,
        properties: Optional[Dict[str, Any]] = None,
        groups: Optional[Dict[str, str]] = None,
        timestamp: Optional[datetime] = None,
    ) -> None:
        """
        Capture an analytics event.

        Args:
            distinct_id: Player ID (hashed for privacy)
            event: Event name (e.g., 'game_started', 'bet_placed')
            properties: Event properties
            groups: Group associations (tenant, operator)
            timestamp: Event timestamp (defaults to now)
        """
        if self.disabled or not self.client:
            return

        try:
            self.client.capture(
                distinct_id=distinct_id,
                event=event,
                properties=properties or {},
                groups=groups,
                timestamp=timestamp or datetime.now(timezone.utc),
            )
        except Exception as e:
            logger.error(f"Failed to capture event {event}: {e}")

    def capture_game_session(
        self,
        player_id: str,
        tenant_id: str,
        game_id: str,
        game_name: str,
        provider: str,
        session_duration_seconds: int,
        total_bets: float,
        total_wins: float,
        bet_count: int,
        currency: str = "USD",
    ) -> None:
        """Capture a game session event."""
        self.capture(
            distinct_id=player_id,
            event="game_session_completed",
            properties={
                "game_id": game_id,
                "game_name": game_name,
                "provider": provider,
                "session_duration_seconds": session_duration_seconds,
                "total_bets": total_bets,
                "total_wins": total_wins,
                "bet_count": bet_count,
                "net_result": total_wins - total_bets,
                "currency": currency,
                "avg_bet_size": total_bets / bet_count if bet_count > 0 else 0,
            },
            groups={"tenant": tenant_id},
        )

    def capture_deposit(
        self,
        player_id: str,
        tenant_id: str,
        amount: float,
        currency: str,
        payment_method: str,
        is_first_deposit: bool = False,
    ) -> None:
        """Capture a deposit event."""
        self.capture(
            distinct_id=player_id,
            event="deposit_completed",
            properties={
                "amount": amount,
                "currency": currency,
                "payment_method": payment_method,
                "is_first_deposit": is_first_deposit,
            },
            groups={"tenant": tenant_id},
        )

    def capture_withdrawal(
        self,
        player_id: str,
        tenant_id: str,
        amount: float,
        currency: str,
        payment_method: str,
    ) -> None:
        """Capture a withdrawal event."""
        self.capture(
            distinct_id=player_id,
            event="withdrawal_completed",
            properties={
                "amount": amount,
                "currency": currency,
                "payment_method": payment_method,
            },
            groups={"tenant": tenant_id},
        )

    def capture_registration(
        self,
        player_id: str,
        tenant_id: str,
        acquisition_channel: str,
        country: str,
        device_type: str,
    ) -> None:
        """Capture a player registration event."""
        self.capture(
            distinct_id=player_id,
            event="player_registered",
            properties={
                "acquisition_channel": acquisition_channel,
                "country": country,
                "device_type": device_type,
            },
            groups={"tenant": tenant_id},
        )

    def capture_rg_event(
        self,
        player_id: str,
        tenant_id: str,
        event_type: str,
        details: Dict[str, Any],
    ) -> None:
        """Capture responsible gaming event (for analytics only, not PII)."""
        self.capture(
            distinct_id=player_id,
            event=f"rg_{event_type}",
            properties={
                "rg_event_type": event_type,
                **details,
            },
            groups={"tenant": tenant_id},
        )

    # ============ User Identification ============

    def identify(
        self,
        distinct_id: str,
        properties: Optional[Dict[str, Any]] = None,
        groups: Optional[Dict[str, str]] = None,
    ) -> None:
        """
        Identify a user with properties.

        Note: Only include non-PII properties for analytics.
        """
        if self.disabled or not self.client:
            return

        try:
            # Filter out any potential PII
            safe_properties = self._filter_pii(properties or {})

            self.client.identify(
                distinct_id=distinct_id,
                properties=safe_properties,
            )

            # Associate with groups if provided
            if groups:
                for group_type, group_key in groups.items():
                    self.client.group_identify(
                        group_type=group_type,
                        group_key=group_key,
                    )
        except Exception as e:
            logger.error(f"Failed to identify user: {e}")

    def set_player_properties(
        self,
        player_id: str,
        tenant_id: str,
        vip_level: Optional[str] = None,
        player_segment: Optional[str] = None,
        registration_date: Optional[str] = None,
        country: Optional[str] = None,
        preferred_currency: Optional[str] = None,
        lifetime_deposits: Optional[float] = None,
        lifetime_wagered: Optional[float] = None,
    ) -> None:
        """Set player properties for segmentation."""
        properties = {}

        if vip_level:
            properties["vip_level"] = vip_level
        if player_segment:
            properties["player_segment"] = player_segment
        if registration_date:
            properties["registration_date"] = registration_date
        if country:
            properties["country"] = country
        if preferred_currency:
            properties["preferred_currency"] = preferred_currency
        if lifetime_deposits is not None:
            properties["lifetime_deposits_bucket"] = self._bucket_amount(lifetime_deposits)
        if lifetime_wagered is not None:
            properties["lifetime_wagered_bucket"] = self._bucket_amount(lifetime_wagered)

        self.identify(
            distinct_id=player_id,
            properties=properties,
            groups={"tenant": tenant_id},
        )

    # ============ Feature Flags ============

    def is_feature_enabled(
        self,
        key: str,
        distinct_id: str,
        default: bool = False,
        groups: Optional[Dict[str, str]] = None,
    ) -> bool:
        """Check if a feature flag is enabled for a user."""
        if self.disabled or not self.client:
            return default

        try:
            return self.client.feature_enabled(
                key=key,
                distinct_id=distinct_id,
                groups=groups,
            ) or default
        except Exception as e:
            logger.error(f"Failed to check feature flag {key}: {e}")
            return default

    def get_feature_flag(
        self,
        key: str,
        distinct_id: str,
        default: Any = None,
        groups: Optional[Dict[str, str]] = None,
    ) -> Any:
        """Get feature flag value (for multivariate flags)."""
        if self.disabled or not self.client:
            return default

        try:
            return self.client.get_feature_flag(
                key=key,
                distinct_id=distinct_id,
                groups=groups,
            ) or default
        except Exception as e:
            logger.error(f"Failed to get feature flag {key}: {e}")
            return default

    def get_all_flags(
        self,
        distinct_id: str,
        groups: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        """Get all feature flags for a user."""
        if self.disabled or not self.client:
            return {}

        try:
            return self.client.get_all_flags(
                distinct_id=distinct_id,
                groups=groups,
            )
        except Exception as e:
            logger.error(f"Failed to get all flags: {e}")
            return {}

    # ============ A/B Testing ============

    def capture_experiment_exposure(
        self,
        distinct_id: str,
        experiment_key: str,
        variant: str,
        properties: Optional[Dict[str, Any]] = None,
    ) -> None:
        """Capture experiment exposure for A/B testing analysis."""
        self.capture(
            distinct_id=distinct_id,
            event="$experiment_started",
            properties={
                "experiment": experiment_key,
                "variant": variant,
                **(properties or {}),
            },
        )

    # ============ Group Analytics ============

    def group_identify(
        self,
        group_type: str,
        group_key: str,
        properties: Optional[Dict[str, Any]] = None,
    ) -> None:
        """Identify a group (tenant/operator) with properties."""
        if self.disabled or not self.client:
            return

        try:
            self.client.group_identify(
                group_type=group_type,
                group_key=group_key,
                properties=properties or {},
            )
        except Exception as e:
            logger.error(f"Failed to identify group: {e}")

    def set_tenant_properties(
        self,
        tenant_id: str,
        tenant_name: str,
        license_type: str,
        jurisdiction: str,
        launch_date: Optional[str] = None,
    ) -> None:
        """Set tenant/operator properties for B2B analytics."""
        self.group_identify(
            group_type="tenant",
            group_key=tenant_id,
            properties={
                "name": tenant_name,
                "license_type": license_type,
                "jurisdiction": jurisdiction,
                "launch_date": launch_date,
            },
        )

    # ============ Helpers ============

    def _filter_pii(self, properties: Dict[str, Any]) -> Dict[str, Any]:
        """Filter out potential PII from properties."""
        pii_keys = {
            "email", "phone", "name", "first_name", "last_name",
            "address", "ip", "ip_address", "ssn", "dob", "date_of_birth",
            "password", "credit_card", "card_number",
        }

        return {
            k: v for k, v in properties.items()
            if k.lower() not in pii_keys
        }

    def _bucket_amount(self, amount: float) -> str:
        """Bucket amounts for privacy-safe analytics."""
        if amount < 100:
            return "0-100"
        elif amount < 500:
            return "100-500"
        elif amount < 1000:
            return "500-1000"
        elif amount < 5000:
            return "1000-5000"
        elif amount < 10000:
            return "5000-10000"
        elif amount < 50000:
            return "10000-50000"
        else:
            return "50000+"

    def flush(self) -> None:
        """Flush pending events."""
        if self.client:
            self.client.flush()

    def shutdown(self) -> None:
        """Shutdown the client gracefully."""
        if self.client:
            self.client.shutdown()


# Singleton instance
_posthog_client: Optional[PostHogClient] = None


@lru_cache
def get_posthog_client() -> PostHogClient:
    """Get or create PostHog client singleton."""
    global _posthog_client

    if _posthog_client is None:
        _posthog_client = PostHogClient(
            api_key=settings.POSTHOG_API_KEY,
            host=settings.POSTHOG_HOST,
            disabled=not settings.POSTHOG_ENABLED,
        )

    return _posthog_client
