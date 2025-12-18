# BONUS ENGINE

## Purpose

Manages all player bonuses, campaigns, wagering requirements, gamification features, loyalty programs, and promotional activities across the NexusGames platform with real-time event processing and abuse prevention.

## Architecture

- **Framework**: NestJS
- **Port**: 8004
- **Database**: PostgreSQL (TypeORM)
- **Event Streaming**: Kafka (consumer + producer)
- **Authentication**: JWT with centralized auth service
- **Scheduling**: NestJS Schedule (cron jobs)

## Key Modules

### Bonus Module
- Bonus template management (Welcome, Deposit, Free Spins, Cashback)
- Player bonus lifecycle (pending, active, completed, expired)
- Bonus allocation and claiming
- Conditional bonus rules (VIP, game type, jurisdiction)
- Bonus forfeiture
- Bonus history tracking

### Campaign Module
- Marketing campaign creation
- A/B testing with campaign variants
- Targeted player segmentation
- Campaign scheduling and automation
- Performance tracking
- Multi-channel campaign delivery

### Wagering Module
- Real-time wagering contribution tracking
- Game weight configuration (slots 100%, table games 10%)
- Bonus wagering requirements enforcement
- Wagering progress calculation
- Conversion tracking (bonus to real money)
- Transaction history

### Gamification Module
- Achievement system with conditions
- Mission/quest creation
- Leaderboard management (daily, weekly, monthly, all-time)
- Player level progression (XP system)
- Reward distribution
- Badge/trophy unlocking

### Loyalty Module
- Loyalty tier management (Bronze, Silver, Gold, Platinum, Diamond)
- Points accumulation and redemption
- Tier benefits and perks
- Cashback calculations
- VIP rewards
- Tier progression tracking

### Notification Module
- Notification template management
- Event-triggered notifications
- Notification delivery tracking
- Multi-channel support (in-app, email, SMS, push)
- Personalized messaging
- Notification preferences

### Abuse Prevention Module
- Multi-account detection
- Bonus abuse pattern recognition
- Velocity checks (frequency limits)
- IP/device fingerprinting
- Risk scoring
- Automated flagging and alerts

### Audit Module
- Bonus allocation auditing
- Wagering transaction logs
- Campaign performance logs
- System event tracking
- Compliance reporting

### Health Module
- Service health checks
- Kafka connectivity monitoring
- Database health
- Metrics exposure

## Database Entities

### Bonus Entities
- **Bonus** (`bonus.entity.ts`): Core bonus configuration
- **BonusTemplate** (`bonus-template.entity.ts`): Reusable bonus templates
- **PlayerBonus** (`player-bonus.entity.ts`): Player-specific bonus instances

### Campaign Entities
- **Campaign** (`campaign.entity.ts`): Marketing campaigns
- **CampaignVariant** (`campaign-variant.entity.ts`): A/B test variants

### Gamification Entities
- **Achievement** (`achievement.entity.ts`): Achievement definitions
- **PlayerAchievement** (`player-achievement.entity.ts`): Player progress
- **Leaderboard** (`leaderboard.entity.ts`): Leaderboard configurations
- **LeaderboardEntry** (`leaderboard-entry.entity.ts`): Player rankings
- **PlayerLevel** (`player-level.entity.ts`): Player XP and levels

### Loyalty Entities
- **LoyaltyTier** (`loyalty-tier.entity.ts`): Tier definitions and benefits
- **PlayerLoyalty** (`player-loyalty.entity.ts`): Player loyalty status and points

### Supporting Entities
- **WageringTransaction** (`wagering-transaction.entity.ts`): Wagering history
- **NotificationTemplate** (`notification-template.entity.ts`): Message templates
- **NotificationLog** (`notification-log.entity.ts`): Notification delivery logs
- **AbuseFlag** (`abuse-flag.entity.ts`): Abuse detection records
- **BonusAuditLog** (`audit-log.entity.ts`): Audit trail

## Environment Variables

