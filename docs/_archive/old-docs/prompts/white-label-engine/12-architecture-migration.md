# Migration/Refactoring Design Prompt - White-Label-Engine

## Purpose
Plan database migrations and code refactoring safely.

## Prompt Template

```
Design migration plan for white-label-engine:

Current: [describe current state]
Target: [describe target state]

Example scenarios:
- Add new field to Tenant entity
- Split TenantConfig into separate tables
- Add new provisioning step
- Migrate from shared schema to schema-per-tenant

Provide:
1. **Migration strategy**
   - Blue-green deployment steps
   - Rollback plan

2. **Database migration**
   - TypeORM migration file
   - Data transformation queries
   - Index changes

3. **Code changes**
   - Files to modify
   - Backward compatibility during transition
   - Feature flags if needed

4. **Testing plan**
   - Pre-migration validation
   - Post-migration verification
   - Performance comparison

5. **Risk assessment**
   - Downtime requirements
   - Data loss risks
   - Rollback complexity
```

## TypeORM Migration Template
```typescript
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFieldToTenant1234567890 implements MigrationInterface {
  name = 'AddFieldToTenant1234567890';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "tenants"
      ADD COLUMN "new_field" VARCHAR(255) DEFAULT NULL
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_tenants_new_field"
      ON "tenants" ("new_field")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX "IDX_tenants_new_field"
    `);

    await queryRunner.query(`
      ALTER TABLE "tenants"
      DROP COLUMN "new_field"
    `);
  }
}
```

## Migration Checklist
- [ ] Backup database before migration
- [ ] Test migration on staging
- [ ] Verify rollback works
- [ ] Update entity files
- [ ] Update DTOs if needed
- [ ] Update service methods
- [ ] Add/update tests
- [ ] Document changes
