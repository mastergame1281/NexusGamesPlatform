import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1732531200000 implements MigrationInterface {
  name = 'InitialSchema1732531200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Enable uuid extension
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    // Create payment_providers table
    await queryRunner.query(`
      CREATE TABLE "payment_providers" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "is_active" boolean NOT NULL DEFAULT true,
        "code" character varying(50) NOT NULL,
        "name" character varying(100) NOT NULL,
        "type" character varying(50) NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'active',
        "supported_currencies" text NOT NULL DEFAULT '',
        "supported_countries" text NOT NULL DEFAULT '',
        "priority" integer NOT NULL DEFAULT 100,
        "success_rate" numeric(5,2) NOT NULL DEFAULT '100.00',
        "daily_limit" numeric(18,2),
        "monthly_limit" numeric(18,2),
        "daily_volume" numeric(18,2) NOT NULL DEFAULT '0.00',
        "monthly_volume" numeric(18,2) NOT NULL DEFAULT '0.00',
        "config" jsonb,
        "metadata" jsonb,
        CONSTRAINT "PK_payment_providers" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_payment_providers_code" UNIQUE ("code")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_payment_providers_status" ON "payment_providers" ("status")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_payment_providers_priority" ON "payment_providers" ("priority")
    `);

    // Create payment_methods table
    await queryRunner.query(`
      CREATE TYPE "payment_method_type_enum" AS ENUM (
        'credit_card', 'debit_card', 'bank_transfer', 'e_wallet',
        'crypto', 'prepaid_card', 'mobile_payment', 'voucher'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "payment_method_status_enum" AS ENUM (
        'active', 'inactive', 'maintenance', 'deprecated'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "payment_methods" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "is_active" boolean NOT NULL DEFAULT true,
        "provider_id" uuid NOT NULL,
        "code" character varying(50) NOT NULL,
        "name" character varying(100) NOT NULL,
        "display_name" character varying(100) NOT NULL,
        "description" text,
        "type" "payment_method_type_enum" NOT NULL,
        "status" "payment_method_status_enum" NOT NULL DEFAULT 'active',
        "supported_currencies" text NOT NULL DEFAULT '',
        "supported_countries" text NOT NULL DEFAULT '',
        "min_deposit" numeric(18,2) NOT NULL DEFAULT '0.00',
        "max_deposit" numeric(18,2),
        "min_withdrawal" numeric(18,2) NOT NULL DEFAULT '0.00',
        "max_withdrawal" numeric(18,2),
        "deposit_fee_percent" numeric(5,2) NOT NULL DEFAULT '0.00',
        "deposit_fee_fixed" numeric(10,2) NOT NULL DEFAULT '0.00',
        "withdrawal_fee_percent" numeric(5,2) NOT NULL DEFAULT '0.00',
        "withdrawal_fee_fixed" numeric(10,2) NOT NULL DEFAULT '0.00',
        "deposit_processing_time" character varying(100),
        "withdrawal_processing_time" character varying(100),
        "display_order" integer NOT NULL DEFAULT 100,
        "icon_url" character varying(500),
        "logo_url" character varying(500),
        "supports_deposit" boolean NOT NULL DEFAULT true,
        "supports_withdrawal" boolean NOT NULL DEFAULT true,
        "requires_kyc" boolean NOT NULL DEFAULT false,
        "kyc_level_required" character varying(50),
        "form_fields" jsonb,
        "metadata" jsonb,
        "restrictions" jsonb,
        CONSTRAINT "PK_payment_methods" PRIMARY KEY ("id"),
        CONSTRAINT "FK_payment_methods_provider" FOREIGN KEY ("provider_id")
          REFERENCES "payment_providers"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_payment_methods_provider_code"
        ON "payment_methods" ("provider_id", "code")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_payment_methods_status_order"
        ON "payment_methods" ("status", "display_order")
    `);

    // Create transactions table
    await queryRunner.query(`
      CREATE TYPE "transaction_type_enum" AS ENUM (
        'deposit', 'withdrawal', 'p2p_transfer', 'refund', 'chargeback'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "transaction_status_enum" AS ENUM (
        'pending', 'processing', 'authorized', 'captured',
        'success', 'failed', 'cancelled', 'expired', 'refunded'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "currency_enum" AS ENUM (
        'USD', 'EUR', 'GBP', 'BTC', 'ETH', 'USDT'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "transactions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "is_active" boolean NOT NULL DEFAULT true,
        "user_id" character varying(100) NOT NULL,
        "provider_id" uuid,
        "type" "transaction_type_enum" NOT NULL,
        "status" "transaction_status_enum" NOT NULL DEFAULT 'pending',
        "amount" numeric(18,8) NOT NULL,
        "currency" "currency_enum" NOT NULL DEFAULT 'USD',
        "fee" numeric(18,8) NOT NULL DEFAULT '0',
        "net_amount" numeric(18,8) NOT NULL,
        "payment_method" character varying(100) NOT NULL,
        "payment_details" jsonb,
        "external_transaction_id" character varying(200),
        "parent_transaction_id" uuid,
        "idempotency_key" character varying(100),
        "metadata" jsonb,
        "user_ip" character varying(50),
        "user_agent" text,
        "device_fingerprint" character varying(200),
        "fraud_score" integer,
        "is_flagged" boolean NOT NULL DEFAULT false,
        "flagged_reason" text,
        "processed_at" TIMESTAMP,
        "completed_at" TIMESTAMP,
        "error_code" character varying(50),
        "error_message" text,
        "reconciled" boolean NOT NULL DEFAULT false,
        "reconciled_at" TIMESTAMP,
        CONSTRAINT "PK_transactions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_transactions_provider" FOREIGN KEY ("provider_id")
          REFERENCES "payment_providers"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_transactions_user_id" ON "transactions" ("user_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_transactions_user_created"
        ON "transactions" ("user_id", "created_at" DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_transactions_status_created"
        ON "transactions" ("status", "created_at" DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_transactions_external_id"
        ON "transactions" ("external_transaction_id")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_transactions_idempotency_key"
        ON "transactions" ("idempotency_key")
        WHERE "idempotency_key" IS NOT NULL
    `);

    // Create webhook_logs table
    await queryRunner.query(`
      CREATE TABLE "webhook_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "provider_code" character varying(50) NOT NULL,
        "event_type" character varying(100) NOT NULL,
        "event_id" character varying(200),
        "payload" jsonb NOT NULL,
        "headers" jsonb,
        "signature" character varying(500),
        "verified" boolean NOT NULL DEFAULT false,
        "processed" boolean NOT NULL DEFAULT false,
        "processed_at" TIMESTAMP,
        "transaction_id" uuid,
        "error_message" text,
        "retry_count" integer NOT NULL DEFAULT 0,
        CONSTRAINT "PK_webhook_logs" PRIMARY KEY ("id"),
        CONSTRAINT "FK_webhook_logs_transaction" FOREIGN KEY ("transaction_id")
          REFERENCES "transactions"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_webhook_logs_provider_event"
        ON "webhook_logs" ("provider_code", "event_type")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_webhook_logs_processed"
        ON "webhook_logs" ("processed", "created_at")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_webhook_logs_event_id"
        ON "webhook_logs" ("provider_code", "event_id")
        WHERE "event_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "webhook_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "transactions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "payment_methods"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "payment_providers"`);

    await queryRunner.query(`DROP TYPE IF EXISTS "currency_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "transaction_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "transaction_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "payment_method_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "payment_method_type_enum"`);
  }
}
