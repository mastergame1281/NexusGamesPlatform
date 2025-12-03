import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateCatalogJobsTable1733141600000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum types
    await queryRunner.query(`
      CREATE TYPE catalog_job_status_enum AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');
    `);

    await queryRunner.query(`
      CREATE TYPE catalog_job_type_enum AS ENUM ('FULL_SYNC', 'PROVIDER_SYNC', 'GAME_UPDATE');
    `);

    // Create catalog_jobs table
    await queryRunner.createTable(
      new Table({
        name: 'catalog_jobs',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'uuid_generate_v4()',
          },
          {
            name: 'type',
            type: 'catalog_job_type_enum',
          },
          {
            name: 'status',
            type: 'catalog_job_status_enum',
            default: "'PENDING'",
          },
          {
            name: 'provider_code',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'initiated_by',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'total_items',
            type: 'int',
            default: 0,
          },
          {
            name: 'processed_items',
            type: 'int',
            default: 0,
          },
          {
            name: 'created_items',
            type: 'int',
            default: 0,
          },
          {
            name: 'updated_items',
            type: 'int',
            default: 0,
          },
          {
            name: 'skipped_items',
            type: 'int',
            default: 0,
          },
          {
            name: 'failed_items',
            type: 'int',
            default: 0,
          },
          {
            name: 'result',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'error',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'bull_job_id',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'started_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'completed_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'created_at',
            type: 'timestamp',
            default: 'now()',
          },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'now()',
          },
        ],
      }),
      true,
    );

    // Create indexes
    await queryRunner.createIndex(
      'catalog_jobs',
      new TableIndex({
        name: 'IDX_catalog_jobs_status_created',
        columnNames: ['status', 'created_at'],
      }),
    );

    await queryRunner.createIndex(
      'catalog_jobs',
      new TableIndex({
        name: 'IDX_catalog_jobs_type',
        columnNames: ['type'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('catalog_jobs');
    await queryRunner.query('DROP TYPE catalog_job_status_enum');
    await queryRunner.query('DROP TYPE catalog_job_type_enum');
  }
}
