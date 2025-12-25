# Local Development Guide

## Overview

NexusGames Platform can be run locally using Docker Compose for rapid development and testing. Each microservice has its own `docker-compose.yml` for isolated development, and there's a unified compose file for full-stack local development.

## Prerequisites

```bash
# Required tools
- Docker Desktop (v24+) or Docker Engine + Docker Compose
- Node.js v20.x (for local development without Docker)
- PostgreSQL 14+ (if running outside Docker)
- Redis 7+
- Git

# Install Docker Desktop
# Windows: https://docs.docker.com/desktop/install/windows-install/
# Mac: https://docs.docker.com/desktop/install/mac-install/
# Linux: https://docs.docker.com/desktop/install/linux-install/

# Verify installations
docker --version
docker-compose --version
node --version
npm --version
```

## Quick Start (Full Stack)

### Option 1: Unified Docker Compose (Recommended)

Use the optimized compose file that runs all services together with shared infrastructure:

```bash
# Clone repository
git clone https://github.com/nexusgames/NexusGamesPlatform.git
cd NexusGamesPlatform

# Start infrastructure and all services
docker-compose -f infrastructure/local/docker-compose.optimized.yml up -d

# View logs
docker-compose -f infrastructure/local/docker-compose.optimized.yml logs -f

# Stop all services
docker-compose -f infrastructure/local/docker-compose.optimized.yml down
```

**Services Started:**
- Redis (port 6379)
- Kafka (port 9092) with KRaft mode (no Zookeeper needed)
- Kafka UI (port 8080)
- API Gateway (ports 3000, 4000)
- GamMatrix Core (port 8001)
- Casino Engine (port 8002)
- Odds Matrix (port 8003)
- Bonus Engine (port 8004)
- Money Matrix (port 8005)

**Note:** PostgreSQL is expected to run locally on `host.docker.internal:5432` (see Database Setup below).

### Option 2: Individual Services

Run each service independently for focused development:

```bash
# Bonus Engine
cd agents/bonus-engine
docker-compose up -d

# Casino Engine (Aggregator Integration)
cd agents/casino-engine
docker-compose up -d

# Money Matrix
cd agents/money-matrix
docker-compose up -d

# GamMatrix Core
cd agents/gammatrix-core
docker-compose up -d
```

Each service will start with its own PostgreSQL, Redis, and Kafka containers.

## Database Setup

### PostgreSQL Local Installation

**Windows (using Chocolatey):**
```powershell
choco install postgresql14
```

**Mac (using Homebrew):**
```bash
brew install postgresql@14
brew services start postgresql@14
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt update
sudo apt install postgresql-14 postgresql-contrib-14
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

### Create Databases

```bash
# Connect as postgres user
psql -U postgres

# Create databases for each service
CREATE DATABASE gammatrix;
CREATE DATABASE casino;
CREATE DATABASE bonus;
CREATE DATABASE money;
CREATE DATABASE partner;
CREATE DATABASE odds;
CREATE DATABASE datahub;
CREATE DATABASE compliance;
CREATE DATABASE analytics;
CREATE DATABASE whitelabel;
CREATE DATABASE kong;

# Create application user
CREATE USER nexus_dev WITH PASSWORD 'dev_password_123';

# Grant privileges
GRANT ALL PRIVILEGES ON DATABASE gammatrix TO nexus_dev;
GRANT ALL PRIVILEGES ON DATABASE casino TO nexus_dev;
GRANT ALL PRIVILEGES ON DATABASE bonus TO nexus_dev;
GRANT ALL PRIVILEGES ON DATABASE money TO nexus_dev;
GRANT ALL PRIVILEGES ON DATABASE partner TO nexus_dev;
GRANT ALL PRIVILEGES ON DATABASE odds TO nexus_dev;
GRANT ALL PRIVILEGES ON DATABASE datahub TO nexus_dev;
GRANT ALL PRIVILEGES ON DATABASE compliance TO nexus_dev;
GRANT ALL PRIVILEGES ON DATABASE analytics TO nexus_dev;
GRANT ALL PRIVILEGES ON DATABASE whitelabel TO nexus_dev;
GRANT ALL PRIVILEGES ON DATABASE kong TO nexus_dev;

