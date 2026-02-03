import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddBonusColumnsToGscTransactions1738368100000 implements MigrationInterface {
  name = 'AddBonusColumnsToGscTransactions1738368100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('gsc_transactions');

    // Add bonus_deducted column if it doesn't exist
    const hasBonusDeducted = table?.columns.find(col => col.name === 'bonus_deducted');
    if (!hasBonusDeducted) {
      await queryRunner.addColumn(
        'gsc_transactions',
        new TableColumn({
          name: 'bonus_deducted',
          type: 'decimal',
          precision: 18,
          scale: 4,
          isNullable: true,
        }),
      );
    }

    // Add player_bonus_id column if it doesn't exist
    const hasPlayerBonusId = table?.columns.find(col => col.name === 'player_bonus_id');
    if (!hasPlayerBonusId) {
      await queryRunner.addColumn(
        'gsc_transactions',
        new TableColumn({
          name: 'player_bonus_id',
          type: 'uuid',
          isNullable: true,
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('gsc_transactions');

    if (table?.columns.find(col => col.name === 'bonus_deducted')) {
      await queryRunner.dropColumn('gsc_transactions', 'bonus_deducted');
    }

    if (table?.columns.find(col => col.name === 'player_bonus_id')) {
      await queryRunner.dropColumn('gsc_transactions', 'player_bonus_id');
    }
  }
}
