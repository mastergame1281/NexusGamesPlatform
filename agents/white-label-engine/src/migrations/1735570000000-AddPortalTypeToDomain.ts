import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPortalTypeToDomain1735570000000 implements MigrationInterface {
  name = 'AddPortalTypeToDomain1735570000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create the portal_type enum
    await queryRunner.query(`
      CREATE TYPE "portal_type_enum" AS ENUM ('player', 'affiliate', 'admin')
    `);

    // Add the portal_type column with default value
    await queryRunner.query(`
      ALTER TABLE "tenant_domains"
      ADD COLUMN "portal_type" "portal_type_enum" NOT NULL DEFAULT 'player'
    `);

    // Create index for efficient lookups by tenant and portal type
    await queryRunner.query(`
      CREATE INDEX "IDX_tenant_domains_tenant_portal_type"
      ON "tenant_domains" ("tenant_id", "portal_type")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop the index
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_tenant_domains_tenant_portal_type"
    `);

    // Drop the column
    await queryRunner.query(`
      ALTER TABLE "tenant_domains" DROP COLUMN "portal_type"
    `);

    // Drop the enum type
    await queryRunner.query(`
      DROP TYPE IF EXISTS "portal_type_enum"
    `);
  }
}
