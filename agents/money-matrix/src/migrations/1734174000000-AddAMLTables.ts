import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAMLTables1734174000000 implements MigrationInterface {
  name = 'AddAMLTables1734174000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create AML Alerts table
    await queryRunner.query(`
      CREATE TABLE "aml_alerts" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "player_id" varchar NOT NULL,
        "tenant_id" varchar NOT NULL,
        "transaction_id" varchar,
        "alert_code" varchar NOT NULL,
        "alert_name" varchar NOT NULL,
        "severity" varchar NOT NULL DEFAULT 'info',
        "description" text NOT NULL,
        "metadata" jsonb,
        "status" varchar NOT NULL DEFAULT 'open',
        "assigned_to" varchar,
        "resolution" text,
        "resolved_at" timestamp,
        "risk_score" integer NOT NULL DEFAULT 0,
        "requires_edd" boolean NOT NULL DEFAULT false,
        "requires_sar" boolean NOT NULL DEFAULT false,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "deleted_at" timestamp,
        "is_active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "CHK_aml_alerts_severity" CHECK (severity IN ('info', 'warning', 'alert', 'critical')),
        CONSTRAINT "CHK_aml_alerts_status" CHECK (status IN ('open', 'under_review', 'resolved', 'escalated', 'sar_filed'))
      )
    `);

    // Create indexes for AML Alerts
    await queryRunner.query(`CREATE INDEX "IDX_aml_alerts_player_id" ON "aml_alerts" ("player_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_aml_alerts_tenant_id" ON "aml_alerts" ("tenant_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_aml_alerts_transaction_id" ON "aml_alerts" ("transaction_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_aml_alerts_player_tenant_created" ON "aml_alerts" ("player_id", "tenant_id", "created_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_aml_alerts_tenant_status_severity" ON "aml_alerts" ("tenant_id", "status", "severity")`);
    await queryRunner.query(`CREATE INDEX "IDX_aml_alerts_code_tenant" ON "aml_alerts" ("alert_code", "tenant_id")`);

    // Create Player Risk Profiles table
    await queryRunner.query(`
      CREATE TABLE "player_risk_profiles" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "player_id" varchar NOT NULL,
        "tenant_id" varchar NOT NULL,
        "overall_score" integer NOT NULL DEFAULT 0,
        "risk_level" varchar NOT NULL DEFAULT 'low',
        "risk_factors" jsonb,
        "total_deposits" decimal(18,2) NOT NULL DEFAULT 0,
        "total_withdrawals" decimal(18,2) NOT NULL DEFAULT 0,
        "deposit_count" integer NOT NULL DEFAULT 0,
        "withdrawal_count" integer NOT NULL DEFAULT 0,
        "alert_count" integer NOT NULL DEFAULT 0,
        "high_severity_alert_count" integer NOT NULL DEFAULT 0,
        "last_alert_date" timestamp,
        "countries_used" jsonb NOT NULL DEFAULT '[]',
        "payment_methods_used" jsonb NOT NULL DEFAULT '[]',
        "last_calculated_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "deleted_at" timestamp,
        "is_active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "CHK_player_risk_profiles_risk_level" CHECK (risk_level IN ('low', 'medium', 'high', 'critical'))
      )
    `);

    // Create indexes for Player Risk Profiles
    await queryRunner.query(`CREATE INDEX "IDX_player_risk_profiles_player_id" ON "player_risk_profiles" ("player_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_player_risk_profiles_tenant_id" ON "player_risk_profiles" ("tenant_id")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_player_risk_profiles_player_tenant" ON "player_risk_profiles" ("player_id", "tenant_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_player_risk_profiles_tenant_risk" ON "player_risk_profiles" ("tenant_id", "risk_level")`);

    // Create SAR Reports table
    await queryRunner.query(`
      CREATE TABLE "sar_reports" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "player_id" varchar NOT NULL,
        "tenant_id" varchar NOT NULL,
        "report_number" varchar NOT NULL UNIQUE,
        "status" varchar NOT NULL DEFAULT 'draft',
        "content" jsonb NOT NULL,
        "generated_at" timestamp NOT NULL,
        "submitted_at" timestamp,
        "acknowledged_at" timestamp,
        "generated_by" varchar,
        "submitted_by" varchar,
        "submission_reference" varchar,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "deleted_at" timestamp,
        "is_active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "CHK_sar_reports_status" CHECK (status IN ('draft', 'submitted', 'acknowledged'))
      )
    `);

    // Create indexes for SAR Reports
    await queryRunner.query(`CREATE INDEX "IDX_sar_reports_player_id" ON "sar_reports" ("player_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_sar_reports_tenant_id" ON "sar_reports" ("tenant_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_sar_reports_player_tenant" ON "sar_reports" ("player_id", "tenant_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_sar_reports_tenant_status" ON "sar_reports" ("tenant_id", "status")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_sar_reports_report_number" ON "sar_reports" ("report_number")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop SAR Reports table
    await queryRunner.query(`DROP INDEX "IDX_sar_reports_report_number"`);
    await queryRunner.query(`DROP INDEX "IDX_sar_reports_tenant_status"`);
    await queryRunner.query(`DROP INDEX "IDX_sar_reports_player_tenant"`);
    await queryRunner.query(`DROP INDEX "IDX_sar_reports_tenant_id"`);
    await queryRunner.query(`DROP INDEX "IDX_sar_reports_player_id"`);
    await queryRunner.query(`DROP TABLE "sar_reports"`);

    // Drop Player Risk Profiles table
    await queryRunner.query(`DROP INDEX "IDX_player_risk_profiles_tenant_risk"`);
    await queryRunner.query(`DROP INDEX "IDX_player_risk_profiles_player_tenant"`);
    await queryRunner.query(`DROP INDEX "IDX_player_risk_profiles_tenant_id"`);
    await queryRunner.query(`DROP INDEX "IDX_player_risk_profiles_player_id"`);
    await queryRunner.query(`DROP TABLE "player_risk_profiles"`);

    // Drop AML Alerts table
    await queryRunner.query(`DROP INDEX "IDX_aml_alerts_code_tenant"`);
    await queryRunner.query(`DROP INDEX "IDX_aml_alerts_tenant_status_severity"`);
    await queryRunner.query(`DROP INDEX "IDX_aml_alerts_player_tenant_created"`);
    await queryRunner.query(`DROP INDEX "IDX_aml_alerts_transaction_id"`);
    await queryRunner.query(`DROP INDEX "IDX_aml_alerts_tenant_id"`);
    await queryRunner.query(`DROP INDEX "IDX_aml_alerts_player_id"`);
    await queryRunner.query(`DROP TABLE "aml_alerts"`);
  }
}
