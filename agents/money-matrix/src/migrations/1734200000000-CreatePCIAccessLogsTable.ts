import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * PCI DSS Requirement 10: Track and monitor all access to cardholder data
 * Create immutable audit log table for cardholder data access
 */
export class CreatePCIAccessLogsTable1734200000000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'pci_access_logs',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'tenant_id',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'user_id',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'user_email',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'data_type',
            type: 'varchar',
            isNullable: false,
            comment: 'Type of cardholder data accessed (PAN, CVV, TOKEN, etc.)',
          },
          {
            name: 'action',
            type: 'varchar',
            isNullable: false,
            comment: 'Action performed (VIEW, TOKENIZE, DETOKENIZE, MASK, PROCESS)',
          },
          {
            name: 'resource_id',
            type: 'varchar',
            isNullable: true,
            comment: 'Associated transaction/payment ID',
          },
          {
            name: 'masked_value',
            type: 'varchar',
            isNullable: true,
            comment: 'Masked version of accessed data for audit trail',
          },
          {
            name: 'ip_address',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'user_agent',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'request_id',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'metadata',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'access_granted',
            type: 'boolean',
            default: true,
          },
          {
            name: 'denial_reason',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'accessed_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
        ],
      }),
      true,
    );

    // Create indexes for efficient querying
    await queryRunner.createIndex(
      'pci_access_logs',
      new TableIndex({
        name: 'IDX_PCI_ACCESS_TENANT_TIME',
        columnNames: ['tenant_id', 'accessed_at'],
      }),
    );

    await queryRunner.createIndex(
      'pci_access_logs',
      new TableIndex({
        name: 'IDX_PCI_ACCESS_USER_TIME',
        columnNames: ['user_id', 'accessed_at'],
      }),
    );

    await queryRunner.createIndex(
      'pci_access_logs',
      new TableIndex({
        name: 'IDX_PCI_ACCESS_DATA_TYPE_TIME',
        columnNames: ['data_type', 'accessed_at'],
      }),
    );

    await queryRunner.createIndex(
      'pci_access_logs',
      new TableIndex({
        name: 'IDX_PCI_ACCESS_ACTION',
        columnNames: ['action'],
      }),
    );

    await queryRunner.createIndex(
      'pci_access_logs',
      new TableIndex({
        name: 'IDX_PCI_ACCESS_DENIED',
        columnNames: ['access_granted', 'accessed_at'],
      }),
    );

    // Add comment to table
    await queryRunner.query(`
      COMMENT ON TABLE pci_access_logs IS
      'PCI DSS Requirement 10: Immutable audit log for all cardholder data access.
      Records must be retained for at least 1 year and protected from tampering.';
    `);

    // Create function to prevent updates/deletes (tamper-evident)
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION prevent_pci_log_modification()
      RETURNS TRIGGER AS $$
      BEGIN
        RAISE EXCEPTION 'PCI access logs are immutable and cannot be modified or deleted';
        RETURN NULL;
      END;
      $$ LANGUAGE plpgsql;
    `);

    // Create triggers to prevent modifications
    await queryRunner.query(`
      CREATE TRIGGER prevent_pci_log_update
      BEFORE UPDATE ON pci_access_logs
      FOR EACH ROW EXECUTE FUNCTION prevent_pci_log_modification();
    `);

    await queryRunner.query(`
      CREATE TRIGGER prevent_pci_log_delete
      BEFORE DELETE ON pci_access_logs
      FOR EACH ROW EXECUTE FUNCTION prevent_pci_log_modification();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop triggers
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS prevent_pci_log_delete ON pci_access_logs;',
    );
    await queryRunner.query(
      'DROP TRIGGER IF EXISTS prevent_pci_log_update ON pci_access_logs;',
    );
    await queryRunner.query(
      'DROP FUNCTION IF EXISTS prevent_pci_log_modification();',
    );

    // Drop indexes
    await queryRunner.dropIndex('pci_access_logs', 'IDX_PCI_ACCESS_DENIED');
    await queryRunner.dropIndex('pci_access_logs', 'IDX_PCI_ACCESS_ACTION');
    await queryRunner.dropIndex(
      'pci_access_logs',
      'IDX_PCI_ACCESS_DATA_TYPE_TIME',
    );
    await queryRunner.dropIndex('pci_access_logs', 'IDX_PCI_ACCESS_USER_TIME');
    await queryRunner.dropIndex(
      'pci_access_logs',
      'IDX_PCI_ACCESS_TENANT_TIME',
    );

    // Drop table
    await queryRunner.dropTable('pci_access_logs');
  }
}
