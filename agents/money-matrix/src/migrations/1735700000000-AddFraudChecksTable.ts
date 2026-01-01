import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFraudChecksTable1735700000000 implements MigrationInterface {
  name = 'AddFraudChecksTable1735700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum for fraud check result
    await queryRunner.query(`
      CREATE TYPE "fraud_check_result_enum" AS ENUM ('pass', 'fail', 'review')
    `);

    // Create fraud_checks table
    await queryRunner.query(`
      CREATE TABLE "fraud_checks" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "transaction_id" character varying NOT NULL,
        "user_id" character varying NOT NULL,
        "risk_score" integer NOT NULL,
        "result" "fraud_check_result_enum" NOT NULL,
        "checks" jsonb NOT NULL,
        "flags" text,
        "device_data" jsonb,
        "ml_model_version" character varying,
        "ml_prediction" numeric(5,4),
        "review_required" boolean NOT NULL DEFAULT false,
        "reviewed_by" character varying,
        "reviewed_at" TIMESTAMP,
        "review_notes" character varying,
        CONSTRAINT "PK_fraud_checks" PRIMARY KEY ("id")
      )
    `);

    // Create indexes
    await queryRunner.query(`
      CREATE INDEX "IDX_fraud_checks_transaction" ON "fraud_checks" ("transaction_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_fraud_checks_user_created" ON "fraud_checks" ("user_id", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_fraud_checks_user_created"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_fraud_checks_transaction"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "fraud_checks"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "fraud_check_result_enum"`);
  }
}
