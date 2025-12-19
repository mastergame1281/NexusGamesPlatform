import { MigrationInterface, QueryRunner } from 'typeorm';

export class MakePlayerBonusIdNullable1734190000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Make playerBonusId nullable to handle edge cases
    await queryRunner.query(`
      ALTER TABLE "wagering_transactions" 
      ALTER COLUMN "playerBonusId" DROP NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Revert to NOT NULL (only if no null values exist)
    await queryRunner.query(`
      ALTER TABLE "wagering_transactions" 
      ALTER COLUMN "playerBonusId" SET NOT NULL
    `);
  }
}
