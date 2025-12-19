import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTenantPaymentProviders1733926800000 implements MigrationInterface {
  name = 'AddTenantPaymentProviders1733926800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create tenant_payment_providers table
    await queryRunner.query(`
      CREATE TABLE "tenant_payment_providers" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "tenant_id" character varying NOT NULL,
        "provider_id" uuid NOT NULL,
        "status" character varying NOT NULL DEFAULT 'PENDING_SETUP',
        "is_default" boolean NOT NULL DEFAULT false,
        "credentials" jsonb,
        "deposit_fee_percent" decimal(5,2),
        "deposit_fee_fixed" decimal(10,2),
        "withdrawal_fee_percent" decimal(5,2),
        "withdrawal_fee_fixed" decimal(10,2),
        "min_deposit" decimal(18,2),
        "max_deposit" decimal(18,2),
        "min_withdrawal" decimal(18,2),
        "max_withdrawal" decimal(18,2),
        "daily_deposit_limit" decimal(18,2),
        "daily_withdrawal_limit" decimal(18,2),
        "enabled_currencies" text,
        "enabled_countries" text,
        "enabled_methods" text,
        "priority" integer NOT NULL DEFAULT 100,
        "metadata" jsonb,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "activated_at" TIMESTAMP,
        CONSTRAINT "PK_tenant_payment_providers" PRIMARY KEY ("id"),
        CONSTRAINT "FK_tenant_provider_provider" FOREIGN KEY ("provider_id")
          REFERENCES "payment_providers"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    // Create unique constraint for tenant + provider
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_tenant_provider_unique"
      ON "tenant_payment_providers" ("tenant_id", "provider_id")
    `);

    // Create indexes for common queries
    await queryRunner.query(`
      CREATE INDEX "IDX_tenant_provider_tenant"
      ON "tenant_payment_providers" ("tenant_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_tenant_provider_status"
      ON "tenant_payment_providers" ("tenant_id", "status")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_tenant_provider_default"
      ON "tenant_payment_providers" ("tenant_id", "is_default")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_tenant_provider_priority"
      ON "tenant_payment_providers" ("tenant_id", "priority")
    `);

    // Seed default tenant with all active providers
    await queryRunner.query(`
      INSERT INTO "tenant_payment_providers" (
        "tenant_id",
        "provider_id",
        "status",
        "is_default",
        "priority"
      )
      SELECT
        'default',
        "id",
        'ACTIVE',
        CASE WHEN "code" = 'stripe' THEN true ELSE false END,
        "priority"
      FROM "payment_providers"
      WHERE "is_active" = true
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_tenant_provider_priority"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_tenant_provider_default"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_tenant_provider_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_tenant_provider_tenant"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_tenant_provider_unique"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "tenant_payment_providers"`);
  }
}
