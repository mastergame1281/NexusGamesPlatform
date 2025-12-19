-- Migration: Create tenant_webhooks table
-- Date: 2025-12-07
-- Description: Adds webhook configuration table for tenant event notifications

-- Create enum type for webhook status
DO $$ BEGIN
    CREATE TYPE webhook_status AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create tenant_webhooks table
CREATE TABLE IF NOT EXISTS tenant_webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    url VARCHAR(2048) NOT NULL,
    events TEXT NOT NULL, -- stored as comma-separated values (simple-array)
    status webhook_status NOT NULL DEFAULT 'ACTIVE',
    secret VARCHAR(255),
    headers JSONB,
    "retryAttempts" INTEGER NOT NULL DEFAULT 3,
    "timeoutMs" INTEGER NOT NULL DEFAULT 30000,
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
    "lastTriggeredAt" TIMESTAMP WITH TIME ZONE,
    "lastSuccessAt" TIMESTAMP WITH TIME ZONE,
    "lastFailureAt" TIMESTAMP WITH TIME ZONE,
    "lastError" TEXT,
    metadata JSONB,
    "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_webhook_tenant ON tenant_webhooks("tenantId");
CREATE INDEX IF NOT EXISTS idx_webhook_tenant_status ON tenant_webhooks("tenantId", status);

-- Add comment
COMMENT ON TABLE tenant_webhooks IS 'Stores webhook configurations for tenant event notifications';

-- Rollback script (run if needed to undo)
-- DROP TABLE IF EXISTS tenant_webhooks;
-- DROP TYPE IF EXISTS webhook_status;