### Core Configuration
```bash
# Server
PORT=8004
NODE_ENV=production

# Database
DB_HOST=localhost
DB_PORT=5432
DB_USER=bonus_user
DB_PASSWORD=<secure_password>
DB_NAME=bonus_engine
DB_SSL=false

# JWT
JWT_SECRET=<shared_jwt_secret>

# Kafka
KAFKA_BROKER=kafka:9092
KAFKA_CLIENT_ID=bonus-engine
KAFKA_CONSUMER_GROUP_ID=bonus-engine-consumer

# Auth Service
AUTH_SERVICE_URL=http://auth-service:3000
AUTH_SERVICE_INTERNAL_KEY=<internal_key>

# GamMatrix (Player Data)
GAMMATRIX_URL=http://gammatrix-core:3000

# Wallet Service
WALLET_SERVICE_URL=http://gammatrix-core:3000/api/v1/wallet

# Notification Gateway
NOTIFICATION_SERVICE_URL=http://notification-gateway:3007

# Feature Flags
ENABLE_ABUSE_DETECTION=true
ENABLE_GAMIFICATION=true
ENABLE_LOYALTY=true

# Limits
MAX_ACTIVE_BONUSES_PER_PLAYER=3
BONUS_EXPIRY_DAYS=30
WAGERING_TIMEOUT_HOURS=168
```

## Dependencies

### Internal Services
- **Auth Service**: Token validation and user authentication
- **GamMatrix Core**: Player wallet operations and balance updates
- **Notification Gateway**: Push notifications for bonus events
- **Data Hub**: Event streaming for analytics

### Message Broker
- **Kafka**: Event streaming for:
  - `bonus.bonus.claimed` - Player claimed bonus
  - `bonus.bonus.completed` - Wagering completed
  - `bonus.bonus.expired` - Bonus expired
  - `bonus.wagering.completed` - Wagering requirement met
  - `bonus.loyalty.tier_upgraded` - Player tier change
  - `bonus.player.level_up` - Player leveled up
  - `bonus.achievement.unlocked` - Achievement unlocked
  - `game.round.completed` - Game round events (consumed)
  - `transaction.created` - Transaction events (consumed)

### External Dependencies
- **PostgreSQL**: Primary database
- **Redis** (optional): Caching and rate limiting

## API Endpoints

### Bonus Management
- `GET /bonuses` - List available bonuses
- `POST /bonuses/:id/claim` - Claim a bonus
- `GET /bonuses/player/:playerId` - Get player's bonuses
- `GET /bonuses/player/:playerId/active` - Get active bonuses
- `DELETE /bonuses/:id/forfeit` - Forfeit a bonus
- `GET /bonuses/:id/wagering` - Get wagering progress

### Campaign Management
- `POST /campaigns` - Create campaign (admin)
- `GET /campaigns` - List campaigns
- `GET /campaigns/:id` - Get campaign details
- `PUT /campaigns/:id` - Update campaign
- `GET /campaigns/:id/variants` - Get A/B variants
- `GET /campaigns/:id/performance` - Campaign analytics

### Gamification
- `GET /gamification/achievements` - List achievements
- `GET /gamification/player/:playerId/achievements` - Player achievements
- `GET /gamification/leaderboards` - List leaderboards
- `GET /gamification/leaderboards/:id` - Leaderboard standings
- `GET /gamification/player/:playerId/level` - Player level info

### Loyalty
- `GET /loyalty/tiers` - List loyalty tiers
- `GET /loyalty/player/:playerId` - Player loyalty status
- `POST /loyalty/player/:playerId/redeem` - Redeem loyalty points
- `GET /loyalty/player/:playerId/history` - Points history

### Admin Endpoints
- `POST /admin/bonuses` - Create bonus template
- `PUT /admin/bonuses/:id` - Update bonus template
- `DELETE /admin/bonuses/:id` - Delete bonus template
- `GET /admin/abuse-flags` - View abuse flags
- `POST /admin/campaigns/trigger` - Manually trigger campaign

## Event Consumers

### Game Events
Consumes `game.round.completed` from Kafka:
- Calculates wagering contribution based on game weights
- Updates player bonus wagering progress
- Triggers wagering completion when threshold met
- Awards XP and updates player levels
- Checks achievement conditions

### Transaction Events
Consumes `transaction.created`:
- Tracks deposits for deposit match bonuses
- Calculates loyalty points
- Updates VIP status based on turnover
- Triggers cashback calculations

## Event Producers

Publishes to Kafka:
- `bonus.bonus.claimed`
- `bonus.bonus.completed`
- `bonus.bonus.expired`
- `bonus.wagering.completed`
- `bonus.loyalty.tier_upgraded`
- `bonus.loyalty.cashback_redeemed`
- `bonus.player.level_up`
- `bonus.achievement.unlocked`

## Business Logic

