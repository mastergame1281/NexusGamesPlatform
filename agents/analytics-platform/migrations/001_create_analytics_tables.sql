-- =============================================================
-- Analytics Platform - Migration 001: Create Analytics Tables
-- Database: analyticsplatform (PostgreSQL on Akamai)
-- =============================================================
-- Run against: a419313-akamai-prod-6945188-default.g2a.akamaidb.net:28409
-- Database: analyticsplatform
-- User: akmadmin
-- =============================================================

BEGIN;

-- -----------------------------------------------------------
-- 1. player_metrics - Aggregated player KPIs
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS player_metrics (
    id              BIGSERIAL PRIMARY KEY,
    tenant_id       VARCHAR(64) NOT NULL,
    period_date     TIMESTAMPTZ NOT NULL,
    period_type     VARCHAR(16) NOT NULL DEFAULT 'daily',

    -- Registration
    new_registrations       INTEGER NOT NULL DEFAULT 0,
    total_players           INTEGER NOT NULL DEFAULT 0,

    -- Activity
    active_players                  INTEGER NOT NULL DEFAULT 0,
    unique_logins                   INTEGER NOT NULL DEFAULT 0,
    total_sessions                  INTEGER NOT NULL DEFAULT 0,
    avg_session_duration_seconds    DOUBLE PRECISION NOT NULL DEFAULT 0.0,

    -- Deposits
    ftd_count               INTEGER NOT NULL DEFAULT 0,
    ftd_amount              NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    depositing_players      INTEGER NOT NULL DEFAULT 0,

    -- Retention & churn
    retention_rate          DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    churn_rate              DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    returning_players       INTEGER NOT NULL DEFAULT 0,
    churned_players         INTEGER NOT NULL DEFAULT 0,

    -- JSON breakdowns
    country_breakdown       JSONB,
    channel_breakdown       JSONB,

    -- Timestamps
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_player_metrics_period
        UNIQUE (tenant_id, period_date, period_type)
);

CREATE INDEX IF NOT EXISTS idx_player_metrics_tenant_period
    ON player_metrics (tenant_id, period_date, period_type);


-- -----------------------------------------------------------
-- 2. revenue_metrics - Aggregated revenue KPIs
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS revenue_metrics (
    id              BIGSERIAL PRIMARY KEY,
    tenant_id       VARCHAR(64) NOT NULL,
    period_date     TIMESTAMPTZ NOT NULL,
    period_type     VARCHAR(16) NOT NULL DEFAULT 'daily',
    currency        VARCHAR(3)  NOT NULL DEFAULT 'USD',

    -- Deposits / Withdrawals
    total_deposits      NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    total_withdrawals   NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    deposit_count       INTEGER NOT NULL DEFAULT 0,
    withdrawal_count    INTEGER NOT NULL DEFAULT 0,
    net_deposits        NUMERIC(18,2) NOT NULL DEFAULT 0.00,

    -- Gaming revenue
    total_bets      NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    total_wins      NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    ggr             NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    ngr             NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    bonus_cost      NUMERIC(18,2) NOT NULL DEFAULT 0.00,

    -- Counts
    transaction_count   INTEGER NOT NULL DEFAULT 0,

    -- JSON breakdowns
    payment_method_breakdown    JSONB,
    player_segment_breakdown    JSONB,

    -- Timestamps
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_revenue_metrics_period
        UNIQUE (tenant_id, period_date, period_type, currency)
);

CREATE INDEX IF NOT EXISTS idx_revenue_metrics_tenant_period
    ON revenue_metrics (tenant_id, period_date, period_type);


-- -----------------------------------------------------------
-- 3. game_metrics - Aggregated game KPIs
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS game_metrics (
    id              BIGSERIAL PRIMARY KEY,
    tenant_id       VARCHAR(64) NOT NULL,
    period_date     TIMESTAMPTZ NOT NULL,
    period_type     VARCHAR(16) NOT NULL DEFAULT 'daily',

    -- Game identification (NULL = aggregated total row)
    game_id         VARCHAR(128),
    game_name       VARCHAR(256),
    provider_code   VARCHAR(64),
    game_type       VARCHAR(32),

    -- Session metrics
    total_sessions                  INTEGER NOT NULL DEFAULT 0,
    unique_players                  INTEGER NOT NULL DEFAULT 0,
    avg_session_duration_seconds    DOUBLE PRECISION NOT NULL DEFAULT 0.0,

    -- Betting metrics
    total_bets      NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    total_wins      NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    total_ggr       NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    bet_count       INTEGER NOT NULL DEFAULT 0,
    avg_bet_size    NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    win_rate        DOUBLE PRECISION NOT NULL DEFAULT 0.0,

    -- JSON breakdowns (populated on aggregated rows)
    provider_breakdown  JSONB,
    category_breakdown  JSONB,

    -- Timestamps
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_game_metrics_period
        UNIQUE (tenant_id, period_date, period_type, game_id)
);

