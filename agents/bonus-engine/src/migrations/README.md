# Database Migrations

## Migration Strategy

This project uses TypeORM migrations for database schema management.

### Development Environment
- Uses `synchronize: true` to automatically sync schema changes
- Fast iteration without manual migration generation
- Safe for local development only

### Production Environment
- Uses `synchronize: false` to prevent automatic schema changes
- Requires explicit migrations to be run
- Ensures controlled, versioned schema updates

## Usage

### Generate a new migration
After making changes to entities, generate a migration:
```bash
npm run migration:generate
```

### Run pending migrations
Apply all pending migrations to the database:
```bash
npm run migration:run
```

### Revert last migration
Rollback the most recent migration:
```bash
npm run migration:revert
```

### Sync schema (development only)
Force synchronize the schema with entities:
```bash
npm run schema:sync
```

## Production Deployment

Before deploying to production:
1. Ensure `NODE_ENV=production` is set
2. Generate migration for any entity changes
3. Test migrations in staging environment
4. Run migrations during deployment process
5. Verify schema matches expected state

## Notes

- Migrations are stored in `src/migrations/`
- Migration files are automatically named with timestamp
- Never edit migration files after they've been committed
- Always test migrations on a backup before running in production
