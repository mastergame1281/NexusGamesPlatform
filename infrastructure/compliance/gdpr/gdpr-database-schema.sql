-- GDPR Compliance Database Schema
-- Tables for managing data subject requests, consent, and audit logs

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- GDPR Request Types Enum
CREATE TYPE gdpr_request_type AS ENUM (
    'data_export',      -- Right to data portability
    'data_deletion',    -- Right to be forgotten
    'data_access',      -- Right to access
    'data_rectification', -- Right to rectification
    'consent_withdrawal', -- Withdraw consent
    'object_processing'   -- Right to object
);

-- GDPR Request Status Enum
CREATE TYPE gdpr_request_status AS ENUM (
    'pending',
    'processing',
    'completed',
    'failed',
    'cancelled'
);

-- Consent Purpose Enum
CREATE TYPE consent_purpose AS ENUM (
    'essential',      -- Required for service (cannot be withdrawn)
    'analytics',      -- Analytics and performance
    'marketing',      -- Marketing communications
    'third_party',    -- Third-party data sharing
    'profiling'       -- Automated decision-making
);

-- ============================================================
-- Table: gdpr_requests
-- Stores all GDPR data subject requests
-- ============================================================
CREATE TABLE gdpr_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL,
    request_type gdpr_request_type NOT NULL,
    status gdpr_request_status DEFAULT 'pending',

    -- Request details
    email VARCHAR(255) NOT NULL,
    verification_token VARCHAR(255),
    verified_at TIMESTAMP,

    -- Processing
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    failed_at TIMESTAMP,
    error_message TEXT,

    -- Export data
    export_url TEXT,  -- S3 URL for data export
    export_format VARCHAR(10) DEFAULT 'json',  -- json, csv, xml
    export_size_bytes BIGINT,
    export_expires_at TIMESTAMP,

    -- Deletion data
    deletion_scheduled_at TIMESTAMP,  -- When actual deletion will occur (after grace period)
    deletion_completed_at TIMESTAMP,
    deletion_cascade BOOLEAN DEFAULT TRUE,

    -- Metadata
    ip_address INET,
    user_agent TEXT,
    requested_by VARCHAR(50) DEFAULT 'user',  -- user, admin, automated
    processed_by VARCHAR(100),  -- System or admin user who processed

    -- Audit
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),

    -- Indexes
    CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_gdpr_requests_user_id ON gdpr_requests(user_id);
CREATE INDEX idx_gdpr_requests_status ON gdpr_requests(status);
CREATE INDEX idx_gdpr_requests_type ON gdpr_requests(request_type);
CREATE INDEX idx_gdpr_requests_created_at ON gdpr_requests(created_at);

-- ============================================================
-- Table: user_consents
-- Stores user consent preferences
-- ============================================================
CREATE TABLE user_consents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL,
    purpose consent_purpose NOT NULL,

    -- Consent status
    granted BOOLEAN DEFAULT FALSE,
    granted_at TIMESTAMP,
    withdrawn_at TIMESTAMP,

    -- Consent details
    consent_version VARCHAR(20),  -- Version of consent text
    consent_text TEXT,  -- Full consent text at time of consent
    ip_address INET,
    user_agent TEXT,

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),

    -- Constraints
    CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT unique_user_purpose UNIQUE (user_id, purpose)
);

CREATE INDEX idx_user_consents_user_id ON user_consents(user_id);
CREATE INDEX idx_user_consents_purpose ON user_consents(purpose);
CREATE INDEX idx_user_consents_granted ON user_consents(granted);

-- ============================================================
-- Table: data_retention_policies
-- Defines data retention periods for different data types
-- ============================================================
CREATE TABLE data_retention_policies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    data_type VARCHAR(100) NOT NULL UNIQUE,  -- user_data, session_logs, etc.
    retention_days INTEGER NOT NULL,

    -- Policy details
    description TEXT,
    legal_basis TEXT,  -- GDPR Article 6 basis
    auto_delete BOOLEAN DEFAULT TRUE,

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Insert default retention policies
INSERT INTO data_retention_policies (data_type, retention_days, description, legal_basis) VALUES
    ('user_profile', 2555, 'User profile data - 7 years for regulatory compliance', 'Legal obligation'),
    ('session_logs', 90, 'User session logs - 90 days', 'Legitimate interest'),
    ('game_history', 2555, 'Game history - 7 years for dispute resolution', 'Legal obligation'),
    ('transaction_history', 2555, 'Financial transactions - 7 years (tax law)', 'Legal obligation'),
    ('analytics_data', 730, 'Analytics and usage data - 2 years', 'Legitimate interest'),
    ('marketing_data', 730, 'Marketing preferences and communications - 2 years', 'Consent'),
    ('audit_logs', 2555, 'Audit and compliance logs - 7 years', 'Legal obligation'),
    ('support_tickets', 1095, 'Customer support tickets - 3 years', 'Legitimate interest'),
    ('device_fingerprints', 365, 'Device fingerprints for fraud prevention - 1 year', 'Legitimate interest'),
    ('ip_logs', 90, 'IP address logs - 90 days', 'Legitimate interest');

