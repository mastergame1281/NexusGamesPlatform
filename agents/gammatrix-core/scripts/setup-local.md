# Local Development Setup

## Prerequisites

### 1. Install PostgreSQL
```bash
# Windows (with Chocolatey)
choco install postgresql

# Or download from https://www.postgresql.org/download/windows/
```

### 2. Create Database
```bash
# Using psql
psql -U postgres

# Then run:
CREATE DATABASE gammatrix;
\q
```

Or run the SQL file:
```bash
psql -U postgres -f scripts/setup-db.sql
```

### 3. Install Redis (Optional)
```bash
# Windows (with Chocolatey)
choco install redis-64

# Or use Docker
docker run -d -p 6379:6379 redis:7-alpine
```

### 4. Install Kafka (Optional)
```bash
# Use Docker Compose for Kafka
docker-compose up -d zookeeper kafka
```

## Quick Start (Without External Services)

For development without PostgreSQL/Redis/Kafka:

1. Update `.env`:
```env
# Use in-memory/mock services for development
DB_SYNC=true
DB_LOGGING=true
```

2. Run:
```bash
npm run start:dev
```

## Database Migration

```bash
# Generate migration
npm run migration:generate -- -n InitialSchema

# Run migrations
npm run migration:run

# Revert migration
npm run migration:revert
```

## Troubleshooting

### Database Connection Error
- Ensure PostgreSQL is running: `pg_ctl status`
- Check credentials in `.env`
- Verify database exists: `psql -U postgres -l`

### Redis Connection Error
- Check if Redis is running: `redis-cli ping`
- Should return `PONG`

### Kafka Connection Error
- Kafka is optional for development
- Can be disabled by not using event publishers
