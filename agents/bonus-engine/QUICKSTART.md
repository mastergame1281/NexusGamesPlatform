# Bonus Engine - Quick Start Guide

## Prerequisites

- Node.js 20+
- PostgreSQL 15+
- Redis 7+
- Docker & Docker Compose (optional)

## Quick Start (Docker)

```bash
# 1. Clone and navigate
cd agents/bonus-engine

# 2. Start all services
docker-compose up -d

# 3. Check health
curl http://localhost:8004/health

# 4. Access GraphQL Playground
open http://localhost:8004/graphql
```

## Manual Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
# Edit .env with your database credentials
```

### 3. Start Database

```bash
# PostgreSQL
docker run -d \
  --name bonus-db \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=bonus_engine \
  -p 5432:5432 \
  postgres:15-alpine

# Redis
docker run -d \
  --name bonus-redis \
  -p 6379:6379 \
  redis:7-alpine
```

### 4. Run Migrations & Seed

```bash
# Migrations (auto-sync in dev)
npm run start:dev

# Seed data (in another terminal)
npx ts-node scripts/seed.ts
```

### 5. Start Application

```bash
npm run start:dev
```

## First API Calls

### 1. Get All Bonuses

```graphql
query {
  bonuses(status: ACTIVE) {
    id
    name
    type
    percentage
    maxBonus
  }
}
```

### 2. Claim a Bonus

```graphql
mutation {
  claimBonus(input: {
    bonusId: "YOUR_BONUS_ID"
    playerId: "player-123"
    depositAmount: 100
  }) {
    id
    bonusAmount
    wageringRequired
  }
}
```

### 3. Check Wagering Progress

```graphql
query {
  wageringProgress(playerBonusId: "YOUR_PLAYER_BONUS_ID") {
    completed
    required
    remaining
    percentage
  }
}
```

### 4. Get Player Level

```graphql
query {
  playerLevel(playerId: "player-123") {
    currentLevel
    totalPoints
    pointsToNextLevel
  }
}
```

## Testing Wagering Flow

```typescript
// 1. Claim bonus
const bonus = await claimBonus({
  bonusId: "welcome-bonus-id",
  playerId: "player-123",
  depositAmount: 100
});

// 2. Simulate bet (via Kafka or direct service call)
await wageringService.processBet({
  playerId: "player-123",
  gameId: "starburst",
  gameName: "Starburst",
  gameCategory: "slots",
  betAmount: 10,
  winAmount: 15,
  timestamp: new Date()
});

// 3. Check progress
const progress = await getWageringProgress(bonus.id);
console.log(`Wagering: ${progress.percentage}% complete`);
```

## Common Tasks

### Create Custom Bonus

```graphql
mutation {
  createBonus(input: {
    name: "Weekend Reload"
    type: RELOAD
    percentage: 50
    maxBonus: 200
    minDeposit: 20
    wageringMultiplier: 25
    validityDays: 3
    requiresCode: true
    bonusCode: "WEEKEND50"
  }) {
    id
    name
  }
}
```

### Award Achievement Points

```typescript
await gamificationService.awardPoints(
  "player-123",
  500,
  "First deposit completed"
);
```

### Process Loyalty Points

```typescript
await loyaltyService.awardLoyaltyPoints(
  "player-123",
  100,
  "Daily login"
);
```

### Send Custom Notification

```typescript
await notificationService.sendNotification(
  "player-123",
  NotificationType.CAMPAIGN_OFFER,
  NotificationChannel.EMAIL,
  {
    offerName: "Special Weekend Bonus",
    expiryDate: "2025-01-20"
  }
);
```

## Monitoring

### Health Check

```bash
curl http://localhost:8004/health
```

Response:
```json
{
  "status": "ok",
  "service": "bonus-engine",
  "timestamp": "2025-01-15T10:30:00.000Z"
}
```

### Database Queries

```sql
-- Active bonuses count
SELECT COUNT(*) FROM bonuses WHERE status = 'ACTIVE';

-- Player bonuses summary
SELECT status, COUNT(*)
FROM player_bonuses
GROUP BY status;

-- Top leaderboard players
SELECT player_name, score, rank
FROM leaderboard_entries
WHERE leaderboard_id = 'weekly-wagering'
ORDER BY rank
LIMIT 10;
```

## Troubleshooting

### Connection Issues

```bash
# Check database
docker logs bonus-db

# Check Redis
redis-cli ping

# Check app logs
docker logs bonus-engine
```

### Reset Database

```bash
# Drop and recreate
docker-compose down -v
docker-compose up -d
npx ts-node scripts/seed.ts
```

### Clear Cache

```bash
redis-cli FLUSHALL
```

## Development Workflow

```bash
# 1. Make changes
# Edit files in src/

# 2. Auto-reload
# Running npm run start:dev watches for changes

# 3. Test
npm test

# 4. Lint
npm run lint

# 5. Format
npm run format
```

## Production Deployment

```bash
# Build
npm run build

# Run
NODE_ENV=production npm run start:prod

# Or with Docker
docker build -t bonus-engine:latest .
docker run -p 8004:8004 --env-file .env bonus-engine:latest
```

## Next Steps

1. **Explore API**: Check `docs/API.md` for complete API reference
2. **Integration**: Connect to other microservices via Kafka
3. **Customize**: Modify bonus rules, achievements, tiers
4. **Monitor**: Set up Grafana dashboards
5. **Scale**: Deploy on Kubernetes cluster

## Support

- Documentation: `README.md`, `docs/API.md`
- Implementation: `IMPLEMENTATION_SUMMARY.md`
- Issues: GitHub Issues

## Quick Reference

| Port | Service |
|------|---------|
| 8004 | Bonus Engine API |
| 5432 | PostgreSQL |
| 6379 | Redis |
| 9092 | Kafka |

Happy coding! 🎁