-- ============================================================
-- Table: data_processing_activities
-- GDPR Article 30 - Record of processing activities
-- ============================================================
CREATE TABLE data_processing_activities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    activity_name VARCHAR(255) NOT NULL,

    -- Processing details
    purpose TEXT NOT NULL,
    legal_basis TEXT NOT NULL,
    data_categories TEXT[],  -- ['personal', 'financial', 'behavioral']
    data_subjects TEXT[],    -- ['users', 'employees', 'contractors']
    recipients TEXT[],       -- Who receives the data

    -- International transfers
    international_transfers BOOLEAN DEFAULT FALSE,
    transfer_countries TEXT[],
    transfer_safeguards TEXT,

    -- Retention
    retention_period VARCHAR(100),

    -- Security measures
    technical_measures TEXT,
    organizational_measures TEXT,

    -- DPO (Data Protection Officer)
    dpo_name VARCHAR(255),
    dpo_contact VARCHAR(255),

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- Table: data_breaches
-- GDPR Article 33 - Data breach notification
-- ============================================================
CREATE TABLE data_breaches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

    -- Breach details
    breach_date TIMESTAMP NOT NULL,
    discovered_date TIMESTAMP NOT NULL,
    breach_type VARCHAR(100),  -- unauthorized_access, data_loss, etc.
    severity VARCHAR(20),  -- low, medium, high, critical

    -- Impact
    affected_users INTEGER,
    data_types_affected TEXT[],
    description TEXT,

    -- Response
    containment_measures TEXT,
    remediation_steps TEXT,
    notification_sent BOOLEAN DEFAULT FALSE,
    notification_date TIMESTAMP,
    authority_notified BOOLEAN DEFAULT FALSE,
    authority_notification_date TIMESTAMP,

    -- Risk assessment
    risk_to_individuals VARCHAR(20),  -- low, high
    risk_description TEXT,

    -- Responsible parties
    reported_by VARCHAR(255),
    dpo_notified_at TIMESTAMP,

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_data_breaches_breach_date ON data_breaches(breach_date);
CREATE INDEX idx_data_breaches_severity ON data_breaches(severity);

-- ============================================================
-- Table: privacy_audit_log
-- Detailed audit log for all privacy-related operations
-- ============================================================
CREATE TABLE privacy_audit_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

    -- Event details
    event_type VARCHAR(100) NOT NULL,  -- data_access, data_export, consent_change, etc.
    user_id UUID,
    admin_id UUID,

    -- Operation details
    operation VARCHAR(50),  -- CREATE, READ, UPDATE, DELETE
    resource_type VARCHAR(100),  -- user_data, consent, etc.
    resource_id UUID,

    -- Changes (for UPDATE operations)
    old_value JSONB,
    new_value JSONB,

    -- Context
    ip_address INET,
    user_agent TEXT,
    session_id VARCHAR(255),

    -- Compliance
    legal_basis TEXT,
    purpose TEXT,

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW()
);

-- Partition by month for performance
CREATE INDEX idx_privacy_audit_log_created_at ON privacy_audit_log(created_at);
CREATE INDEX idx_privacy_audit_log_user_id ON privacy_audit_log(user_id);
CREATE INDEX idx_privacy_audit_log_event_type ON privacy_audit_log(event_type);
CREATE INDEX idx_privacy_audit_log_resource ON privacy_audit_log(resource_type, resource_id);