CREATE INDEX IF NOT EXISTS idx_game_metrics_tenant_period
    ON game_metrics (tenant_id, period_date, period_type);

CREATE INDEX IF NOT EXISTS idx_game_metrics_game
    ON game_metrics (tenant_id, game_id, period_date);


-- -----------------------------------------------------------
-- 4. affiliate_metrics - Aggregated affiliate KPIs
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS affiliate_metrics (
    id              BIGSERIAL PRIMARY KEY,
    tenant_id       VARCHAR(64) NOT NULL,
    period_date     TIMESTAMPTZ NOT NULL,
    period_type     VARCHAR(16) NOT NULL DEFAULT 'daily',

    -- Affiliate identification (NULL = tenant-wide total)
    affiliate_id    VARCHAR(128),
    affiliate_name  VARCHAR(256),

    -- Acquisition
    registrations   INTEGER NOT NULL DEFAULT 0,
    ftd_count       INTEGER NOT NULL DEFAULT 0,
    ftd_amount      NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    active_players  INTEGER NOT NULL DEFAULT 0,

    -- Revenue
    total_deposits  NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    total_ggr       NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    total_ngr       NUMERIC(18,2) NOT NULL DEFAULT 0.00,

    -- Commission
    commission_earned   NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    commission_type     VARCHAR(32),
    commission_rate     DOUBLE PRECISION,

    -- Performance
    conversion_rate     DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    player_value        NUMERIC(18,2) NOT NULL DEFAULT 0.00,

    -- Timestamps
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_affiliate_metrics_period
        UNIQUE (tenant_id, period_date, period_type, affiliate_id)
);

CREATE INDEX IF NOT EXISTS idx_affiliate_metrics_tenant_period
    ON affiliate_metrics (tenant_id, period_date, period_type);

CREATE INDEX IF NOT EXISTS idx_affiliate_metrics_affiliate
    ON affiliate_metrics (tenant_id, affiliate_id, period_date);


-- -----------------------------------------------------------
-- 5. dashboard_snapshots - Point-in-time dashboard state
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS dashboard_snapshots (
    id              BIGSERIAL PRIMARY KEY,
    tenant_id       VARCHAR(64) NOT NULL,
    snapshot_time   TIMESTAMPTZ NOT NULL,

    -- Real-time KPIs
    online_players      INTEGER NOT NULL DEFAULT 0,
    active_sessions     INTEGER NOT NULL DEFAULT 0,

    -- Today's metrics
    revenue_today           NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    deposits_today          NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    deposit_count_today     INTEGER NOT NULL DEFAULT 0,
    withdrawals_today       NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    ggr_today               NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    registrations_today     INTEGER NOT NULL DEFAULT 0,
    ftd_today               INTEGER NOT NULL DEFAULT 0,
    active_players_today    INTEGER NOT NULL DEFAULT 0,

    -- Comparison
    revenue_yesterday   NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    deposits_yesterday  NUMERIC(18,2) NOT NULL DEFAULT 0.00,

    -- Week / month
    revenue_this_week   NUMERIC(18,2) NOT NULL DEFAULT 0.00,
    revenue_this_month  NUMERIC(18,2) NOT NULL DEFAULT 0.00,

    -- Trends
    revenue_trend   DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    player_trend    DOUBLE PRECISION NOT NULL DEFAULT 0.0,

    -- Alerts
    pending_alerts      INTEGER NOT NULL DEFAULT 0,
    high_priority_alerts INTEGER NOT NULL DEFAULT 0,

    -- Full widget data
    widget_data     JSONB,

    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dashboard_snapshot_tenant_time
    ON dashboard_snapshots (tenant_id, snapshot_time);

-- Retention: keep only last 7 days of snapshots (run periodically)
-- DELETE FROM dashboard_snapshots WHERE created_at < NOW() - INTERVAL '7 days';


-- -----------------------------------------------------------
-- updated_at trigger function
-- -----------------------------------------------------------
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_player_metrics_updated_at
    BEFORE UPDATE ON player_metrics
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_revenue_metrics_updated_at
    BEFORE UPDATE ON revenue_metrics
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_game_metrics_updated_at
    BEFORE UPDATE ON game_metrics
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_affiliate_metrics_updated_at
    BEFORE UPDATE ON affiliate_metrics
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMIT;
