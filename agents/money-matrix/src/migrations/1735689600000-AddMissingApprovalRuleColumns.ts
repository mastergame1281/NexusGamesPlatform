import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Add missing columns to approval_rules table that entity expects:
 * - operator (enum)
 * - thresholds (jsonb)
 * - currencies (text array)
 * - paymentMethods (text array)
 * - countries (text array)
 * - requires_kyc_level (varchar)
 * - escalation_timeout_minutes (int)
 * - auto_escalate (bool)
 * - created_by (varchar)
 * - updated_by (varchar)
 *
 * Also update rule_type_enum with new values.
 *
 * Also fix disputes.transaction_id type mismatch (varchar -> uuid).
 */
export class AddMissingApprovalRuleColumns1735689600000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create the comparison operator enum if not exists
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "comparison_operator_enum" AS ENUM (
          'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'between'
        );
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // Add new enum values to rule_type_enum if they don't exist
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TYPE "rule_type_enum" ADD VALUE IF NOT EXISTS 'daily_limit';
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TYPE "rule_type_enum" ADD VALUE IF NOT EXISTS 'weekly_limit';
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);

    // Add missing columns to approval_rules
    await queryRunner.query(`
      ALTER TABLE "approval_rules"
      ADD COLUMN IF NOT EXISTS "operator" "comparison_operator_enum" DEFAULT 'gt',
      ADD COLUMN IF NOT EXISTS "thresholds" jsonb,
      ADD COLUMN IF NOT EXISTS "currencies" text,
      ADD COLUMN IF NOT EXISTS "paymentMethods" text,
      ADD COLUMN IF NOT EXISTS "countries" text,
      ADD COLUMN IF NOT EXISTS "requires_kyc_level" character varying,
      ADD COLUMN IF NOT EXISTS "escalation_timeout_minutes" integer DEFAULT 60,
      ADD COLUMN IF NOT EXISTS "auto_escalate" boolean DEFAULT true,
      ADD COLUMN IF NOT EXISTS "created_by" character varying,
      ADD COLUMN IF NOT EXISTS "updated_by" character varying
    `);

    // Add index for the new columns
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_approval_rules_tenant_active"
      ON "approval_rules" ("tenant_id", "isActive")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_approval_rules_type_priority"
      ON "approval_rules" ("type", "priority")
    `);

    // Fix disputes.transaction_id column type from varchar to uuid
    // This fixes the "operator does not exist: uuid = character varying" error
    // when joining with transactions table
    await queryRunner.query(`
      ALTER TABLE "disputes"
      ALTER COLUMN "transaction_id" TYPE uuid USING "transaction_id"::uuid
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop the added columns
    await queryRunner.query(`
      ALTER TABLE "approval_rules"
      DROP COLUMN IF EXISTS "operator",
      DROP COLUMN IF EXISTS "thresholds",
      DROP COLUMN IF EXISTS "currencies",
      DROP COLUMN IF EXISTS "paymentMethods",
      DROP COLUMN IF EXISTS "countries",
      DROP COLUMN IF EXISTS "requires_kyc_level",
      DROP COLUMN IF EXISTS "escalation_timeout_minutes",
      DROP COLUMN IF EXISTS "auto_escalate",
      DROP COLUMN IF EXISTS "created_by",
      DROP COLUMN IF EXISTS "updated_by"
    `);

    // Drop indexes
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_approval_rules_tenant_active"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_approval_rules_type_priority"`);

    // Revert disputes.transaction_id column type from uuid back to varchar
    await queryRunner.query(`
      ALTER TABLE "disputes"
      ALTER COLUMN "transaction_id" TYPE character varying USING "transaction_id"::text
    `);

    // Note: We don't drop the enum type as it may be in use
  }
}
