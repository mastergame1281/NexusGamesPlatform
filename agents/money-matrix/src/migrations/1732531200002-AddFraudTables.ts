import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFraudTables1732531200002 implements MigrationInterface {
  name = 'AddFraudTables1732531200002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create fraud_alerts table
    await queryRunner.query(`
      CREATE TYPE "fraud_alert_severity_enum" AS ENUM (
        'low', 'medium', 'high', 'critical'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "fraud_alert_status_enum" AS ENUM (
        'pending', 'reviewing', 'confirmed', 'dismissed', 'escalated'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "fraud_alerts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "transaction_id" uuid NOT NULL,
        "player_id" character varying(100) NOT NULL,
        "tenant_id" uuid,
        "alert_type" character varying(100) NOT NULL,
        "severity" "fraud_alert_severity_enum" NOT NULL DEFAULT 'medium',
        "status" "fraud_alert_status_enum" NOT NULL DEFAULT 'pending',
        "score" integer NOT NULL,
        "flags" text[] NOT NULL DEFAULT '{}',
        "check_results" jsonb,
        "risk_factors" jsonb,
        "reviewed_by" character varying(100),
        "reviewed_at" TIMESTAMP,
        "review_notes" text,
        "resolution" character varying(100),
        "metadata" jsonb,
        CONSTRAINT "PK_fraud_alerts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_fraud_alerts_transaction" FOREIGN KEY ("transaction_id")
          REFERENCES "transactions"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_fraud_alerts_player"
        ON "fraud_alerts" ("player_id", "created_at" DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_fraud_alerts_status"
        ON "fraud_alerts" ("status", "severity", "created_at" DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_fraud_alerts_tenant"
        ON "fraud_alerts" ("tenant_id", "status")
    `);

    // Create blocked_entities table (IPs, devices, users)
    await queryRunner.query(`
      CREATE TYPE "blocked_entity_type_enum" AS ENUM (
        'ip', 'device', 'email', 'card_bin', 'country', 'user'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "blocked_entities" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "entity_type" "blocked_entity_type_enum" NOT NULL,
        "entity_value" character varying(500) NOT NULL,
        "reason" text NOT NULL,
        "blocked_by" character varying(100),
        "expires_at" TIMESTAMP,
        "is_permanent" boolean NOT NULL DEFAULT false,
        "is_active" boolean NOT NULL DEFAULT true,
        "tenant_id" uuid,
        "related_transaction_id" uuid,
        "metadata" jsonb,
        CONSTRAINT "PK_blocked_entities" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_blocked_entities_type_value"
        ON "blocked_entities" ("entity_type", "entity_value")
        WHERE "is_active" = true
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_blocked_entities_expires"
        ON "blocked_entities" ("expires_at")
        WHERE "is_active" = true AND "expires_at" IS NOT NULL
    `);

    // Create velocity_counters table for tracking transaction velocity
    await queryRunner.query(`
      CREATE TABLE "velocity_counters" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "entity_type" character varying(50) NOT NULL,
        "entity_id" character varying(200) NOT NULL,
        "counter_type" character varying(50) NOT NULL,
        "window_start" TIMESTAMP NOT NULL,
        "window_end" TIMESTAMP NOT NULL,
        "count" integer NOT NULL DEFAULT 0,
        "total_amount" numeric(18,2) NOT NULL DEFAULT '0.00',
        "currency" character varying(10) NOT NULL DEFAULT 'USD',
        "tenant_id" uuid,
        CONSTRAINT "PK_velocity_counters" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_velocity_counters_entity_window"
        ON "velocity_counters" ("entity_type", "entity_id", "counter_type", "window_start")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_velocity_counters_window_end"
        ON "velocity_counters" ("window_end")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "velocity_counters"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "blocked_entities"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "fraud_alerts"`);

    await queryRunner.query(`DROP TYPE IF EXISTS "blocked_entity_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "fraud_alert_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "fraud_alert_severity_enum"`);
  }
}
