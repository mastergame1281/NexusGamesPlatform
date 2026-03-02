import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNativePayProvider1740000000001 implements MigrationInterface {
  name = 'AddNativePayProvider1740000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "payment_providers" (
        "id", "code", "name", "type",
        "supported_currencies", "supported_countries",
        "supports_deposit", "supports_withdrawal",
        "is_active", "config", "created_at", "updated_at"
      ) VALUES (
        uuid_generate_v4(), 'nativepay', 'NativePay', 'PAYMENT_GATEWAY',
        '["BDT"]', '["BD"]',
        true, true, true,
        '{"baseUrl":"https://api.nativepay.com","timeoutMs":30000,"webhookPath":"/webhooks/nativepay"}',
        NOW(), NOW()
      ) ON CONFLICT ("code") DO UPDATE SET
        "name" = EXCLUDED."name",
        "config" = EXCLUDED."config",
        "updated_at" = NOW();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "payment_providers" WHERE "code" = 'nativepay';`);
  }
}