-- ============================================================
-- Table: anonymized_users
-- Tracks users who have been anonymized (right to be forgotten)
-- ============================================================
CREATE TABLE anonymized_users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    original_user_id UUID NOT NULL UNIQUE,

    -- Anonymization details
    anonymized_at TIMESTAMP DEFAULT NOW(),
    anonymization_method VARCHAR(50),  -- full_deletion, pseudonymization, aggregation

    -- Retained data (for legal compliance)
    retained_data_types TEXT[],  -- e.g., ['transaction_history'] for 7 years
    retention_reason TEXT,
    data_destruction_date TIMESTAMP,  -- When retained data will be destroyed

    -- Audit
    requested_by VARCHAR(100),
    gdpr_request_id UUID,

    CONSTRAINT fk_gdpr_request FOREIGN KEY (gdpr_request_id) REFERENCES gdpr_requests(id)
);

CREATE INDEX idx_anonymized_users_original_id ON anonymized_users(original_user_id);
CREATE INDEX idx_anonymized_users_destruction_date ON anonymized_users(data_destruction_date);

-- ============================================================
-- Views for reporting and monitoring
-- ============================================================

-- View: GDPR Request Summary
CREATE VIEW gdpr_request_summary AS
SELECT
    DATE_TRUNC('day', created_at) AS request_date,
    request_type,
    status,
    COUNT(*) AS request_count,
    AVG(EXTRACT(EPOCH FROM (completed_at - created_at))/3600) AS avg_processing_hours
FROM gdpr_requests
WHERE created_at > NOW() - INTERVAL '90 days'
GROUP BY DATE_TRUNC('day', created_at), request_type, status
ORDER BY request_date DESC;

-- View: Consent Status Summary
CREATE VIEW consent_summary AS
SELECT
    purpose,
    COUNT(*) AS total_users,
    SUM(CASE WHEN granted = TRUE THEN 1 ELSE 0 END) AS consented,
    SUM(CASE WHEN granted = FALSE THEN 1 ELSE 0 END) AS not_consented,
    ROUND(100.0 * SUM(CASE WHEN granted = TRUE THEN 1 ELSE 0 END) / COUNT(*), 2) AS consent_rate
FROM user_consents
GROUP BY purpose;

-- View: Data Retention Status
CREATE VIEW data_retention_status AS
SELECT
    drp.data_type,
    drp.retention_days,
    COUNT(*) AS records_count,
    MIN(created_at) AS oldest_record,
    MAX(created_at) AS newest_record,
    COUNT(CASE WHEN created_at < NOW() - (drp.retention_days || ' days')::INTERVAL THEN 1 END) AS expired_records
FROM data_retention_policies drp
LEFT JOIN /* appropriate table */ ON 1=1
GROUP BY drp.data_type, drp.retention_days;

-- ============================================================
-- Functions for GDPR operations
-- ============================================================

-- Function: Create GDPR request
CREATE OR REPLACE FUNCTION create_gdpr_request(
    p_user_id UUID,
    p_email VARCHAR,
    p_request_type gdpr_request_type,
    p_ip_address INET,
    p_user_agent TEXT
) RETURNS UUID AS $$
DECLARE
    v_request_id UUID;
    v_verification_token VARCHAR(255);
BEGIN
    -- Generate verification token
    v_verification_token := encode(gen_random_bytes(32), 'hex');

    -- Insert request
    INSERT INTO gdpr_requests (
        user_id, email, request_type,
        verification_token, ip_address, user_agent
    ) VALUES (
        p_user_id, p_email, p_request_type,
        v_verification_token, p_ip_address, p_user_agent
    ) RETURNING id INTO v_request_id;

    -- Log audit event
    INSERT INTO privacy_audit_log (
        event_type, user_id, operation, resource_type, resource_id,
        ip_address, user_agent, purpose
    ) VALUES (
        'gdpr_request_created', p_user_id, 'CREATE', 'gdpr_request', v_request_id,
        p_ip_address, p_user_agent, 'Data subject request'
    );

    -- TODO: Send verification email with token

    RETURN v_request_id;
END;
$$ LANGUAGE plpgsql;

-- Function: Update consent
CREATE OR REPLACE FUNCTION update_user_consent(
    p_user_id UUID,
    p_purpose consent_purpose,
    p_granted BOOLEAN,
    p_consent_version VARCHAR,
    p_ip_address INET,
    p_user_agent TEXT
) RETURNS VOID AS $$
DECLARE
    v_old_consent JSONB;
