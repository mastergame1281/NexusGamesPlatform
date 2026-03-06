import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddJB007Provider1740000000000 implements MigrationInterface {
  name = 'AddJB007Provider1740000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "payment_providers" (
        "id", "code", "name", "type",
        "supported_currencies", "supported_countries",
        "supports_deposit", "supports_withdrawal",
        "is_active", "config", "created_at", "updated_at"
      ) VALUES (
        uuid_generate_v4(), 'jb007', 'JB007', 'PAYMENT_GATEWAY',
        '["BDT","USD"]', '["BD"]',
        true, false, true,
        '{"baseUrl":"https://secure.jb007.cloud","timeoutMs":30000,"webhookPath":"/webhooks/jb007"}',
        NOW(), NOW()
      ) ON CONFLICT ("code") DO UPDATE SET
        "name" = EXCLUDED."name",
        "config" = EXCLUDED."config",
        "updated_at" = NOW();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "payment_providers" WHERE "code" = 'jb007';
    `);
  }
}
