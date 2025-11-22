-- GSC Aggregator Integration Tables
-- Migration: 001_gsc_tables

-- Enable UUID extension if not exists
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Aggregator game mapping
CREATE TABLE IF NOT EXISTS aggregator_game_mappings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  aggregator VARCHAR(50) NOT NULL,
  external_id VARCHAR(255) NOT NULL,
  internal_game_id UUID NOT NULL,
  product_code INTEGER,
  provider_code VARCHAR(255),
  game_type VARCHAR(50),
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (aggregator, external_id)
);

CREATE INDEX idx_agm_aggregator ON aggregator_game_mappings(aggregator);
CREATE INDEX idx_agm_external_id ON aggregator_game_mappings(external_id);
CREATE INDEX idx_agm_internal_game_id ON aggregator_game_mappings(internal_game_id);

-- GSC player mapping
CREATE TABLE IF NOT EXISTS gsc_player_mappings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID NOT NULL,
  member_account VARCHAR(50) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (player_id),
  UNIQUE (member_account)
);

CREATE INDEX idx_gpm_player_id ON gsc_player_mappings(player_id);
CREATE INDEX idx_gpm_member_account ON gsc_player_mappings(member_account);

-- GSC transactions log
CREATE TABLE IF NOT EXISTS gsc_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  gsc_transaction_id VARCHAR(255) NOT NULL,
  wager_code VARCHAR(255) NOT NULL,
  wager_status VARCHAR(50),
  round_id VARCHAR(255),
  action VARCHAR(50),
  player_id UUID NOT NULL,
  member_account VARCHAR(50),
  amount DECIMAL(18, 4),
  bet_amount DECIMAL(18, 4) DEFAULT 0,
  valid_bet_amount DECIMAL(18, 4) DEFAULT 0,
  prize_amount DECIMAL(18, 4) DEFAULT 0,
  tip_amount DECIMAL(18, 4) DEFAULT 0,
  currency VARCHAR(10),
  product_code INTEGER,
  game_code VARCHAR(255),
  game_type VARCHAR(50),
  wager_type VARCHAR(50),
  channel_code VARCHAR(50),
  payload JSONB,
  settled_at TIMESTAMP,
  internal_transaction_id UUID,
  reconciled BOOLEAN DEFAULT FALSE,
  reconciled_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_gsc_tx_wager_code ON gsc_transactions(wager_code);
CREATE INDEX idx_gsc_tx_player ON gsc_transactions(player_id, created_at);
CREATE INDEX idx_gsc_tx_settled ON gsc_transactions(settled_at);
CREATE INDEX idx_gsc_tx_reconciled ON gsc_transactions(reconciled, created_at);
CREATE INDEX idx_gsc_tx_created ON gsc_transactions(created_at);

-- GSC sync status
CREATE TABLE IF NOT EXISTS gsc_sync_status (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_code INTEGER NOT NULL,
  product_name VARCHAR(255),
  games_total INTEGER DEFAULT 0,
  games_active INTEGER DEFAULT 0,
  last_sync_at TIMESTAMP,
  sync_status VARCHAR(50) DEFAULT 'pending',
  error_message TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (product_code)
);

-- Add updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply trigger to tables with updated_at
CREATE TRIGGER update_aggregator_game_mappings_updated_at
    BEFORE UPDATE ON aggregator_game_mappings
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_gsc_sync_status_updated_at
    BEFORE UPDATE ON gsc_sync_status
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Add comments for documentation
COMMENT ON TABLE aggregator_game_mappings IS 'Maps external aggregator game IDs to internal game IDs';
COMMENT ON TABLE gsc_player_mappings IS 'Maps internal player IDs to GSC member accounts';
COMMENT ON TABLE gsc_transactions IS 'Logs all GSC transactions for reconciliation and audit';
COMMENT ON TABLE gsc_sync_status IS 'Tracks sync status for each GSC product/provider';
