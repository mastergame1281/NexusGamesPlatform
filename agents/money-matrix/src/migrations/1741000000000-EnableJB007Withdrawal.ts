import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnableJB007Withdrawal1741000000000 implements MigrationInterface {
  name = 'EnableJB007Withdrawal1741000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "payment_providers"
      SET "supports_withdrawal" = true,
          "name" = 'JB007Cloud',
          "updated_at" = NOW()
      WHERE "code" = 'jb007';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "payment_providers"
      SET "supports_withdrawal" = false,
          "name" = 'JB007',
          "updated_at" = NOW()
      WHERE "code" = 'jb007';
    `);
  }
}
