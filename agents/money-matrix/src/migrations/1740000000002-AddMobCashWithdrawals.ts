import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMobCashWithdrawals1740000000002 implements MigrationInterface {
  name = 'AddMobCashWithdrawals1740000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum type for withdrawal status
    await queryRunner.query(`
      CREATE TYPE "mobcash_withdrawal_status_enum" AS ENUM (
        'pending_registration',
        'registered',
        'agent_claimed',
        'cash_dispensed',
        'completed',
        'expired',
        'failed'
      );
    `);

    // Create mobcash_withdrawals table
    await queryRunner.query(`
      CREATE TABLE "mobcash_withdrawals" (
        "id"                       UUID          NOT NULL DEFAULT uuid_generate_v4(),
        "transaction_id"           VARCHAR       NOT NULL,
        "user_id"                  VARCHAR       NOT NULL,
        "tenant_id"                VARCHAR       NOT NULL,
        "withdrawal_code"          VARCHAR(12)   NOT NULL,
        "code_expires_at"          TIMESTAMPTZ   NOT NULL,
        "nativepay_withdrawal_id"  VARCHAR,
        "amount"                   DECIMAL(19,4) NOT NULL,
        "currency"                 CHAR(3)       NOT NULL,
        "status"                   "mobcash_withdrawal_status_enum" NOT NULL DEFAULT 'pending_registration',
        "merchant_reference"       VARCHAR,
        "created_at"               TIMESTAMPTZ   NOT NULL DEFAULT now(),
        "updated_at"               TIMESTAMPTZ   NOT NULL DEFAULT now(),
        CONSTRAINT "pk_mobcash_withdrawals" PRIMARY KEY ("id")
      );
    `);

    // Unique index on withdrawal_code — each code must be globally unique
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uix_mobcash_withdrawals_withdrawal_code"
        ON "mobcash_withdrawals" ("withdrawal_code");
    `);

    // Composite index on (status, code_expires_at) for the expiry worker query
    // which filters WHERE status IN (...) AND code_expires_at < NOW()
    await queryRunner.query(`
      CREATE INDEX "idx_mobcash_withdrawals_status_expires"
        ON "mobcash_withdrawals" ("status", "code_expires_at");
    `);

    // Composite index on (user_id, created_at) for per-player transaction history queries
    await queryRunner.query(`
      CREATE INDEX "idx_mobcash_withdrawals_user_created"
        ON "mobcash_withdrawals" ("user_id", "created_at");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_mobcash_withdrawals_user_created";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_mobcash_withdrawals_status_expires";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "uix_mobcash_withdrawals_withdrawal_code";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "mobcash_withdrawals";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "mobcash_withdrawal_status_enum";`);
  }
}