# Exit psql
\q
```

### Alternative: PostgreSQL in Docker

If you prefer PostgreSQL in Docker:

```bash
docker run -d \
  --name nexus-postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -p 5432:5432 \
  -v nexus_postgres_data:/var/lib/postgresql/data \
  postgres:14-alpine

# Create databases
docker exec -it nexus-postgres psql -U postgres -c "CREATE DATABASE gammatrix;"
docker exec -it nexus-postgres psql -U postgres -c "CREATE DATABASE casino;"
docker exec -it nexus-postgres psql -U postgres -c "CREATE DATABASE bonus;"
docker exec -it nexus-postgres psql -U postgres -c "CREATE DATABASE money;"
```

## Environment Variables

Each service requires environment variables. Copy `.env.example` to `.env` and configure:

### GamMatrix Core

```bash
cd agents/gammatrix-core
cp .env.example .env

# Edit .env file
nano .env
```

**Key Variables:**
```bash
# Application
NODE_ENV=development
PORT=3000
APP_NAME=gammatrix-core

# Database (local PostgreSQL)
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=gammatrix
DB_SYNC=true  # Auto-sync schema in development
DB_LOGGING=true

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Kafka
KAFKA_BROKERS=localhost:9092
KAFKA_CLIENT_ID=gammatrix-core
KAFKA_GROUP_ID=gammatrix-group

# JWT
JWT_SECRET=dev-jwt-secret-change-in-production
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=dev-refresh-secret-change-in-production
JWT_REFRESH_EXPIRES_IN=7d

# API
API_PREFIX=api/v1
API_RATE_LIMIT=100
API_RATE_TTL=60

# Encryption
ENCRYPTION_KEY=dev-encryption-key-32-chars-min
SALT_ROUNDS=10

# Logging
LOG_LEVEL=debug

# GAMSTOP (use mock for testing)
GAMSTOP_USE_MOCK=true
GAMSTOP_FAIL_MODE=open
```

### Casino Engine

```bash
cd agents/casino-engine
cp .env.example .env
```

**Key Variables:**
```bash
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/casino_engine

# Redis
REDIS_URL=redis://localhost:6380

# Service URLs (for local development)
GAME_CATALOG_URL=http://localhost:3001
PROVIDER_SERVICE_URL=http://localhost:3002
LOBBY_SERVICE_URL=http://localhost:3003
SESSION_SERVICE_URL=http://localhost:3004
FREE_ROUNDS_URL=http://localhost:3005
CONTENT_SERVICE_URL=http://localhost:3006

# S3/MinIO (for game assets)
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
S3_BUCKET=casino-assets
S3_REGION=us-east-1

# Provider API Keys (get from providers)
PRAGMATIC_API_ENDPOINT=https://api.pragmaticplay.net
PRAGMATIC_API_KEY=your_key_here

EVOLUTION_API_ENDPOINT=https://api.evolution.com
EVOLUTION_API_KEY=your_key_here
```

### Bonus Engine

```bash
cd agents/bonus-engine
cp .env.example .env
```

**Key Variables:**
```bash
NODE_ENV=development
PORT=8004
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=bonus_engine
REDIS_HOST=localhost
REDIS_PORT=6379
KAFKA_BROKER=localhost:9092
```

### Money Matrix

```bash
cd agents/money-matrix
cp .env.example .env
```

**Key Variables:**
```bash
NODE_ENV=development
PORT=8005
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/money
REDIS_URL=redis://localhost:6379
KAFKA_BROKERS=localhost:9092

# Encryption for PCI compliance
PCI_ENCRYPTION_KEY=your-pci-encryption-key-min-32-chars
ENCRYPTION_MASTER_KEY=your-master-key-min-32-chars

