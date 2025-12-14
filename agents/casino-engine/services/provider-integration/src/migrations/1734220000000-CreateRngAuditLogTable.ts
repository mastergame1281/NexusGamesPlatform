import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Migration: Create RNG Audit Log Table
 * GLI-19 §3 Compliance - Audit trail for all RNG operations
 */
export class CreateRngAuditLogTable1734220000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'rng_audit_log',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'operation_type',
            type: 'varchar',
            length: '100',
            isNullable: false,
          },
          {
            name: 'request_params',
            type: 'jsonb',
            isNullable: false,
          },
          {
            name: 'result_hash',
            type: 'varchar',
            length: '64',
            isNullable: false,
          },
          {
            name: 'entropy_source',
            type: 'varchar',
            length: '50',
            isNullable: false,
          },
          {
            name: 'seed_version',
            type: 'varchar',
            length: '100',
            isNullable: true,
          },
          {
            name: 'execution_time_ms',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'user_id',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'session_id',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'tenant_id',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'created_at',
            type: 'timestamp',
            default: 'now()',
            isNullable: false,
          },
        ],
      }),
      true,
    );

    // Create indexes for performance
    await queryRunner.createIndex(
      'rng_audit_log',
      new TableIndex({
        name: 'IDX_rng_audit_log_created_at',
        columnNames: ['created_at'],
      }),
    );

    await queryRunner.createIndex(
      'rng_audit_log',
      new TableIndex({
        name: 'IDX_rng_audit_log_operation_type',
        columnNames: ['operation_type'],
      }),
    );

    await queryRunner.createIndex(
      'rng_audit_log',
      new TableIndex({
        name: 'IDX_rng_audit_log_tenant_id',
        columnNames: ['tenant_id'],
      }),
    );

    await queryRunner.createIndex(
      'rng_audit_log',
      new TableIndex({
        name: 'IDX_rng_audit_log_user_id',
        columnNames: ['user_id'],
      }),
    );

    await queryRunner.createIndex(
      'rng_audit_log',
      new TableIndex({
        name: 'IDX_rng_audit_log_session_id',
        columnNames: ['session_id'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('rng_audit_log', true);
  }
}
