import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from 'typeorm';

export class AddTenantIdToGscPlayerMappings1738368000000 implements MigrationInterface {
  name = 'AddTenantIdToGscPlayerMappings1738368000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if column already exists
    const table = await queryRunner.getTable('gsc_player_mappings');
    const hasColumn = table?.columns.find(col => col.name === 'tenant_id');

    if (!hasColumn) {
      // Add tenant_id column
      await queryRunner.addColumn(
        'gsc_player_mappings',
        new TableColumn({
          name: 'tenant_id',
          type: 'uuid',
          isNullable: true,
        }),
      );

      // Add index on tenant_id
      await queryRunner.createIndex(
        'gsc_player_mappings',
        new TableIndex({
          name: 'idx_gsc_player_mappings_tenant_id',
          columnNames: ['tenant_id'],
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop index first
    await queryRunner.dropIndex('gsc_player_mappings', 'idx_gsc_player_mappings_tenant_id');

    // Drop column
    await queryRunner.dropColumn('gsc_player_mappings', 'tenant_id');
  }
}
