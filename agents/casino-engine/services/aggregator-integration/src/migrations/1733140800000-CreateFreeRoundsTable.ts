import { MigrationInterface, QueryRunner, Table, TableIndex, TableCheck } from 'typeorm';

export class CreateFreeRoundsTable1733140800000 implements MigrationInterface {
  name = 'CreateFreeRoundsTable1733140800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum type for status
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE free_round_status AS ENUM ('PENDING', 'ACTIVE', 'USED', 'EXPIRED', 'CANCELLED');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // Create the free_rounds table
    await queryRunner.createTable(
      new Table({
        name: 'free_rounds',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'gen_random_uuid()',
          },
          {
            name: 'tenant_id',
            type: 'uuid',
            isNullable: false,
          },
          {
            name: 'player_id',
            type: 'uuid',
            isNullable: false,
          },
          {
            name: 'player_username',
            type: 'varchar',
            length: '100',
            isNullable: true,
          },
          {
            name: 'game_id',
            type: 'varchar',
            length: '100',
            isNullable: false,
          },
          {
            name: 'game_name',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'provider_code',
            type: 'varchar',
            length: '50',
            isNullable: false,
          },
          {
            name: 'rounds',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'used_rounds',
            type: 'int',
            default: 0,
          },
          {
            name: 'bet_level',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'bet_amount',
            type: 'decimal',
            precision: 18,
            scale: 2,
            isNullable: false,
          },
          {
            name: 'currency',
            type: 'varchar',
            length: '3',
            isNullable: false,
          },
          {
            name: 'status',
            type: 'free_round_status',
            default: "'PENDING'",
          },
          {
            name: 'valid_from',
            type: 'timestamp',
            isNullable: false,
          },
          {
            name: 'valid_until',
            type: 'timestamp',
            isNullable: false,
          },
          {
            name: 'created_by',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'notes',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'gsc_reference_id',
            type: 'varchar',
            length: '100',
            isNullable: true,
          },
          {
            name: 'metadata',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'created_at',
            type: 'timestamp',
            default: 'NOW()',
          },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'NOW()',
          },
          {
            name: 'cancelled_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'cancelled_by',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'cancellation_reason',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
        ],
      }),
      true,
    );

    // Create indexes
    await queryRunner.createIndex(
      'free_rounds',
      new TableIndex({
        name: 'idx_free_rounds_player_status',
        columnNames: ['player_id', 'status'],
      }),
    );

    await queryRunner.createIndex(
      'free_rounds',
      new TableIndex({
        name: 'idx_free_rounds_game_status',
        columnNames: ['game_id', 'status'],
      }),
    );

    await queryRunner.createIndex(
      'free_rounds',
      new TableIndex({
        name: 'idx_free_rounds_tenant',
        columnNames: ['tenant_id'],
      }),
    );

    await queryRunner.createIndex(
      'free_rounds',
      new TableIndex({
        name: 'idx_free_rounds_expiry',
        columnNames: ['valid_until'],
        where: "status = 'ACTIVE'",
      }),
    );

    await queryRunner.createIndex(
      'free_rounds',
      new TableIndex({
        name: 'idx_free_rounds_gsc_ref',
        columnNames: ['gsc_reference_id'],
        where: 'gsc_reference_id IS NOT NULL',
      }),
    );

    // Add check constraints
    await queryRunner.query(`
      ALTER TABLE free_rounds
      ADD CONSTRAINT chk_free_rounds_used_rounds
      CHECK (used_rounds <= rounds);
    `);

    await queryRunner.query(`
      ALTER TABLE free_rounds
      ADD CONSTRAINT chk_free_rounds_valid_dates
      CHECK (valid_from < valid_until);
    `);

    await queryRunner.query(`
      ALTER TABLE free_rounds
      ADD CONSTRAINT chk_free_rounds_positive_rounds
      CHECK (rounds > 0);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop check constraints
    await queryRunner.query('ALTER TABLE free_rounds DROP CONSTRAINT IF EXISTS chk_free_rounds_used_rounds');
    await queryRunner.query('ALTER TABLE free_rounds DROP CONSTRAINT IF EXISTS chk_free_rounds_valid_dates');
    await queryRunner.query('ALTER TABLE free_rounds DROP CONSTRAINT IF EXISTS chk_free_rounds_positive_rounds');

    // Drop indexes
    await queryRunner.dropIndex('free_rounds', 'idx_free_rounds_player_status');
    await queryRunner.dropIndex('free_rounds', 'idx_free_rounds_game_status');
    await queryRunner.dropIndex('free_rounds', 'idx_free_rounds_tenant');
    await queryRunner.dropIndex('free_rounds', 'idx_free_rounds_expiry');
    await queryRunner.dropIndex('free_rounds', 'idx_free_rounds_gsc_ref');

    // Drop table
    await queryRunner.dropTable('free_rounds');

    // Drop enum type
    await queryRunner.query('DROP TYPE IF EXISTS free_round_status');
  }
}
