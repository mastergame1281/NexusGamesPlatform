"""Application configuration using pydantic-settings."""

from functools import lru_cache
from typing import List, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # Application
    APP_NAME: str = "Analytics Platform"
    APP_VERSION: str = "2.0.7"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False

    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/analytics"
    DATABASE_READ_HOST: Optional[str] = None
    DATABASE_READ_PORT: Optional[int] = None

    # ClickHouse (for analytics data warehouse)
    CLICKHOUSE_HOST: str = "localhost"
    CLICKHOUSE_PORT: int = 9000
    CLICKHOUSE_USER: str = "default"
    CLICKHOUSE_PASSWORD: str = ""
    CLICKHOUSE_DATABASE: str = "analytics"

    # JWT Configuration
    JWT_SECRET: str = "your-super-secret-jwt-key-change-in-production-32-chars-minimum"
    JWT_ALGORITHM: str = "HS256"

    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://localhost:3001"]

    # PII Filter
    PII_SALT: str = "analytics-pii-salt-change-in-production"

    # Redis (optional, for caching)
    REDIS_URL: Optional[str] = None

    # Audit
    AUDIT_LOG_ENABLED: bool = True

    # Internal API Key for service-to-service communication
    INTERNAL_API_KEY: Optional[str] = None

    # ============================================
    # PostHog - Product Analytics
    # ============================================
    POSTHOG_ENABLED: bool = True
    POSTHOG_API_KEY: str = ""
    POSTHOG_HOST: str = "https://app.posthog.com"  # Or self-hosted URL

    # ============================================
    # Kafka - Event Streaming
    # ============================================
    KAFKA_BROKERS: str = "localhost:9092"
    KAFKA_GROUP_ID: str = "analytics-platform"
    KAFKA_CLIENT_ID: str = "analytics-platform"
    KAFKA_CONSUMER_TOPICS: str = "nexusgames.events.game,nexusgames.events.transaction,nexusgames.events.player,nexusgames.events.session"

    # ============================================
    # ML Models Configuration
    # ============================================
    # RG Risk Scoring
    RG_HIGH_RISK_THRESHOLD: float = 60.0
    RG_CRITICAL_RISK_THRESHOLD: float = 80.0

    # AML Detection
    AML_SINGLE_TRANSACTION_THRESHOLD: float = 10000.0
    AML_DAILY_AGGREGATE_THRESHOLD: float = 25000.0
    AML_MONTHLY_AGGREGATE_THRESHOLD: float = 100000.0

    # ============================================
    # Regulatory Reporting
    # ============================================
    DEFAULT_JURISDICTION: str = "MGA"
    REPORT_STORAGE_PATH: str = "/data/reports"
    REPORT_RETENTION_DAYS: int = 2555  # 7 years for compliance

    @property
    def async_database_url(self) -> str:
        """Get DATABASE_URL with async driver scheme."""
        url = self.DATABASE_URL
        # Convert postgresql:// to postgresql+asyncpg:// if needed
        if url.startswith("postgresql://") and "+asyncpg" not in url:
            url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
        return url

    @property
    def async_database_read_url(self) -> str:
        """Get read replica DATABASE_URL. Falls back to primary if not configured."""
        if not self.DATABASE_READ_HOST:
            return self.async_database_url
        # Parse primary URL to extract credentials and database name
        from urllib.parse import urlparse, urlunparse
        parsed = urlparse(self.async_database_url)
        read_port = self.DATABASE_READ_PORT or parsed.port or 5432
        read_parsed = parsed._replace(
            netloc=f"{parsed.username}:{parsed.password}@{self.DATABASE_READ_HOST}:{read_port}"
        )
        return urlunparse(read_parsed)

    @property
    def is_production(self) -> bool:
        """Check if running in production environment."""
        return self.ENVIRONMENT.lower() == "production"

    @property
    def kafka_brokers_list(self) -> List[str]:
        """Get Kafka brokers as list."""
        return self.KAFKA_BROKERS.split(",")


@lru_cache
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()


settings = get_settings()