# Payment Provider API Keys
STRIPE_SECRET_KEY=sk_test_...
PAYPAL_CLIENT_ID=...
PAYPAL_CLIENT_SECRET=...
```

## Running Services Locally (Without Docker)

For development with hot-reload:

### GamMatrix Core

```bash
cd agents/gammatrix-core

# Install dependencies
npm install

# Run migrations
npm run migration:run

# Start in development mode (hot-reload)
npm run start:dev

# Or in debug mode
npm run start:debug

# Run tests
npm test
npm run test:e2e
npm run test:cov
```

**Available Scripts:**
```json
"start": "nest start",
"start:dev": "nest start --watch",
"start:debug": "nest start --debug --watch",
"start:prod": "node dist/main",
"build": "nest build",
"test": "jest",
"test:watch": "jest --watch",
"test:cov": "jest --coverage",
"test:e2e": "jest --config ./test/jest-e2e.json",
"migration:generate": "typeorm migration:generate",
"migration:run": "typeorm migration:run",
"migration:revert": "typeorm migration:revert"
```

### Bonus Engine

```bash
cd agents/bonus-engine
npm install
npm run start:dev
```

### Casino Engine Services

Each casino microservice can be run independently:

```bash
# Aggregator Integration
cd agents/casino-engine/services/aggregator-integration
npm install
npm run start:dev

# Game Catalog
cd agents/casino-engine/services/game-catalog
npm install
npm run start:dev

# Session Service
cd agents/casino-engine/services/session-service
npm install
npm run start:dev
```

### Money Matrix

```bash
cd agents/money-matrix
npm install
npm run migration:run  # Run database migrations
npm run start:dev
```

## Infrastructure Services

### Redis

**Docker:**
```bash
docker run -d \
  --name nexus-redis \
  -p 6379:6379 \
  redis:7-alpine
```

**Mac (Homebrew):**
```bash
brew install redis
brew services start redis
```

**Linux:**
```bash
sudo apt install redis-server
sudo systemctl start redis
```

### Kafka

**Docker (KRaft mode - no Zookeeper):**
```bash
docker run -d \
  --name nexus-kafka \
  -p 9092:9092 \
  -e KAFKA_NODE_ID=1 \
  -e KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT,EXTERNAL:PLAINTEXT \
  -e KAFKA_ADVERTISED_LISTENERS=PLAINTEXT://kafka:29092,EXTERNAL://localhost:9092 \
  -e KAFKA_PROCESS_ROLES=broker,controller \
  -e KAFKA_CONTROLLER_QUORUM_VOTERS=1@kafka:29093 \
  -e KAFKA_LISTENERS=PLAINTEXT://0.0.0.0:29092,CONTROLLER://0.0.0.0:29093,EXTERNAL://0.0.0.0:9092 \
  -e KAFKA_INTER_BROKER_LISTENER_NAME=PLAINTEXT \
  -e KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER \
  -e CLUSTER_ID=NexusKafka \
  -e KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1 \
  confluentinc/cp-kafka:7.5.0
```

**Kafka UI (optional):**
```bash
docker run -d \
  --name kafka-ui \
  -p 8080:8080 \
  -e KAFKA_CLUSTERS_0_NAME=nexus \
  -e KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS=host.docker.internal:9092 \
  provectuslabs/kafka-ui:latest
```

Access Kafka UI at http://localhost:8080

### MinIO (S3-compatible storage for casino assets)

```bash
docker run -d \
  --name nexus-minio \
  -p 9000:9000 \
  -p 9001:9001 \
  -e MINIO_ROOT_USER=minioadmin \
  -e MINIO_ROOT_PASSWORD=minioadmin \
  minio/minio server /data --console-address ":9001"

