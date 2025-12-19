-- Catalog Jobs Table
-- Migration: 002_catalog_jobs
-- Tracks catalog sync and build jobs

-- Create enum types for catalog jobs
DO $$ BEGIN
    CREATE TYPE catalog_job_status AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE catalog_job_type AS ENUM ('FULL_SYNC', 'PROVIDER_SYNC', 'GAME_UPDATE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create catalog_jobs table
CREATE TABLE IF NOT EXISTS catalog_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    type catalog_job_type NOT NULL,
    status catalog_job_status DEFAULT 'PENDING',
    provider_code VARCHAR(255),
    initiated_by VARCHAR(255),

    -- Progress tracking
    total_items INTEGER DEFAULT 0,
    processed_items INTEGER DEFAULT 0,
    created_items INTEGER DEFAULT 0,
    updated_items INTEGER DEFAULT 0,
    skipped_items INTEGER DEFAULT 0,
    failed_items INTEGER DEFAULT 0,

    -- Results
    result JSONB,
    error TEXT,

    -- Bull job reference
    bull_job_id VARCHAR(255),

    -- Timestamps
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_catalog_jobs_status_created ON catalog_jobs(status, created_at);
CREATE INDEX IF NOT EXISTS idx_catalog_jobs_provider_code ON catalog_jobs(provider_code);
CREATE INDEX IF NOT EXISTS idx_catalog_jobs_type ON catalog_jobs(type);

-- Apply updated_at trigger
DROP TRIGGER IF EXISTS update_catalog_jobs_updated_at ON catalog_jobs;
CREATE TRIGGER update_catalog_jobs_updated_at
    BEFORE UPDATE ON catalog_jobs
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Add comments for documentation
COMMENT ON TABLE catalog_jobs IS 'Tracks catalog synchronization and build jobs';
COMMENT ON COLUMN catalog_jobs.type IS 'Type of catalog job: FULL_SYNC, PROVIDER_SYNC, or GAME_UPDATE';
COMMENT ON COLUMN catalog_jobs.status IS 'Current status of the job';
COMMENT ON COLUMN catalog_jobs.result IS 'JSON result containing job statistics and errors';
COMMENT ON COLUMN catalog_jobs.bull_job_id IS 'Reference to Bull queue job ID';
