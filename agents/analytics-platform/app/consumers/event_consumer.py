"""
Kafka event consumer for populating analytics metrics tables.

Consumes events from:
- nexusgames.events.game        -> game_metrics
- nexusgames.events.transaction -> revenue_metrics
- nexusgames.events.player      -> player_metrics
- nexusgames.events.session     -> player_metrics (sessions)

Each event is routed to the appropriate handler which performs
upsert operations on the aggregated metrics tables.
"""

import asyncio
import json
import logging
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, Optional

from aiokafka import AIOKafkaConsumer
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.session import AsyncSessionLocal

logger = logging.getLogger(__name__)

# Kafka topic constants matching data-hub-go config
TOPIC_GAME = "nexusgames.events.game"
TOPIC_TRANSACTION = "nexusgames.events.transaction"
TOPIC_PLAYER = "nexusgames.events.player"
TOPIC_SESSION = "nexusgames.events.session"
TOPIC_RG = "nexusgames.events.rg"
TOPIC_AML = "nexusgames.events.aml"
TOPIC_KYC = "nexusgames.events.kyc"

ALL_TOPICS = [
    TOPIC_GAME,
    TOPIC_TRANSACTION,
    TOPIC_PLAYER,
    TOPIC_SESSION,
]


class AnalyticsEventConsumer:
    """
    Async Kafka consumer that ingests platform events and updates
    pre-aggregated analytics metrics tables.

    Uses aiokafka for async consumption compatible with FastAPI's
    event loop.
    """

    def __init__(self):
        self._consumer: Optional[AIOKafkaConsumer] = None
        self._running = False
        self._task: Optional[asyncio.Task] = None
        self._stats = {
            "messages_processed": 0,
            "messages_failed": 0,
            "last_message_at": None,
        }

    async def start(self) -> None:
        """Start the Kafka consumer in a background task."""
        if self._running:
            logger.warning("Consumer is already running")
            return

        try:
            self._consumer = AIOKafkaConsumer(
                *ALL_TOPICS,
                bootstrap_servers=settings.kafka_brokers_list,
                group_id=settings.KAFKA_GROUP_ID,
                client_id=settings.KAFKA_CLIENT_ID,
                auto_offset_reset="latest",
                enable_auto_commit=True,
                auto_commit_interval_ms=5000,
                value_deserializer=lambda v: json.loads(v.decode("utf-8")),
                max_poll_records=100,
            )
            await self._consumer.start()
            self._running = True
            self._task = asyncio.create_task(self._consume_loop())
            logger.info(
                "Analytics event consumer started",
                extra={"topics": ALL_TOPICS, "group_id": settings.KAFKA_GROUP_ID},
            )
        except Exception as e:
            logger.error(f"Failed to start Kafka consumer: {e}")
            self._running = False

    async def stop(self) -> None:
        """Gracefully stop the Kafka consumer."""
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        if self._consumer:
            await self._consumer.stop()
            logger.info("Analytics event consumer stopped")

    async def _consume_loop(self) -> None:
        """Main consumption loop."""
        while self._running:
            try:
                async for message in self._consumer:
                    if not self._running:
                        break
                    try:
                        await self._handle_message(
                            topic=message.topic,
                            value=message.value,
                            timestamp=message.timestamp,
                        )
                        self._stats["messages_processed"] += 1
                        self._stats["last_message_at"] = datetime.now(timezone.utc).isoformat()
                    except Exception as e:
                        self._stats["messages_failed"] += 1
                        logger.error(
                            f"Error processing message from {message.topic}: {e}",
                            exc_info=True,
                        )
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Consumer loop error: {e}", exc_info=True)
                if self._running:
                    await asyncio.sleep(5)  # Back off before reconnecting

    async def _handle_message(
        self, topic: str, value: Dict[str, Any], timestamp: int
    ) -> None:
        """Route message to the appropriate handler based on topic."""
        # Extract tenant_id from event metadata or header
        tenant_id = self._extract_tenant_id(value)
        if not tenant_id:
            logger.debug(f"Skipping event without tenant_id from {topic}")
            return

        event_type = value.get("event_type", "")
        event_time = self._parse_timestamp(value.get("timestamp"), timestamp)

        async with AsyncSessionLocal() as session:
            try:
                if topic == TOPIC_GAME:
                    await self._handle_game_event(session, tenant_id, event_type, value, event_time)
                elif topic == TOPIC_TRANSACTION:
                    await self._handle_transaction_event(session, tenant_id, event_type, value, event_time)
                elif topic == TOPIC_PLAYER:
                    await self._handle_player_event(session, tenant_id, event_type, value, event_time)
                elif topic == TOPIC_SESSION:
                    await self._handle_session_event(session, tenant_id, event_type, value, event_time)
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    # -----------------------------------------------------------------
    # Game events -> game_metrics
    # -----------------------------------------------------------------
    async def _handle_game_event(
        self,
        session: AsyncSession,
        tenant_id: str,
        event_type: str,
        data: Dict[str, Any],
        event_time: datetime,
    ) -> None:
        """Process game events into game_metrics table."""
        game_id = data.get("game_id", "unknown")
        provider = data.get("provider", data.get("metadata", {}).get("provider", ""))
        game_type = data.get("game_type", data.get("metadata", {}).get("game_type", ""))
        amount = Decimal(str(data.get("amount", 0)))
        period_date = event_time.replace(hour=0, minute=0, second=0, microsecond=0)

        if event_type in ("bet_placed", "bet_settled"):
            # Upsert per-game row
            await session.execute(
                text("""
                    INSERT INTO game_metrics
                        (tenant_id, period_date, period_type, game_id, provider_code, game_type,
                         bet_count, total_bets, total_wins, total_ggr, unique_players, total_sessions)
                    VALUES
                        (:tenant_id, :period_date, 'daily', :game_id, :provider, :game_type,
                         :bet_count, :total_bets, :total_wins, :total_ggr, :unique_players, 0)
                    ON CONFLICT (tenant_id, period_date, period_type, game_id)
                    DO UPDATE SET
                        bet_count = game_metrics.bet_count + EXCLUDED.bet_count,
                        total_bets = game_metrics.total_bets + EXCLUDED.total_bets,
                        total_wins = game_metrics.total_wins + EXCLUDED.total_wins,
                        total_ggr = game_metrics.total_bets + EXCLUDED.total_bets
                                  - (game_metrics.total_wins + EXCLUDED.total_wins),
                        provider_code = COALESCE(EXCLUDED.provider_code, game_metrics.provider_code),
                        game_type = COALESCE(EXCLUDED.game_type, game_metrics.game_type),
                        updated_at = NOW()
                """),
                {
                    "tenant_id": tenant_id,
                    "period_date": period_date,
                    "game_id": game_id,
                    "provider": provider or None,
                    "game_type": game_type or None,
                    "bet_count": 1 if event_type == "bet_placed" else 0,
                    "total_bets": amount if event_type == "bet_placed" else Decimal("0"),
                    "total_wins": amount if event_type == "bet_settled" else Decimal("0"),
                    "total_ggr": (amount if event_type == "bet_placed" else Decimal("0"))
                                - (amount if event_type == "bet_settled" else Decimal("0")),
                    "unique_players": 1,
                },
            )

        elif event_type in ("game_start", "game_end"):
            # Update session counts
            if event_type == "game_start":
                await session.execute(
                    text("""
                        INSERT INTO game_metrics
                            (tenant_id, period_date, period_type, game_id, provider_code, game_type,
                             total_sessions, unique_players)
                        VALUES
                            (:tenant_id, :period_date, 'daily', :game_id, :provider, :game_type,
                             1, 1)
                        ON CONFLICT (tenant_id, period_date, period_type, game_id)
                        DO UPDATE SET
                            total_sessions = game_metrics.total_sessions + 1,
                            unique_players = game_metrics.unique_players + 1,
                            provider_code = COALESCE(EXCLUDED.provider_code, game_metrics.provider_code),
                            game_type = COALESCE(EXCLUDED.game_type, game_metrics.game_type),
                            updated_at = NOW()
                    """),
                    {
                        "tenant_id": tenant_id,
                        "period_date": period_date,
                        "game_id": game_id,
                        "provider": provider or None,
                        "game_type": game_type or None,
                    },
                )

    # -----------------------------------------------------------------
    # Transaction events -> revenue_metrics
    # -----------------------------------------------------------------
    async def _handle_transaction_event(
        self,
        session: AsyncSession,
        tenant_id: str,
        event_type: str,
        data: Dict[str, Any],
        event_time: datetime,
    ) -> None:
        """Process transaction events into revenue_metrics table."""
        amount = Decimal(str(data.get("amount", 0)))
        currency = data.get("currency", "USD")
        payment_method = data.get("payment_method", "")
        period_date = event_time.replace(hour=0, minute=0, second=0, microsecond=0)

        is_deposit = event_type in ("deposit_completed",)
        is_withdrawal = event_type in ("withdrawal_completed",)

        if not (is_deposit or is_withdrawal):
            return

        await session.execute(
            text("""
                INSERT INTO revenue_metrics
                    (tenant_id, period_date, period_type, currency,
                     total_deposits, total_withdrawals, deposit_count, withdrawal_count,
                     net_deposits, transaction_count)
                VALUES
                    (:tenant_id, :period_date, 'daily', :currency,
                     :deposit_amount, :withdrawal_amount, :deposit_count, :withdrawal_count,
                     :net_amount, 1)
                ON CONFLICT (tenant_id, period_date, period_type, currency)
                DO UPDATE SET
                    total_deposits = revenue_metrics.total_deposits + EXCLUDED.total_deposits,
                    total_withdrawals = revenue_metrics.total_withdrawals + EXCLUDED.total_withdrawals,
                    deposit_count = revenue_metrics.deposit_count + EXCLUDED.deposit_count,
                    withdrawal_count = revenue_metrics.withdrawal_count + EXCLUDED.withdrawal_count,
                    net_deposits = revenue_metrics.net_deposits + EXCLUDED.net_deposits,
                    transaction_count = revenue_metrics.transaction_count + 1,
                    updated_at = NOW()
            """),
            {
                "tenant_id": tenant_id,
                "period_date": period_date,
                "currency": currency,
                "deposit_amount": amount if is_deposit else Decimal("0"),
                "withdrawal_amount": amount if is_withdrawal else Decimal("0"),
                "deposit_count": 1 if is_deposit else 0,
                "withdrawal_count": 1 if is_withdrawal else 0,
                "net_amount": amount if is_deposit else -amount,
            },
        )

    # -----------------------------------------------------------------
    # Player events -> player_metrics
    # -----------------------------------------------------------------
    async def _handle_player_event(
        self,
        session: AsyncSession,
        tenant_id: str,
        event_type: str,
        data: Dict[str, Any],
        event_time: datetime,
    ) -> None:
        """Process player events into player_metrics table."""
        period_date = event_time.replace(hour=0, minute=0, second=0, microsecond=0)
        country = data.get("ip_country", data.get("metadata", {}).get("country", ""))

        if event_type == "registration":
            await session.execute(
                text("""
                    INSERT INTO player_metrics
                        (tenant_id, period_date, period_type, new_registrations, active_players)
                    VALUES
                        (:tenant_id, :period_date, 'daily', 1, 1)
                    ON CONFLICT (tenant_id, period_date, period_type)
                    DO UPDATE SET
                        new_registrations = player_metrics.new_registrations + 1,
                        active_players = player_metrics.active_players + 1,
                        updated_at = NOW()
                """),
                {"tenant_id": tenant_id, "period_date": period_date},
            )

        elif event_type == "login":
            await session.execute(
                text("""
                    INSERT INTO player_metrics
                        (tenant_id, period_date, period_type, unique_logins, active_players)
                    VALUES
                        (:tenant_id, :period_date, 'daily', 1, 1)
                    ON CONFLICT (tenant_id, period_date, period_type)
                    DO UPDATE SET
                        unique_logins = player_metrics.unique_logins + 1,
                        active_players = player_metrics.active_players + 1,
                        updated_at = NOW()
                """),
                {"tenant_id": tenant_id, "period_date": period_date},
            )

    # -----------------------------------------------------------------
    # Session events -> player_metrics (session counts)
    # -----------------------------------------------------------------
    async def _handle_session_event(
        self,
        session: AsyncSession,
        tenant_id: str,
        event_type: str,
        data: Dict[str, Any],
        event_time: datetime,
    ) -> None:
        """Process session events into player_metrics table."""
        period_date = event_time.replace(hour=0, minute=0, second=0, microsecond=0)

        if event_type in ("game_start", "session_start"):
            await session.execute(
                text("""
                    INSERT INTO player_metrics
                        (tenant_id, period_date, period_type, total_sessions)
                    VALUES
                        (:tenant_id, :period_date, 'daily', 1)
                    ON CONFLICT (tenant_id, period_date, period_type)
                    DO UPDATE SET
                        total_sessions = player_metrics.total_sessions + 1,
                        updated_at = NOW()
                """),
                {"tenant_id": tenant_id, "period_date": period_date},
            )

    # -----------------------------------------------------------------
    # Helpers
    # -----------------------------------------------------------------
    def _extract_tenant_id(self, data: Dict[str, Any]) -> Optional[str]:
        """Extract tenant_id from event payload or metadata."""
        tenant_id = data.get("tenant_id")
        if not tenant_id:
            metadata = data.get("metadata", {})
            if isinstance(metadata, dict):
                tenant_id = metadata.get("tenant_id")
        return tenant_id

    def _parse_timestamp(
        self, ts_string: Optional[str], kafka_ts: int
    ) -> datetime:
        """Parse timestamp from event or fall back to Kafka message timestamp."""
        if ts_string:
            try:
                dt = datetime.fromisoformat(ts_string.replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                return dt
            except (ValueError, AttributeError):
                pass
        # Kafka timestamp is milliseconds since epoch
        return datetime.fromtimestamp(kafka_ts / 1000.0, tz=timezone.utc)

    @property
    def stats(self) -> Dict[str, Any]:
        """Return consumer statistics."""
        return {
            "running": self._running,
            **self._stats,
        }

    @property
    def is_running(self) -> bool:
        return self._running


# Singleton instance
_consumer_instance: Optional[AnalyticsEventConsumer] = None


def get_event_consumer() -> AnalyticsEventConsumer:
    """Get or create the singleton event consumer."""
    global _consumer_instance
    if _consumer_instance is None:
        _consumer_instance = AnalyticsEventConsumer()
    return _consumer_instance
