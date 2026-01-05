import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAPayProvider1736150400000 implements MigrationInterface {
  name = 'AddAPayProvider1736150400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create apay_project_mappings table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "apay_project_mappings" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "project_id" character varying NOT NULL,
        "tenant_id" character varying NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_apay_project_mappings_project_id" UNIQUE ("project_id"),
        CONSTRAINT "PK_apay_project_mappings" PRIMARY KEY ("id")
      )
    `);

    // Create indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_apay_project_mappings_project_id" ON "apay_project_mappings" ("project_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_apay_project_mappings_tenant_id" ON "apay_project_mappings" ("tenant_id")
    `);

    // Insert A-Pay provider
    await queryRunner.query(`
      INSERT INTO "payment_providers" (
        "id",
        "code",
        "name",
        "type",
        "supported_currencies",
        "supported_countries",
        "supports_deposit",
        "supports_withdrawal",
        "is_active",
        "config",
        "created_at",
        "updated_at"
      ) VALUES (
        uuid_generate_v4(),
        'apay',
        'A-Pay',
        'PAYMENT_GATEWAY',
        '["USD","BDT","INR","PKR","KES","NPR","BRL","MXN","PEN","ARS","EGP","LKR","ETB","KHR","MMK","TND"]',
        '["BD","IN","PK","KE","NP","BR","MX","PE","AR","EG","LK","ET","KH","MM","TN"]',
        true,
        true,
        true,
        '{"baseUrl":"https://api.a-pay.one","timeoutMs":30000,"webhookPath":"/webhooks/apay"}',
        NOW(),
        NOW()
      )
      ON CONFLICT ("code") DO UPDATE SET
        "name" = EXCLUDED."name",
        "supported_currencies" = EXCLUDED."supported_currencies",
        "supported_countries" = EXCLUDED."supported_countries",
        "config" = EXCLUDED."config",
        "updated_at" = NOW()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove A-Pay provider
    await queryRunner.query(`
      DELETE FROM "payment_providers" WHERE "code" = 'apay'
    `);

    // Drop indexes
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_apay_project_mappings_tenant_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_apay_project_mappings_project_id"`);

    // Drop table
    await queryRunner.query(`DROP TABLE IF EXISTS "apay_project_mappings"`);
  }
}
