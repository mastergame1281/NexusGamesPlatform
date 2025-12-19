import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTenantSupport1732531200001 implements MigrationInterface {
  name = 'AddTenantSupport1732531200001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add tenant_id to transactions
    await queryRunner.query(`
      ALTER TABLE "transactions"
      ADD COLUMN "tenant_id" uuid
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_transactions_tenant"
        ON "transactions" ("tenant_id", "created_at" DESC)
    `);

    // Add tenant_id to payment_providers
    await queryRunner.query(`
      ALTER TABLE "payment_providers"
      ADD COLUMN "tenant_id" uuid
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_payment_providers_tenant"
        ON "payment_providers" ("tenant_id")
    `);

    // Add tenant_id to payment_methods
    await queryRunner.query(`
      ALTER TABLE "payment_methods"
      ADD COLUMN "tenant_id" uuid
    `);

    // Add tenant-specific limits table
    await queryRunner.query(`
      CREATE TABLE "tenant_limits" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "tenant_id" uuid NOT NULL,
        "limit_type" character varying(50) NOT NULL,
        "currency" character varying(10) NOT NULL DEFAULT 'USD',
        "daily_deposit_limit" numeric(18,2),
        "weekly_deposit_limit" numeric(18,2),
        "monthly_deposit_limit" numeric(18,2),
        "daily_withdrawal_limit" numeric(18,2),
        "weekly_withdrawal_limit" numeric(18,2),
        "monthly_withdrawal_limit" numeric(18,2),
        "single_transaction_limit" numeric(18,2),
        "is_active" boolean NOT NULL DEFAULT true,
        "metadata" jsonb,
        CONSTRAINT "PK_tenant_limits" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_tenant_limits_tenant_type_currency"
        ON "tenant_limits" ("tenant_id", "limit_type", "currency")
    `);

    // Add player limits table
    await queryRunner.query(`
      CREATE TABLE "player_limits" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "player_id" character varying(100) NOT NULL,
        "tenant_id" uuid NOT NULL,
        "currency" character varying(10) NOT NULL DEFAULT 'USD',
        "daily_deposit_limit" numeric(18,2),
        "weekly_deposit_limit" numeric(18,2),
        "monthly_deposit_limit" numeric(18,2),
        "daily_withdrawal_limit" numeric(18,2),
        "weekly_withdrawal_limit" numeric(18,2),
        "monthly_withdrawal_limit" numeric(18,2),
        "daily_deposit_used" numeric(18,2) NOT NULL DEFAULT '0.00',
        "weekly_deposit_used" numeric(18,2) NOT NULL DEFAULT '0.00',
        "monthly_deposit_used" numeric(18,2) NOT NULL DEFAULT '0.00',
        "daily_withdrawal_used" numeric(18,2) NOT NULL DEFAULT '0.00',
        "weekly_withdrawal_used" numeric(18,2) NOT NULL DEFAULT '0.00',
        "monthly_withdrawal_used" numeric(18,2) NOT NULL DEFAULT '0.00',
        "last_reset_daily" TIMESTAMP,
        "last_reset_weekly" TIMESTAMP,
        "last_reset_monthly" TIMESTAMP,
        "is_active" boolean NOT NULL DEFAULT true,
        "kyc_level" character varying(50),
        "metadata" jsonb,
        CONSTRAINT "PK_player_limits" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_player_limits_player_tenant_currency"
        ON "player_limits" ("player_id", "tenant_id", "currency")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_player_limits_player"
        ON "player_limits" ("player_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "player_limits"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "tenant_limits"`);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_payment_methods_tenant"`);
    await queryRunner.query(`ALTER TABLE "payment_methods" DROP COLUMN IF EXISTS "tenant_id"`);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_payment_providers_tenant"`);
    await queryRunner.query(`ALTER TABLE "payment_providers" DROP COLUMN IF EXISTS "tenant_id"`);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_transactions_tenant"`);
    await queryRunner.query(`ALTER TABLE "transactions" DROP COLUMN IF EXISTS "tenant_id"`);
  }
}
