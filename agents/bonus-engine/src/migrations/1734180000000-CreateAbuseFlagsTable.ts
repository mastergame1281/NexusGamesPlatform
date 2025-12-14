import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateAbuseFlagsTable1734180000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'abuse_flags',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'tenantId',
            type: 'varchar',
            length: '50',
            isNullable: false,
          },
          {
            name: 'playerId',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'eventType',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'status',
            type: 'varchar',
            default: "'PENDING'",
            isNullable: false,
          },
          {
            name: 'severity',
            type: 'varchar',
            default: "'MEDIUM'",
            isNullable: false,
          },
          {
            name: 'reason',
            type: 'text',
            isNullable: false,
          },
          {
            name: 'evidence',
            type: 'jsonb',
            isNullable: false,
          },
          {
            name: 'riskScore',
            type: 'decimal',
            precision: 5,
            scale: 2,
            default: 0,
            isNullable: false,
          },
          {
            name: 'bonusId',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'playerBonusId',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'reviewedBy',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'reviewedAt',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'reviewNotes',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'resolutionAction',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'metadata',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
          {
            name: 'updatedAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
        ],
      }),
      true,
    );

    // Create indexes
    await queryRunner.createIndex(
      'abuse_flags',
      new TableIndex({
        name: 'idx_abuse_flag_tenant',
        columnNames: ['tenantId'],
      }),
    );

    await queryRunner.createIndex(
      'abuse_flags',
      new TableIndex({
        name: 'idx_abuse_flag_tenant_player',
        columnNames: ['tenantId', 'playerId'],
      }),
    );

    await queryRunner.createIndex(
      'abuse_flags',
      new TableIndex({
        name: 'idx_abuse_flag_status',
        columnNames: ['status'],
      }),
    );

    await queryRunner.createIndex(
      'abuse_flags',
      new TableIndex({
        name: 'idx_abuse_flag_severity',
        columnNames: ['severity'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('abuse_flags');
  }
}
