import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAccountNumberToPlayer1709500000000 implements MigrationInterface {
  name = 'AddAccountNumberToPlayer1709500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add account_number column
    await queryRunner.query(`
      ALTER TABLE "players"
      ADD COLUMN IF NOT EXISTS "account_number" VARCHAR(8) NULL
    `);

    // Create unique partial index on (account_number, tenant_id) where not null
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_players_account_number_tenant_id"
      ON "players" ("account_number", "tenant_id")
      WHERE "account_number" IS NOT NULL
    `);

    // Create non-unique index on account_number alone for fast lookups
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_players_account_number"
      ON "players" ("account_number")
      WHERE "account_number" IS NOT NULL
    `);

    // Backfill existing players with sequential Luhn-checked 8-digit account numbers
    // Format: 1XXXXXC where 1 is prefix, XXXXX is 5-digit sequential, C is Luhn check digit
    // We generate them in-database using a PL/pgSQL block grouped by tenant
    await queryRunner.query(`
      DO $$
      DECLARE
        r RECORD;
        seq_num INTEGER;
        base_str TEXT;
        digits INTEGER[];
        total INTEGER;
        i INTEGER;
        d INTEGER;
        check_digit INTEGER;
        account TEXT;
      BEGIN
        -- Process each player that has no account number, ordered by tenant + created_at
        FOR r IN
          SELECT id, tenant_id,
                 ROW_NUMBER() OVER (PARTITION BY tenant_id ORDER BY created_at, id) AS rn
          FROM players
          WHERE account_number IS NULL
        LOOP
          seq_num := r.rn;

          -- Build 7-char string: '1' + zero-padded 5-digit seq + placeholder '0'
          base_str := '1' || LPAD(seq_num::TEXT, 5, '0') || '0';

          -- Compute Luhn check digit over the first 7 digits
          digits := ARRAY[]::INTEGER[];
          FOR i IN 1..7 LOOP
            digits := digits || ARRAY[SUBSTRING(base_str, i, 1)::INTEGER];
          END LOOP;

          total := 0;
          FOR i IN 1..7 LOOP
            d := digits[i];
            -- Double every second digit from the right (positions 6, 4, 2 in 1-indexed 7-char string)
            IF (7 - i + 1) % 2 = 0 THEN
              d := d * 2;
              IF d > 9 THEN d := d - 9; END IF;
            END IF;
            total := total + d;
          END LOOP;

          check_digit := (10 - (total % 10)) % 10;
          account := SUBSTRING(base_str, 1, 7) || check_digit::TEXT;

          UPDATE players SET account_number = account WHERE id = r.id;
        END LOOP;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_players_account_number"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_players_account_number_tenant_id"`);
    await queryRunner.query(`ALTER TABLE "players" DROP COLUMN IF EXISTS "account_number"`);
  }
}
