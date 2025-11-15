# Quick Start Guide (Windows)

## Prerequisites
- Node.js 20+
- PostgreSQL or Docker Desktop

## Option 1: Docker (Recommended)

```bash
# 1. Start Docker Desktop first

# 2. Start services
cd agents/casino-engine
docker-compose up -d

# 3. Access services
# API Gateway: http://localhost:3000
# Game Catalog Docs: http://localhost:3001/api/docs
```

## Option 2: Single Service Demo (No Docker)

Run just the Game Catalog service locally:

```bash
# 1. Install PostgreSQL and create database
createdb casino_engine

# 2. Run schema
psql -d casino_engine -f scripts/init-db.sql

# 3. Install service dependencies
cd services/game-catalog
npm install

# 4. Configure .env
DATABASE_URL=postgresql://localhost:5432/casino_engine
REDIS_URL=redis://localhost:6379

# 5. Run service
npm run dev

# 6. Test API
curl http://localhost:3001/games/featured
```

## Option 3: Build Shared Packages First

```bash
# Build shared libraries
cd shared/types && npm install && npm run build
cd ../common && npm install && npm run build

# Then install each service
cd ../../services/game-catalog && npm install && npm run dev
cd ../../services/api-gateway && npm install && npm run dev
```

## Troubleshooting

**Symlink Error on Windows:**
- Run PowerShell as Administrator
- Enable Developer Mode in Windows Settings
- Or install services individually (Option 2)

**Docker Not Running:**
- Start Docker Desktop
- Wait for it to initialize
- Run `docker-compose up -d`

## Quick Test

Once running, test the API:

```bash
# Get featured games
curl http://localhost:3000/api/games/featured

# Search games
curl "http://localhost:3000/api/games?query=slot&limit=10"

# Get recommendations
curl http://localhost:3000/api/recommendations/trending
```