# Create bucket
docker exec nexus-minio mc mb /data/casino-assets
```

Access MinIO Console at http://localhost:9001

## Service Ports

| Service | Port | URL |
|---------|------|-----|
| API Gateway | 3000, 4000 | http://localhost:3000 |
| GamMatrix Core | 8001 | http://localhost:8001 |
| Casino Engine | 8002 | http://localhost:8002 |
| Odds Matrix | 8003 | http://localhost:8003 |
| Bonus Engine | 8004 | http://localhost:8004 |
| Money Matrix | 8005 | http://localhost:8005 |
| Game Catalog | 3001 | http://localhost:3001 |
| Provider Integration | 3002 | http://localhost:3002 |
| Lobby Service | 3003 | http://localhost:3003 |
| Session Service | 3004 | http://localhost:3004 |
| Free Rounds | 3005 | http://localhost:3005 |
| Content Service | 3006 | http://localhost:3006 |
| PostgreSQL | 5432 | - |
| Redis | 6379 | - |
| Kafka | 9092 | - |
| Kafka UI | 8080 | http://localhost:8080 |
| MinIO | 9000, 9001 | http://localhost:9001 |

## Docker Compose Service Details

### Bonus Engine Compose File

**File:** `agents/bonus-engine/docker-compose.yml`

```yaml
services:
  bonus-engine:
    build: .
    ports: ["8004:8004"]
    depends_on: [postgres, redis, kafka]
    volumes: ["./src:/app/src"]  # Hot-reload
    networks: [nexusgames]

  postgres:
    image: postgres:15-alpine
    ports: ["5436:5432"]
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: bonus_engine

  redis:
    image: redis:7-alpine
    ports: ["6383:6379"]

  kafka:
    image: confluentinc/cp-kafka:7.5.0
    ports: ["9095:9092"]
    depends_on: [zookeeper]

  zookeeper:
    image: confluentinc/cp-zookeeper:7.5.0
```

### Optimized Compose File

**File:** `infrastructure/local/docker-compose.optimized.yml`

- Shared infrastructure (Redis, Kafka)
- All microservices
- Uses local PostgreSQL on host (via `host.docker.internal`)
- Hot-reload enabled with volume mounts

## Development Workflow

### 1. Start Infrastructure

```bash
# Option A: Use optimized compose
docker-compose -f infrastructure/local/docker-compose.optimized.yml up -d redis kafka kafka-ui

# Option B: Individual containers
docker run -d --name nexus-redis -p 6379:6379 redis:7-alpine
docker run -d --name nexus-kafka -p 9092:9092 <kafka-config>
```

### 2. Setup Local Database

```bash
# Install PostgreSQL locally
brew install postgresql@14  # Mac
choco install postgresql14  # Windows

# Create databases
psql -U postgres -f infrastructure/sql/create_databases.sql
```

### 3. Run Services

```bash
# Terminal 1: GamMatrix Core
cd agents/gammatrix-core
npm run start:dev

# Terminal 2: Bonus Engine
cd agents/bonus-engine
npm run start:dev

# Terminal 3: Money Matrix
cd agents/money-matrix
npm run start:dev
```

### 4. Run Migrations

```bash
# Each service handles its own migrations
cd agents/gammatrix-core
npm run migration:run

cd agents/money-matrix
npm run migration:run
```

### 5. Seed Test Data

```bash
# Run seed scripts (if available)
cd agents/gammatrix-core
npm run seed

# Or manually seed via API
curl -X POST http://localhost:8001/api/v1/tenants \
  -H "Content-Type: application/json" \
  -d '{"name": "Test Casino", "domain": "testcasino.local"}'
```

## Testing

### Unit Tests

```bash
cd agents/gammatrix-core
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:cov
```

### E2E Tests

```bash
cd agents/gammatrix-core
npm run test:e2e
```

### Integration Tests

```bash
# Bonus Engine integration tests
cd agents/bonus-engine
npm run test:integration

# Test with running services
npm run test:e2e
```

### API Testing (Manual)

Use the test scripts in the repository:

```bash
# Test authentication
./test_me.bat

# Test MFA
./test_mfa.bat

# Test introspection
./test_introspect.bat
```

Or use curl:

```bash
# Health check
curl http://localhost:8001/api/v1/health

# Register tenant
curl -X POST http://localhost:8001/api/v1/tenants \
  -H "Content-Type: application/json" \
  -d '{"name": "Test Casino", "domain": "testcasino.local"}'

