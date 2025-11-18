# Bonus Engine Agent

Comprehensive bonus, gamification, and loyalty system for NexusGames platform.

## Features

### 1. Bonus System
- **Multiple Bonus Types**
  - Welcome bonuses
  - Deposit bonuses (percentage or fixed amount)
  - No-deposit bonuses
  - Free spins with game selection
  - Free bets for sports
  - Cashback offers
  - Reload bonuses
  - VIP exclusive rewards
  - Referral bonuses

- **Bonus Management**
  - Auto-claim or code-based claiming
  - Eligibility criteria validation
  - Expiry management
  - Priority-based bonus allocation
  - Multi-currency support
  - Terms and conditions enforcement

### 2. Campaign Management
- **Campaign Features**
  - Campaign wizard for easy creation
  - Target audience segmentation
  - Budget management and tracking
  - ROI calculation
  - Multi-channel campaigns

- **A/B Testing**
  - Multiple variant support
  - Traffic distribution control
  - Real-time performance tracking
  - Automatic optimization
  - CTR and conversion tracking

### 3. Wagering Engine
- **Wagering Tracking**
  - Real-time wagering progress
  - Game contribution rates
  - Multi-bonus wagering support
  - Automatic completion detection

- **Abuse Prevention**
  - Pattern detection algorithms
  - Betting frequency analysis
  - Win rate monitoring
  - Robotic pattern detection
  - Risk-based flagging

### 4. Gamification System
- **Achievements**
  - Multiple achievement types
  - Rarity levels (Common, Rare, Epic, Legendary)
  - Progress tracking
  - Point rewards

- **Level System**
  - 100 level progression
  - Exponential XP requirements
  - Level-up rewards
  - Statistics tracking

- **Leaderboards**
  - Daily/Weekly/Monthly/All-time
  - Multiple metrics (wagering, wins, points)
  - Rank calculation
  - Prize distribution
  - Auto-refresh

### 5. Loyalty Program
- **Tier System**
  - Multiple loyalty tiers
  - Points-based progression
  - Tier benefits
  - Lifetime points tracking

- **Rewards**
  - Cashback (tier-based rates)
  - Point multipliers
  - Monthly bonuses
  - Birthday bonuses
  - Dedicated account managers
  - Faster withdrawals
  - Exclusive events

### 6. Notification Engine
- **Multi-Channel**
  - Email notifications
  - SMS alerts
  - Push notifications
  - In-app messages

- **Event-Driven**
  - Bonus claimed
  - Wagering progress
  - Achievement unlocked
  - Level up
  - Tier upgraded
  - Campaign offers

## Tech Stack

- **Framework**: NestJS 10
- **Database**: PostgreSQL 15 with TypeORM
- **Cache**: Redis 7
- **Queue**: Bull (Redis-based)
- **Events**: EventEmitter2
- **GraphQL**: Apollo Federation
- **Scheduling**: node-cron

## Installation

```bash
npm install
```

## Configuration

Copy `.env.example` to `.env` and configure:

```env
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

## Running

```bash
# Development
npm run start:dev

# Production
npm run build
npm run start:prod

# Debug
npm run start:debug
```

## Database Migrations

```bash
# Generate migration
npm run migration:generate -- -n MigrationName

# Run migrations
npm run migration:run

# Revert migration
npm run migration:revert
```

## Testing

```bash
# Unit tests
npm test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov
```

## API Documentation

### GraphQL Playground
Available at `http://localhost:8004/graphql`

### Key Queries

```graphql
# Get all active bonuses
query {
  bonuses(status: ACTIVE) {
    id
    name
    type
    amount
    percentage
    wageringMultiplier
  }
}

# Get player bonuses
query {
  playerBonuses(playerId: "player-123") {
    id
    bonusAmount
    wageringRequired
    wageringCompleted
    status
  }
}

# Get player achievements
query {
  playerAchievements(playerId: "player-123") {
    achievement {
      name
      description
      pointsReward
    }
    progress
    isCompleted
  }
}

# Get leaderboard
query {
  leaderboard(leaderboardId: "weekly-wagering") {
    playerId
    playerName
    score
    rank
  }
}
```

### Key Mutations

```graphql
# Create bonus
mutation {
  createBonus(input: {
    name: "Welcome Bonus"
    type: WELCOME
    percentage: 100
    maxBonus: 500
    wageringMultiplier: 30
    validityDays: 30
  }) {
    id
    name
  }
}

# Claim bonus
mutation {
  claimBonus(input: {
    bonusId: "bonus-123"
    playerId: "player-456"
    depositAmount: 100
  }) {
    id
    bonusAmount
    wageringRequired
  }
}

# Forfeit bonus
mutation {
  forfeitBonus(
    playerBonusId: "pb-789"
    playerId: "player-456"
  ) {
    id
    status
  }
}
```

## Event System

The Bonus Engine emits events for inter-service communication:

```typescript
// Bonus events
bonus.created
bonus.claimed
bonus.forfeited

// Wagering events
wagering.updated
wagering.completed

// Gamification events
achievement.unlocked
player.levelUp

// Loyalty events
loyalty.pointsAwarded
loyalty.tierUpgraded
loyalty.cashbackRedeemed

// Campaign events
campaign.created
campaign.optimized
```

## Architecture

```
bonus-engine/
├── src/
│   ├── modules/
│   │   ├── bonus/           # Bonus management
│   │   ├── campaign/        # Campaign & A/B testing
│   │   ├── wagering/        # Wagering tracking
│   │   ├── gamification/    # Achievements & levels
│   │   ├── loyalty/         # Loyalty program
│   │   ├── notification/    # Multi-channel notifications
│   │   └── health/          # Health checks
│   ├── app.module.ts
│   └── main.ts
├── tests/
├── config/
└── docs/
```

## Performance

- **Throughput**: 10,000+ bonus operations/sec
- **Database**: Optimized indexes on player lookups
- **Caching**: Redis for frequent queries
- **Queue**: Bull for async notification processing
- **Events**: Non-blocking event emission

## Security

- Input validation with class-validator
- SQL injection prevention via TypeORM
- Rate limiting on bonus claims
- Abuse detection algorithms
- Audit logging for compliance

## Monitoring

Health endpoint: `GET /health`

Response:
```json
{
  "status": "ok",
  "service": "bonus-engine",
  "timestamp": "2025-01-15T10:30:00Z"
}
```

## License

Proprietary - NexusGames Platform