### Wagering Contribution
```
Contribution = Bet Amount × Game Weight × Bonus Multiplier

Game Weights:
- Slots: 100%
- Table Games: 10-20%
- Live Casino: 10-30%
- Poker: 50%
- Sports Betting: 50%
```

### Loyalty Points Calculation
```
Points = (Bet Amount / Point Rate) × Tier Multiplier

Example:
- $10 bet / $1 point rate = 10 base points
- Silver tier (1.5x) = 15 points
```

### Bonus Expiry
- Cron job runs daily at midnight
- Marks expired bonuses (past expiry date)
- Forfeits remaining bonus balance
- Publishes expiry events
- Sends notifications to players

## Security Features

### Guards
- **JwtAuthGuard**: Validates JWT tokens
- **RolesGuard**: RBAC enforcement
- **TenantValidationGuard**: Multi-tenant isolation

### Headers Required
- `Authorization: Bearer <token>`
- `X-Tenant-Id: <tenant-uuid>`
- `X-Internal-Api-Key` (for internal endpoints)

### Abuse Prevention
- Detects multi-accounting via device fingerprinting
- Velocity checks on bonus claiming
- Pattern analysis for abnormal wagering
- Automated flagging system
- Manual review workflow

## Scheduled Jobs

### Daily Jobs
- **Bonus Expiry**: Expires old bonuses (00:00 UTC)
- **Cashback Calculation**: Calculates and awards cashback (01:00 UTC)
- **Loyalty Tier Recalculation**: Updates player tiers (02:00 UTC)
- **Leaderboard Reset**: Resets daily leaderboards (00:00 UTC)

### Weekly Jobs
- **Leaderboard Rewards**: Distributes weekly leaderboard prizes (Monday 00:00 UTC)
- **Tier Maintenance**: Reviews VIP tier status

### Monthly Jobs
- **Loyalty Point Expiry**: Expires unused points (1st of month)
- **Performance Reports**: Generates campaign reports

## Integration Patterns

### Circuit Breaker Pattern
- Used for all external service calls
- Automatic fallback mechanisms
- Graceful degradation
- Retry with exponential backoff

### Event Sourcing
- All bonus state changes published to Kafka
- Enables replay and audit trail
- Supports real-time analytics
- Decouples bonus engine from consumers

## Monitoring & Alerts

### Key Metrics
- Bonus claim rate
- Wagering completion rate
- Average wagering time
- Bonus abuse detection rate
- Campaign conversion rate
- Loyalty tier distribution
- Achievement unlock rate
- Notification delivery rate

### Health Checks
- `GET /health` - Service health
- Database connectivity
- Kafka connectivity
- External service availability

## Common Operations

### Creating a Bonus Template
```bash
curl -X POST http://localhost:8004/admin/bonuses \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Welcome Bonus",
    "type": "DEPOSIT_MATCH",
    "amount": 100,
    "wageringRequirement": 35,
    "maxWinCap": 500,
    "expiryDays": 30,
    "gameWeights": {"slots": 100, "table": 10}
  }'
```

### Claiming a Bonus
```bash
curl -X POST http://localhost:8004/bonuses/bonus-uuid/claim \
  -H "Authorization: Bearer <player_token>" \
  -H "X-Tenant-Id: tenant-uuid"
```

### Checking Wagering Progress
```bash
curl -X GET http://localhost:8004/bonuses/bonus-uuid/wagering \
  -H "Authorization: Bearer <player_token>" \
  -H "X-Tenant-Id: tenant-uuid"
```

## Deployment Notes

### Kafka Dependency
- Service can start without Kafka (logs warning)
- Reconnects automatically when Kafka available
- Processes events asynchronously

### Database Migrations
- Synchronize enabled in dev (`DB_SYNC=true`)
- Manual migrations required in production

### Scaling
- Horizontally scalable (stateless)
- Kafka consumer group ensures single processing
- Database connection pooling configured

## Error Handling

Common errors:
- `400`: Invalid bonus claim (expired, already claimed)
- `401`: Authentication failure
- `403`: Insufficient permissions or bonus not eligible
- `404`: Bonus not found
- `409`: Conflict (max active bonuses reached)
- `422`: Wagering requirement not met

## Future Enhancements

- Machine learning for abuse detection
- Dynamic bonus personalization
- Real-time leaderboard updates via WebSocket
- Advanced segmentation with player behavior
- Social sharing rewards
- Referral bonus automation
