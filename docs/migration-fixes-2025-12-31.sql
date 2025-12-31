-- ============================================================
-- Migration Fixes for Admin Portal Endpoints
-- Run Date: 2025-12-31
-- ============================================================

-- ============================================
-- PART 1: Money Matrix Database (moneymatrix)
-- ============================================

-- Fix withdrawal_approvals.transaction_id type (VARCHAR -> UUID)
ALTER TABLE withdrawal_approvals
ALTER COLUMN transaction_id TYPE uuid USING transaction_id::uuid;

-- ============================================
-- PART 2: Aggregator Integration Database
-- (Run on aggregator database)
-- ============================================

-- Create FreeRoundStatus enum
DO $$ BEGIN
  CREATE TYPE free_round_status_enum AS ENUM ('PENDING', 'ACTIVE', 'USED', 'EXPIRED', 'CANCELLED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Create free_rounds table
CREATE TABLE IF NOT EXISTS "free_rounds" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "tenant_id" uuid NOT NULL,
  "player_id" uuid NOT NULL,
  "player_username" character varying(100),
  "game_id" character varying(100) NOT NULL,
  "game_name" character varying(255),
  "provider_code" character varying(50) NOT NULL,
  "rounds" integer NOT NULL,
  "used_rounds" integer NOT NULL DEFAULT 0,
  "bet_level" integer NOT NULL,
  "bet_amount" decimal(18,2) NOT NULL,
  "currency" character varying(3) NOT NULL,
  "status" free_round_status_enum NOT NULL DEFAULT 'PENDING',
  "valid_from" TIMESTAMP NOT NULL,
  "valid_until" TIMESTAMP NOT NULL,
  "created_by" uuid,
  "notes" text,
  "gsc_reference_id" character varying(100),
  "metadata" jsonb,
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
  "cancelled_at" TIMESTAMP,
  "cancelled_by" uuid,
  "cancellation_reason" character varying(255),
  CONSTRAINT "PK_free_rounds" PRIMARY KEY ("id"),
  CONSTRAINT "CHK_used_rounds" CHECK ("used_rounds" <= "rounds"),
  CONSTRAINT "CHK_valid_dates" CHECK ("valid_from" < "valid_until")
);

-- Create indexes for free_rounds
CREATE INDEX IF NOT EXISTS "IDX_free_rounds_player_status" ON "free_rounds" ("player_id", "status");
CREATE INDEX IF NOT EXISTS "IDX_free_rounds_game_status" ON "free_rounds" ("game_id", "status");
CREATE INDEX IF NOT EXISTS "IDX_free_rounds_tenant" ON "free_rounds" ("tenant_id");
CREATE INDEX IF NOT EXISTS "IDX_free_rounds_valid_until" ON "free_rounds" ("valid_until") WHERE status = 'ACTIVE';

-- ============================================
-- VERIFICATION QUERIES
-- ============================================

-- Check withdrawal_approvals.transaction_id type
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'withdrawal_approvals' AND column_name = 'transaction_id';

-- Check free_rounds table exists
SELECT COUNT(*) as free_rounds_table_exists FROM information_schema.tables WHERE table_name = 'free_rounds';