# Login
curl -X POST http://localhost:8001/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: testcasino" \
  -d '{"username": "admin", "password": "admin123"}'
```

## Debugging

### VS Code Launch Configuration

Create `.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug GamMatrix Core",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "start:debug"],
      "cwd": "${workspaceFolder}/agents/gammatrix-core",
      "console": "integratedTerminal",
      "restart": true,
      "protocol": "inspector",
      "port": 9229
    },
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Bonus Engine",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "start:debug"],
      "cwd": "${workspaceFolder}/agents/bonus-engine",
      "console": "integratedTerminal",
      "restart": true,
      "protocol": "inspector",
      "port": 9230
    }
  ]
}
```

### Docker Logs

```bash
# View logs
docker-compose -f infrastructure/local/docker-compose.optimized.yml logs -f

# View specific service
docker-compose -f infrastructure/local/docker-compose.optimized.yml logs -f gammatrix-core

# View last 100 lines
docker-compose -f infrastructure/local/docker-compose.optimized.yml logs --tail=100 bonus-engine
```

### Database Debugging

```bash
# Connect to PostgreSQL
psql -U postgres -d gammatrix

# List tables
\dt

# View data
SELECT * FROM tenants;
SELECT * FROM users LIMIT 10;

# View migrations
SELECT * FROM migrations;
```

## Common Issues and Solutions

### Port Already in Use

```bash
# Find process using port
lsof -i :8001  # Mac/Linux
netstat -ano | findstr :8001  # Windows

# Kill process
kill -9 <PID>  # Mac/Linux
taskkill /PID <PID> /F  # Windows
```

### Docker Compose Issues

```bash
# Rebuild containers
docker-compose -f infrastructure/local/docker-compose.optimized.yml build --no-cache

# Remove all containers and volumes
docker-compose -f infrastructure/local/docker-compose.optimized.yml down -v

# Prune Docker system
docker system prune -a
```

### Database Connection Errors

```bash
# Check PostgreSQL is running
pg_isready -U postgres

# Restart PostgreSQL
brew services restart postgresql@14  # Mac
sudo systemctl restart postgresql  # Linux

# Check connection
psql -U postgres -h localhost -p 5432
```

### Module Not Found Errors

```bash
# Clean install
rm -rf node_modules package-lock.json
npm install

# Rebuild native modules (bcrypt, etc.)
npm rebuild
```

### Redis Connection Errors

```bash
# Test Redis connection
redis-cli ping

# Restart Redis
docker restart nexus-redis

# Or via system service
brew services restart redis  # Mac
sudo systemctl restart redis  # Linux
```

## Performance Tips

### Use Node.js Development Mode

```bash
# Enables hot-reload and better error messages
NODE_ENV=development npm run start:dev
```

### Increase Node Memory (for large apps)

```bash
# In package.json scripts
"start:dev": "NODE_OPTIONS='--max-old-space-size=4096' nest start --watch"
```

### Docker BuildKit (faster builds)

```bash
export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1
docker-compose build
```

### Volume Caching (Mac/Windows)

Add `:cached` to volume mounts for better performance:

```yaml
volumes:
  - ./src:/app/src:cached
  - ./node_modules:/app/node_modules:delegated
```

## IDE Recommendations

### VS Code Extensions

- ESLint
- Prettier
- Docker
- Kubernetes
- GitLens
- Thunder Client (API testing)
- Database Client JDBC
- NestJS Snippets

### Environment Setup

```bash
# Install globally
npm install -g @nestjs/cli
npm install -g typescript
npm install -g ts-node
```

## Next Steps

After setting up local development:

1. Read service-specific README files in each agent directory
2. Review API documentation (if Swagger is enabled)
3. Check test files for usage examples
4. Join the development Slack/Discord channel

## References

- Docker Compose: https://docs.docker.com/compose/
- NestJS: https://docs.nestjs.com/
- PostgreSQL: https://www.postgresql.org/docs/
- Redis: https://redis.io/documentation
- Kafka: https://kafka.apache.org/documentation/
