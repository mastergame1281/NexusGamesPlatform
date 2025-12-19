import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateUsersTable1734851900000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Enable UUID extension if not already enabled
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');

    await queryRunner.createTable(
      new Table({
        name: 'users',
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
            name: 'username',
            type: 'varchar',
            length: '100',
            isNullable: true,
          },
          {
            name: 'passwordHash',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'type',
            type: 'enum',
            enum: ['player', 'affiliate', 'admin', 'service'],
            default: "'player'",
            isNullable: false,
          },
          {
            name: 'status',
            type: 'enum',
            enum: ['active', 'inactive', 'suspended', 'banned'],
            default: "'active'",
            isNullable: false,
          },
          {
            name: 'tenantId',
            type: 'varchar',
            length: '50',
            default: "'default'",
            isNullable: false,
          },
          {
            name: 'roles',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'metadata',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'emailVerified',
            type: 'boolean',
            default: false,
            isNullable: false,
          },
          {
            name: 'emailVerifiedAt',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'mfaEnabled',
            type: 'boolean',
            default: false,
            isNullable: false,
          },
          {
            name: 'mfaSecret',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'lastLoginAt',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'lastLoginIp',
            type: 'varchar',
            length: '45',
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
            onUpdate: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
        ],
      }),
      true,
    );

    // Create unique compound index on email + tenantId
    await queryRunner.createIndex(
      'users',
      new TableIndex({
        name: 'IDX_users_email_tenantId',
        columnNames: ['email', 'tenantId'],
        isUnique: true,
      }),
    );

    // Create unique compound index on username + tenantId
    await queryRunner.createIndex(
      'users',
      new TableIndex({
        name: 'IDX_users_username_tenantId',
        columnNames: ['username', 'tenantId'],
        isUnique: true,
      }),
    );

    // Create index on email for fast lookups
    await queryRunner.createIndex(
      'users',
      new TableIndex({
        name: 'IDX_users_email',
        columnNames: ['email'],
      }),
    );

    // Create index on username for fast lookups
    await queryRunner.createIndex(
      'users',
      new TableIndex({
        name: 'IDX_users_username',
        columnNames: ['username'],
      }),
    );

    // Create index on tenantId for tenant isolation
    await queryRunner.createIndex(
      'users',
      new TableIndex({
        name: 'IDX_users_tenantId',
        columnNames: ['tenantId'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('users');
  }
}
