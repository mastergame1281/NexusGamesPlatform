import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCircuitBreakerStates1734821000000 implements MigrationInterface {
  name = 'AddCircuitBreakerStates1734821000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum type for circuit state
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE circuit_state AS ENUM ('closed', 'open', 'half_open');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // Create circuit_breaker_states table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "circuit_breaker_states" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        "updated_at" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "isActive" BOOLEAN DEFAULT true,
        "provider_id" VARCHAR(255) NOT NULL,
        "state" circuit_state DEFAULT 'closed',
        "failure_count" INT DEFAULT 0,
        "success_count" INT DEFAULT 0,
        "half_open_success_count" INT DEFAULT 0,
        "last_failure_at" TIMESTAMP WITH TIME ZONE,
        "last_success_at" TIMESTAMP WITH TIME ZONE,
        "opened_at" TIMESTAMP WITH TIME ZONE,
        "half_opened_at" TIMESTAMP WITH TIME ZONE,
        "closed_at" TIMESTAMP WITH TIME ZONE,
        "next_retry_at" TIMESTAMP WITH TIME ZONE,
        "failure_threshold" INT DEFAULT 5,
        "success_threshold" INT DEFAULT 3,
        "timeout_ms" INT DEFAULT 30000,
        "half_open_max_requests" INT DEFAULT 3,
        "last_error_code" VARCHAR(255),
        "last_error_message" TEXT,
        "stateHistory" JSONB,
        "metadata" JSONB,
        CONSTRAINT "UQ_circuit_breaker_provider_id" UNIQUE ("provider_id")
      );
    `);

    // Create index
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_circuit_breaker_provider_id" ON "circuit_breaker_states" ("provider_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_circuit_breaker_provider_id";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "circuit_breaker_states";`);
    await queryRunner.query(`DROP TYPE IF EXISTS circuit_state;`);
  }
}
