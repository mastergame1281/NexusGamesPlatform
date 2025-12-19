import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNewModules1733840000000 implements MigrationInterface {
  name = 'AddNewModules1733840000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enums for provider-health module
    await queryRunner.query(`
      CREATE TYPE "circuit_state_enum" AS ENUM ('closed', 'open', 'half_open')
    `);
    await queryRunner.query(`
      CREATE TYPE "metric_type_enum" AS ENUM ('success_rate', 'error_rate', 'response_time', 'throughput', 'availability')
    `);
    await queryRunner.query(`
      CREATE TYPE "time_window_enum" AS ENUM ('1m', '5m', '1h', '24h')
    `);
    await queryRunner.query(`
      CREATE TYPE "alert_type_enum" AS ENUM ('success_rate_low', 'response_time_high', 'error_spike', 'circuit_opened', 'circuit_half_open', 'circuit_closed', 'provider_down', 'provider_recovered', 'throughput_low', 'timeout_spike')
    `);
    await queryRunner.query(`
      CREATE TYPE "alert_severity_enum" AS ENUM ('info', 'warning', 'error', 'critical')
    `);
    await queryRunner.query(`
      CREATE TYPE "alert_status_enum" AS ENUM ('active', 'acknowledged', 'resolved', 'suppressed')
    `);

    // Create circuit_breaker_states table
    await queryRunner.query(`
      CREATE TABLE "circuit_breaker_states" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "isActive" boolean NOT NULL DEFAULT true,
        "provider_id" character varying NOT NULL,
        "state" "circuit_state_enum" NOT NULL DEFAULT 'closed',
        "failure_count" integer NOT NULL DEFAULT 0,
        "success_count" integer NOT NULL DEFAULT 0,
        "half_open_success_count" integer NOT NULL DEFAULT 0,
        "last_failure_at" TIMESTAMP,
        "last_success_at" TIMESTAMP,
        "opened_at" TIMESTAMP,
        "half_opened_at" TIMESTAMP,
        "closed_at" TIMESTAMP,
        "next_retry_at" TIMESTAMP,
        "failure_threshold" integer NOT NULL DEFAULT 5,
        "success_threshold" integer NOT NULL DEFAULT 3,
        "timeout_ms" integer NOT NULL DEFAULT 30000,
        "half_open_max_requests" integer NOT NULL DEFAULT 3,
        "last_error_code" character varying,
        "last_error_message" text,
        "stateHistory" jsonb,
        "metadata" jsonb,
        CONSTRAINT "PK_circuit_breaker_states" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_circuit_breaker_provider" UNIQUE ("provider_id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_circuit_breaker_provider" ON "circuit_breaker_states" ("provider_id")`);

    // Create provider_health_metrics table
    await queryRunner.query(`
      CREATE TABLE "provider_health_metrics" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "isActive" boolean NOT NULL DEFAULT true,
        "provider_id" character varying NOT NULL,
        "metric_type" "metric_type_enum" NOT NULL,
        "time_window" "time_window_enum" NOT NULL,
        "window_start" TIMESTAMP NOT NULL,
        "window_end" TIMESTAMP NOT NULL,
        "total_requests" integer NOT NULL DEFAULT 0,
        "successful_requests" integer NOT NULL DEFAULT 0,
        "failed_requests" integer NOT NULL DEFAULT 0,
        "timeout_requests" integer NOT NULL DEFAULT 0,
        "avg_response_time" decimal(10,2) NOT NULL DEFAULT 0,
        "min_response_time" integer,
        "max_response_time" integer,
        "p50_response_time" integer,
        "p95_response_time" integer,
        "p99_response_time" integer,
        "success_rate" decimal(5,2) NOT NULL DEFAULT 0,
        "error_rate" decimal(5,2) NOT NULL DEFAULT 0,
        "timeout_rate" decimal(5,2) NOT NULL DEFAULT 0,
        "total_amount" decimal(18,8) NOT NULL DEFAULT 0,
        "currency" character varying NOT NULL,
        "error_breakdown" jsonb,
        "metadata" jsonb,
        CONSTRAINT "PK_provider_health_metrics" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_provider_health_provider" ON "provider_health_metrics" ("provider_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_provider_health_composite" ON "provider_health_metrics" ("provider_id", "metric_type", "window_start")`);
    await queryRunner.query(`CREATE INDEX "IDX_provider_health_window" ON "provider_health_metrics" ("window_start")`);

    // Create health_alerts table
    await queryRunner.query(`
      CREATE TABLE "health_alerts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "isActive" boolean NOT NULL DEFAULT true,
        "provider_id" character varying NOT NULL,
        "provider_name" character varying NOT NULL,
        "alert_reference" character varying NOT NULL,
        "type" "alert_type_enum" NOT NULL,
        "severity" "alert_severity_enum" NOT NULL,
        "status" "alert_status_enum" NOT NULL DEFAULT 'active',
        "title" character varying NOT NULL,
        "message" text NOT NULL,
        "threshold_value" decimal(10,2),
        "actual_value" decimal(10,2),
        "unit" character varying,
        "triggered_at" TIMESTAMP NOT NULL,
        "acknowledged_at" TIMESTAMP,
        "acknowledged_by" character varying,
        "resolved_at" TIMESTAMP,
        "resolved_by" character varying,
        "auto_resolved" boolean NOT NULL DEFAULT false,
        "suppressed_until" TIMESTAMP,
        "suppressed_by" character varying,
        "suppression_reason" character varying,
        "relatedMetrics" jsonb,
        "notifications_sent" jsonb,
        "metadata" jsonb,
        CONSTRAINT "PK_health_alerts" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_health_alerts_reference" UNIQUE ("alert_reference")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_health_alerts_provider" ON "health_alerts" ("provider_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_health_alerts_composite" ON "health_alerts" ("provider_id", "status", "created_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_health_alerts_type_severity" ON "health_alerts" ("type", "severity", "status")`);

    // Create enums for disputes module
    await queryRunner.query(`
      CREATE TYPE "dispute_status_enum" AS ENUM ('OPEN', 'UNDER_INVESTIGATION', 'PENDING_EVIDENCE', 'PENDING_PROVIDER', 'PENDING_REVIEW', 'ESCALATED', 'RESOLVED_PLAYER_FAVOR', 'RESOLVED_PLATFORM_FAVOR', 'RESOLVED_PARTIAL', 'CLOSED', 'CANCELLED')
    `);
    await queryRunner.query(`
      CREATE TYPE "dispute_type_enum" AS ENUM ('UNAUTHORIZED_TRANSACTION', 'DUPLICATE_CHARGE', 'INCORRECT_AMOUNT', 'SERVICE_NOT_RECEIVED', 'PROCESSING_ERROR', 'REFUND_NOT_RECEIVED', 'FRAUD', 'OTHER')
    `);
    await queryRunner.query(`
      CREATE TYPE "dispute_priority_enum" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT')
    `);
    await queryRunner.query(`
      CREATE TYPE "dispute_outcome_enum" AS ENUM ('REFUND_FULL', 'REFUND_PARTIAL', 'CREDIT_ISSUED', 'NO_ACTION', 'CHARGEBACK_ACCEPTED', 'CHARGEBACK_DISPUTED')
    `);

    // Create disputes table
    await queryRunner.query(`
      CREATE TABLE "disputes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "isActive" boolean NOT NULL DEFAULT true,
        "dispute_reference" character varying NOT NULL,
        "transaction_id" character varying NOT NULL,
        "player_id" character varying NOT NULL,
        "player_email" character varying,
        "player_name" character varying,
        "type" "dispute_type_enum" NOT NULL DEFAULT 'OTHER',
        "status" "dispute_status_enum" NOT NULL DEFAULT 'OPEN',
        "priority" "dispute_priority_enum" NOT NULL DEFAULT 'MEDIUM',
        "description" text NOT NULL,
        "disputed_amount" decimal(18,2) NOT NULL,
        "currency" character varying(3) NOT NULL,
        "original_amount" decimal(18,2) NOT NULL,
        "refund_amount" decimal(18,2),
        "assigned_to" character varying,
        "assigned_at" TIMESTAMP,
        "escalated_to" character varying,
        "escalated_at" TIMESTAMP,
        "escalation_reason" text,
        "investigation_started_at" TIMESTAMP,
        "resolved_at" TIMESTAMP,
        "resolved_by" character varying,
        "outcome" "dispute_outcome_enum",
        "resolution_notes" text,
        "provider_dispute_id" character varying,
        "provider_status" character varying,
        "provider_response" jsonb,
        "sla_deadline" TIMESTAMP,
        "sla_breached" boolean NOT NULL DEFAULT false,
        "response_deadline" TIMESTAMP,
        "evidence_count" integer NOT NULL DEFAULT 0,
        "internal_notes" text,
        "metadata" jsonb,
        "status_history" jsonb NOT NULL DEFAULT '[]',
        "tags" text,
        CONSTRAINT "PK_disputes" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_disputes_reference" UNIQUE ("dispute_reference")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_disputes_player" ON "disputes" ("player_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_disputes_player_status" ON "disputes" ("player_id", "status")`);
    await queryRunner.query(`CREATE INDEX "IDX_disputes_status_priority" ON "disputes" ("status", "priority")`);
    await queryRunner.query(`CREATE INDEX "IDX_disputes_assigned" ON "disputes" ("assigned_to", "status")`);
    await queryRunner.query(`CREATE INDEX "IDX_disputes_created" ON "disputes" ("created_at")`);

    // Create enums for withdrawal-approval module
    await queryRunner.query(`
      CREATE TYPE "approval_status_enum" AS ENUM ('pending', 'auto_approved', 'under_review', 'awaiting_senior_approval', 'approved', 'rejected', 'escalated', 'expired', 'cancelled')
    `);
    await queryRunner.query(`
      CREATE TYPE "approval_tier_enum" AS ENUM ('tier_1_auto', 'tier_2_review', 'tier_3_senior', 'tier_4_manual_hold')
    `);
    await queryRunner.query(`
      CREATE TYPE "rejection_reason_enum" AS ENUM ('fraud_suspected', 'kyc_not_verified', 'insufficient_funds', 'policy_violation', 'suspicious_activity', 'document_required', 'velocity_exceeded', 'other')
    `);

    // Create withdrawal_approvals table
    await queryRunner.query(`
      CREATE TABLE "withdrawal_approvals" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "isActive" boolean NOT NULL DEFAULT true,
        "transaction_id" character varying NOT NULL,
        "user_id" character varying NOT NULL,
        "tenant_id" character varying,
        "status" "approval_status_enum" NOT NULL DEFAULT 'pending',
        "tier" "approval_tier_enum" NOT NULL DEFAULT 'tier_2_review',
        "amount" decimal(18,8) NOT NULL,
        "currency" character varying NOT NULL,
        "payment_method" character varying NOT NULL,
        "fraud_score" integer,
        "kyc_level" character varying,
        "account_age_days" integer,
        "triggeredRules" jsonb,
        "triggered_rule_count" integer NOT NULL DEFAULT 0,
        "risk_assessment" jsonb,
        "assigned_to" character varying,
        "assigned_at" TIMESTAMP,
        "reviewed_by" character varying,
        "reviewed_at" TIMESTAMP,
        "approved_by" character varying,
        "approved_at" TIMESTAMP,
        "rejected_by" character varying,
        "rejected_at" TIMESTAMP,
        "rejection_reason" "rejection_reason_enum",
        "rejection_details" text,
        "comments" jsonb,
        "sla_deadline" TIMESTAMP,
        "escalated_at" TIMESTAMP,
        "escalated_to" character varying,
        "escalation_reason" character varying,
        "priority" integer NOT NULL DEFAULT 0,
        "playerHistory" jsonb,
        "auditTrail" jsonb,
        "metadata" jsonb,
        CONSTRAINT "PK_withdrawal_approvals" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_withdrawal_approvals_tx" ON "withdrawal_approvals" ("transaction_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_withdrawal_approvals_user" ON "withdrawal_approvals" ("user_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_withdrawal_approvals_tenant" ON "withdrawal_approvals" ("tenant_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_withdrawal_approvals_assigned" ON "withdrawal_approvals" ("assigned_to", "status")`);
    await queryRunner.query(`CREATE INDEX "IDX_withdrawal_approvals_status" ON "withdrawal_approvals" ("status", "tier", "created_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_withdrawal_approvals_sla" ON "withdrawal_approvals" ("sla_deadline")`);

    // Create enums for reconciliation module
    await queryRunner.query(`
      CREATE TYPE "batch_status_enum" AS ENUM ('pending', 'processing', 'completed', 'failed', 'partially_matched')
    `);
    await queryRunner.query(`
      CREATE TYPE "batch_type_enum" AS ENUM ('daily', 'weekly', 'monthly', 'manual', 'real_time')
    `);
    await queryRunner.query(`
      CREATE TYPE "file_format_enum" AS ENUM ('csv', 'json', 'xml', 'excel', 'custom')
    `);

    // Create reconciliation_batches table
    await queryRunner.query(`
      CREATE TABLE "reconciliation_batches" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "isActive" boolean NOT NULL DEFAULT true,
        "provider_id" character varying NOT NULL,
        "batch_reference" character varying NOT NULL,
        "status" "batch_status_enum" NOT NULL DEFAULT 'pending',
        "type" "batch_type_enum" NOT NULL DEFAULT 'daily',
        "period_start" TIMESTAMP NOT NULL,
        "period_end" TIMESTAMP NOT NULL,
        "file_format" "file_format_enum",
        "source_file_url" character varying,
        "source_file_hash" character varying,
        "tenant_id" character varying,
        "total_internal_records" integer NOT NULL DEFAULT 0,
        "total_external_records" integer NOT NULL DEFAULT 0,
        "matched_records" integer NOT NULL DEFAULT 0,
        "unmatched_internal" integer NOT NULL DEFAULT 0,
        "unmatched_external" integer NOT NULL DEFAULT 0,
        "discrepancy_count" integer NOT NULL DEFAULT 0,
        "internal_total_amount" decimal(18,8) NOT NULL DEFAULT 0,
        "external_total_amount" decimal(18,8) NOT NULL DEFAULT 0,
        "amount_difference" decimal(18,8) NOT NULL DEFAULT 0,
        "currency" character varying NOT NULL,
        "match_rate" decimal(5,2) NOT NULL DEFAULT 0,
        "started_at" TIMESTAMP,
        "completed_at" TIMESTAMP,
        "processing_duration_ms" integer,
        "error_message" text,
        "initiated_by" character varying,
        "parserConfig" jsonb,
        "summary" jsonb,
        "metadata" jsonb,
        CONSTRAINT "PK_reconciliation_batches" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_reconciliation_batches_ref" UNIQUE ("batch_reference")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_reconciliation_batches_provider" ON "reconciliation_batches" ("provider_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_reconciliation_batches_tenant" ON "reconciliation_batches" ("tenant_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_reconciliation_batches_period" ON "reconciliation_batches" ("provider_id", "period_start", "period_end")`);
    await queryRunner.query(`CREATE INDEX "IDX_reconciliation_batches_status" ON "reconciliation_batches" ("status", "created_at")`);

    // Create reconciliation_records table
    await queryRunner.query(`
      CREATE TABLE "reconciliation_records" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "isActive" boolean NOT NULL DEFAULT true,
        "batch_id" uuid NOT NULL,
        "record_type" character varying NOT NULL DEFAULT 'internal',
        "transaction_id" character varying,
        "external_reference" character varying,
        "internal_amount" decimal(18,8),
        "external_amount" decimal(18,8),
        "internal_currency" character varying,
        "external_currency" character varying,
        "internal_status" character varying,
        "external_status" character varying,
        "internal_date" TIMESTAMP,
        "external_date" TIMESTAMP,
        "match_status" character varying NOT NULL DEFAULT 'unmatched',
        "matched_with_id" uuid,
        "match_confidence" decimal(5,2),
        "discrepancy_type" character varying,
        "discrepancy_amount" decimal(18,8),
        "raw_data" jsonb,
        "metadata" jsonb,
        CONSTRAINT "PK_reconciliation_records" PRIMARY KEY ("id"),
        CONSTRAINT "FK_reconciliation_records_batch" FOREIGN KEY ("batch_id") REFERENCES "reconciliation_batches"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_reconciliation_records_batch" ON "reconciliation_records" ("batch_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_reconciliation_records_tx" ON "reconciliation_records" ("transaction_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_reconciliation_records_ext_ref" ON "reconciliation_records" ("external_reference")`);

    // Create discrepancies table
    await queryRunner.query(`
      CREATE TYPE "discrepancy_type_enum" AS ENUM ('amount_mismatch', 'status_mismatch', 'date_mismatch', 'missing_internal', 'missing_external', 'duplicate', 'currency_mismatch', 'other')
    `);
    await queryRunner.query(`
      CREATE TYPE "discrepancy_status_enum" AS ENUM ('open', 'investigating', 'pending_provider', 'resolved', 'accepted', 'disputed')
    `);
    await queryRunner.query(`
      CREATE TYPE "discrepancy_severity_enum" AS ENUM ('low', 'medium', 'high', 'critical')
    `);

    await queryRunner.query(`
      CREATE TABLE "discrepancies" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "isActive" boolean NOT NULL DEFAULT true,
        "batch_id" uuid NOT NULL,
        "record_id" uuid,
        "discrepancy_reference" character varying NOT NULL,
        "type" "discrepancy_type_enum" NOT NULL,
        "status" "discrepancy_status_enum" NOT NULL DEFAULT 'open',
        "severity" "discrepancy_severity_enum" NOT NULL DEFAULT 'medium',
        "provider_id" character varying NOT NULL,
        "tenant_id" character varying,
        "description" text NOT NULL,
        "transaction_id" character varying,
        "external_reference" character varying,
        "internal_amount" decimal(18,8),
        "external_amount" decimal(18,8),
        "amount_difference" decimal(18,8),
        "currency" character varying,
        "transaction_date" TIMESTAMP,
        "due_date" TIMESTAMP,
        "assigned_to" character varying,
        "assigned_at" TIMESTAMP,
        "resolved_at" TIMESTAMP,
        "resolved_by" character varying,
        "resolution_type" character varying,
        "resolution_notes" text,
        "adjustment_amount" decimal(18,8),
        "adjustment_transaction_id" character varying,
        "auditTrail" jsonb,
        "metadata" jsonb,
        CONSTRAINT "PK_discrepancies" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_discrepancies_ref" UNIQUE ("discrepancy_reference"),
        CONSTRAINT "FK_discrepancies_batch" FOREIGN KEY ("batch_id") REFERENCES "reconciliation_batches"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_discrepancies_record" FOREIGN KEY ("record_id") REFERENCES "reconciliation_records"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_discrepancies_batch" ON "discrepancies" ("batch_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_discrepancies_status" ON "discrepancies" ("status", "severity")`);
    await queryRunner.query(`CREATE INDEX "IDX_discrepancies_provider" ON "discrepancies" ("provider_id")`);

    // Create approval_rules table
    await queryRunner.query(`
      CREATE TYPE "rule_type_enum" AS ENUM ('amount_threshold', 'velocity', 'kyc_level', 'account_age', 'fraud_score', 'payment_method', 'country', 'custom')
    `);
    await queryRunner.query(`
      CREATE TYPE "rule_action_enum" AS ENUM ('auto_approve', 'require_review', 'require_senior_approval', 'manual_hold', 'reject')
    `);

    await queryRunner.query(`
      CREATE TABLE "approval_rules" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "isActive" boolean NOT NULL DEFAULT true,
        "name" character varying NOT NULL,
        "description" text,
        "type" "rule_type_enum" NOT NULL,
        "action" "rule_action_enum" NOT NULL,
        "priority" integer NOT NULL DEFAULT 0,
        "conditions" jsonb NOT NULL,
        "tenant_id" character varying,
        "enabled" boolean NOT NULL DEFAULT true,
        "valid_from" TIMESTAMP,
        "valid_until" TIMESTAMP,
        "metadata" jsonb,
        CONSTRAINT "PK_approval_rules" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_approval_rules_tenant" ON "approval_rules" ("tenant_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_approval_rules_type" ON "approval_rules" ("type", "enabled")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop tables in reverse order
    await queryRunner.query(`DROP TABLE IF EXISTS "approval_rules"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "discrepancies"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "reconciliation_records"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "reconciliation_batches"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "withdrawal_approvals"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "disputes"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "health_alerts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "provider_health_metrics"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "circuit_breaker_states"`);

    // Drop enums
    await queryRunner.query(`DROP TYPE IF EXISTS "rule_action_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "rule_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "discrepancy_severity_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "discrepancy_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "discrepancy_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "file_format_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "batch_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "batch_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "rejection_reason_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "approval_tier_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "approval_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "dispute_outcome_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "dispute_priority_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "dispute_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "dispute_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "alert_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "alert_severity_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "alert_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "time_window_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "metric_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "circuit_state_enum"`);
  }
}