BEGIN
    -- Get old consent for audit
    SELECT row_to_json(uc)::JSONB INTO v_old_consent
    FROM user_consents uc
    WHERE user_id = p_user_id AND purpose = p_purpose;

    -- Upsert consent
    INSERT INTO user_consents (
        user_id, purpose, granted, granted_at, withdrawn_at,
        consent_version, ip_address, user_agent
    ) VALUES (
        p_user_id, p_purpose, p_granted,
        CASE WHEN p_granted THEN NOW() ELSE NULL END,
        CASE WHEN NOT p_granted THEN NOW() ELSE NULL END,
        p_consent_version, p_ip_address, p_user_agent
    )
    ON CONFLICT (user_id, purpose)
    DO UPDATE SET
        granted = p_granted,
        granted_at = CASE WHEN p_granted THEN NOW() ELSE user_consents.granted_at END,
        withdrawn_at = CASE WHEN NOT p_granted THEN NOW() ELSE NULL END,
        consent_version = p_consent_version,
        updated_at = NOW();

    -- Log audit event
    INSERT INTO privacy_audit_log (
        event_type, user_id, operation, resource_type,
        old_value, new_value, ip_address, user_agent, purpose
    ) VALUES (
        'consent_updated', p_user_id, 'UPDATE', 'user_consent',
        v_old_consent, jsonb_build_object('purpose', p_purpose, 'granted', p_granted),
        p_ip_address, p_user_agent, 'User consent management'
    );

    -- Publish event to Kafka
    -- TODO: Trigger Kafka event for real-time processing
END;
$$ LANGUAGE plpgsql;

-- Function: Anonymize user (right to be forgotten)
CREATE OR REPLACE FUNCTION anonymize_user(
    p_user_id UUID,
    p_gdpr_request_id UUID
) RETURNS VOID AS $$
BEGIN
    -- Record anonymization
    INSERT INTO anonymized_users (
        original_user_id, anonymization_method,
        retained_data_types, retention_reason,
        data_destruction_date, gdpr_request_id
    ) VALUES (
        p_user_id, 'pseudonymization',
        ARRAY['transaction_history', 'game_history'],
        'Legal obligation - 7 year retention for financial records',
        NOW() + INTERVAL '7 years',
        p_gdpr_request_id
    );

    -- Anonymize user data (pseudonymization)
    UPDATE users SET
        email = 'anonymized_' || id || '@deleted.nexusgames.io',
        first_name = 'Deleted',
        last_name = 'User',
        phone = NULL,
        address = NULL,
        date_of_birth = NULL,
        profile_picture = NULL,
        bio = NULL,
        -- Keep user_id for referential integrity
        deleted_at = NOW()
    WHERE id = p_user_id;

    -- Delete non-essential data
    DELETE FROM user_sessions WHERE user_id = p_user_id;
    DELETE FROM user_preferences WHERE user_id = p_user_id;
    DELETE FROM marketing_subscriptions WHERE user_id = p_user_id;
    DELETE FROM analytics_events WHERE user_id = p_user_id;

    -- Withdraw all consents
    UPDATE user_consents SET
        granted = FALSE,
        withdrawn_at = NOW()
    WHERE user_id = p_user_id;

    -- Log audit event
    INSERT INTO privacy_audit_log (
        event_type, user_id, operation, resource_type,
        purpose
    ) VALUES (
        'user_anonymized', p_user_id, 'DELETE', 'user_data',
        'Right to be forgotten - GDPR Article 17'
    );
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- Triggers for automatic audit logging
-- ============================================================

-- Trigger: Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_gdpr_requests_updated_at BEFORE UPDATE ON gdpr_requests
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_consents_updated_at BEFORE UPDATE ON user_consents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- Grants and permissions
-- ============================================================

-- Grant permissions to GDPR service role
GRANT SELECT, INSERT, UPDATE ON gdpr_requests TO compliance_service;
GRANT SELECT, INSERT, UPDATE ON user_consents TO compliance_service;
GRANT SELECT ON data_retention_policies TO compliance_service;
GRANT INSERT ON privacy_audit_log TO compliance_service;
GRANT SELECT, INSERT ON anonymized_users TO compliance_service;
GRANT SELECT ON gdpr_request_summary TO compliance_service;
GRANT SELECT ON consent_summary TO compliance_service;

-- Read-only access for reporting
GRANT SELECT ON ALL TABLES IN SCHEMA public TO compliance_readonly;
