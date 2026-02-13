import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateEmailOtpsTable1738800000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum types
    await queryRunner.query(`
      CREATE TYPE otp_purpose_enum AS ENUM ('email_verification', 'password_reset')
    `);
    await queryRunner.query(`
      CREATE TYPE otp_status_enum AS ENUM ('pending', 'verified', 'expired')
    `);

    await queryRunner.createTable(
      new Table({
        name: 'email_otps',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'email',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'otp',
            type: 'varchar',
            length: '6',
            isNullable: false,
          },
          {
            name: 'purpose',
            type: 'otp_purpose_enum',
            isNullable: false,
          },
          {
            name: 'status',
            type: 'otp_status_enum',
            default: "'pending'",
            isNullable: false,
          },
          {
            name: 'attempts',
            type: 'int',
            default: 0,
            isNullable: false,
          },
          {
            name: 'maxAttempts',
            type: 'int',
            default: 3,
            isNullable: false,
          },
          {
            name: 'expiresAt',
            type: 'timestamp',
            isNullable: false,
          },
          {
            name: 'tenantId',
            type: 'varchar',
            length: '50',
            isNullable: false,
          },
          {
            name: 'createdAt',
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
      'email_otps',
      new TableIndex({
        name: 'IDX_email_otps_email',
        columnNames: ['email'],
      }),
    );

    await queryRunner.createIndex(
      'email_otps',
      new TableIndex({
        name: 'IDX_email_otps_email_purpose_status',
        columnNames: ['email', 'purpose', 'status'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('email_otps');
    await queryRunner.query('DROP TYPE otp_purpose_enum');
    await queryRunner.query('DROP TYPE otp_status_enum');
  }
}
