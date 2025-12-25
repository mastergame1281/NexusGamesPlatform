# CASINO ENGINE

## Purpose

Comprehensive casino game management platform consisting of multiple microservices for game aggregation, catalog management, session handling, provider integration, free rounds, and lobby services. Supports both direct provider integrations and aggregator-based game delivery (GSC).

## Architecture

Casino Engine is composed of several microservices:

1. **Aggregator Integration Service** (Port: 3006)
2. **Game Catalog Service**
3. **Session Service**
4. **Provider Integration Service**
5. **Free Rounds Service**
6. **Lobby Service**
7. **Content Service**

## 1. Aggregator Integration Service

### Purpose
Integrates with Global Seamless Central (GSC) aggregator for unified access to multiple game providers through a single API, handling game launches, seamless wallet callbacks, and game synchronization.

### Port
3006

### Key Features
- GSC aggregator integration
- Seamless wallet implementation
- Game launch URL generation
- Real-time transaction callbacks (bet, win, rollback, refund)
- Free round allocation and tracking
- Game catalog synchronization
- Player mapping between systems
- Multi-currency support
- Provider health monitoring

### Database Entities
- **Game** (`game.entity.ts`): Game catalog with GSC game IDs
- **Provider** (`provider.entity.ts`): Game provider configurations
- **AggregatorGameMapping** (`aggregator-game-mapping.entity.ts`): Internal to GSC game ID mapping
- **GscPlayerMapping** (`gsc-player-mapping.entity.ts`): Player ID mapping for GSC
- **GscTransaction** (`gsc-transaction.entity.ts`): Transaction history
- **FreeRound** (`free-round.entity.ts`): Free round allocations
- **GscSyncStatus** (`gsc-sync-status.entity.ts`): Sync job tracking
- **CatalogJob** (`catalog-job.entity.ts`): Background sync jobs
- **RngAudit** (`rng-audit.entity.ts`): RNG compliance auditing

### API Endpoints
- `POST /v1/api/launch/game` - Launch game session
- `POST /v1/api/launch/free-rounds` - Launch with free rounds
- `POST /v1/api/callback/bet` - Process bet transaction
- `POST /v1/api/callback/win` - Process win transaction
- `POST /v1/api/callback/rollback` - Rollback transaction
- `POST /v1/api/callback/refund` - Refund transaction
- `GET /v1/api/sync/games` - Sync game catalog
- `POST /v1/api/sync/trigger` - Trigger manual sync

### Environment Variables
```bash
PORT=3006

# GSC Configuration
GSC_API_URL=https://gsc-api.example.com
GSC_API_KEY=<gsc_api_key>
GSC_API_SECRET=<gsc_secret>
GSC_OPERATOR_ID=<operator_id>
GSC_BRAND_ID=<brand_id>
GSC_ENVIRONMENT=production

# Database
DATABASE_URL=postgresql://user:pass@localhost:5432/casino_db

# Wallet Service
WALLET_SERVICE_URL=http://gammatrix-core:3000

# Game Catalog Service
GAME_CATALOG_URL=http://game-catalog:3001

# Auth
JWT_SECRET=<shared_secret>
INTERNAL_API_KEY=<internal_key>
```

### Integration Flow
1. Player requests game launch
2. Service creates GSC player mapping if needed
3. Generates GSC launch URL with operator token
4. GSC callbacks to seamless wallet endpoints
5. Service validates and processes transactions
6. Updates player wallet in GamMatrix Core
7. Returns success/failure to GSC

## 2. Game Catalog Service

### Purpose
Central repository for all casino games, providers, and categories with rich metadata, search capabilities, and content management.

### Database Entities
- **Game** (`game.entity.ts`): Game details, RTP, volatility, features
- **Provider** (`provider.entity.ts`): Provider info and status
- **Category** (`category.entity.ts`): Game categorization

### Key Features
- Game metadata management
- Provider configuration
- Category management
- Search and filtering
- Multi-language support
- Game feature tags (jackpot, free spins, bonus rounds)
- RTP and volatility tracking
- Game popularity metrics
- Admin game management

### API Endpoints
- `GET /games` - List games with filters
- `GET /games/:id` - Game details
- `GET /providers` - List providers
- `GET /categories` - List categories
- `POST /admin/games` - Add game (admin)
- `PUT /admin/games/:id` - Update game
- `DELETE /admin/games/:id` - Remove game

## 3. Session Service

### Purpose
Manages active casino game sessions, tracking player activity, session duration, and game state.

### Database Entities
- **Session** (`session.entity.ts`): Active game sessions

### Key Features
- Session creation and validation
- Session timeout management
- Multi-device session handling
- Session history
- Session analytics

### API Endpoints
- `POST /sessions` - Create session
- `GET /sessions/:id` - Get session details
- `PUT /sessions/:id/heartbeat` - Keep session alive
- `DELETE /sessions/:id` - End session
- `GET /sessions/player/:playerId` - Player's active sessions

## 4. Provider Integration Service

### Purpose
Direct integration with game providers (non-aggregated), handling provider-specific APIs and protocols.

### Database Entities
- **Provider** (`provider.entity.ts`): Provider credentials and configs
- **GameRound** (`game-round.entity.ts`): Game round tracking for reconciliation
- **RngAudit** (`rng-audit.entity.ts`): RNG compliance records

### Key Features
- Direct provider API integrations
- Provider-specific authentication
- Game reconciliation
- RNG auditing
- Provider health checks
- Fallback mechanisms

## 5. Free Rounds Service

### Purpose
Manages free spin/free round allocations, tracking, and expiry for promotional campaigns.

### Database Entities
- **Allocation** (`allocation.entity.ts`): Free round allocations per player

### Key Features
- Free round allocation
- Usage tracking
- Expiry management
- Campaign integration
- Win cap enforcement
- Wagering requirements

### API Endpoints
- `POST /allocations` - Create allocation
- `GET /allocations/player/:playerId` - Player's free rounds
- `POST /allocations/:id/use` - Use free round
- `GET /allocations/:id/status` - Check status

## 6. Lobby Service

### Purpose
Provides optimized lobby views for front-end applications with personalized game recommendations, recently played, and trending games.

### Key Features
- Personalized lobby
- Recently played games
- Trending/popular games
- Category-based views
- Search functionality
- Jackpot widgets
- Banner management

### API Endpoints
- `GET /lobby` - Main lobby view
- `GET /lobby/featured` - Featured games
- `GET /lobby/popular` - Popular games
- `GET /lobby/new` - New games
- `GET /lobby/player/:playerId/recent` - Recently played

## 7. Content Service

### Purpose
Manages static content, game images, promotional banners, and asset delivery via CDN.

### Key Features
- Image hosting and optimization
- Banner management
- Asset versioning
- CDN integration
- Multi-language content

## Shared Environment Variables

```bash
# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=casino_user
DB_PASSWORD=<password>
DB_NAME=casino_db
DB_SSL=false

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Kafka
KAFKA_BROKER=kafka:9092

# Auth
JWT_SECRET=<shared_secret>
INTERNAL_API_KEY=<internal_key>

# Services
WALLET_SERVICE_URL=http://gammatrix-core:3000
AUTH_SERVICE_URL=http://auth-service:3000
BONUS_SERVICE_URL=http://bonus-engine:8004
```

## Dependencies

### Internal Services
- **GamMatrix Core**: Player wallet operations
- **Auth Service**: Authentication and authorization
- **Bonus Engine**: Free round integration
- **Data Hub**: Game event streaming

### External Services
- **GSC Aggregator**: Game provider aggregation
- **Direct Providers**: NetEnt, Pragmatic Play, Evolution, etc.
- **Redis**: Session caching
- **Kafka**: Event streaming
- **PostgreSQL**: Data persistence
- **CDN**: Asset delivery

## Event Producers

Publishes to Kafka:
- `game.round.started` - Game round initiated
- `game.round.completed` - Game round finished
- `game.session.started` - Player started game session
- `game.session.ended` - Player ended game session
- `game.transaction.bet` - Bet placed
- `game.transaction.win` - Win occurred
- `game.free_round.used` - Free round consumed
- `game.free_round.expired` - Free round expired

## Integration Architecture

```
Player Request → API Gateway → Aggregator Integration
                                      ↓
                          GSC Aggregator API
                                      ↓
                          Game Provider (NetEnt, etc.)
                                      ↓
                          Seamless Wallet Callbacks
                                      ↓
                          GamMatrix Wallet Update
```

## Security Features

### Authentication
- JWT-based player authentication
- Internal API key for service-to-service
- GSC operator token for aggregator

### Transaction Security
- Idempotency keys for all transactions
- Transaction state tracking
- Rollback support
- Duplicate detection
- Signature verification (provider callbacks)

### Multi-Tenant Isolation
- Tenant validation on all requests
- Separate game catalogs per tenant
- Tenant-specific provider configurations

## Monitoring & Metrics

### Key Metrics
- Game launch success rate
- Transaction processing time
- Provider uptime
- Session duration
- Player retention (by game)
- RTP verification
- Free round redemption rate

### Health Checks
- Provider API health
- Database connectivity
- Wallet service availability
- GSC aggregator status

## Reconciliation

### Daily Reconciliation
- Compare internal transactions with GSC reports
- Match game rounds with provider data
- Detect discrepancies
- Generate reconciliation reports
- Alert on mismatches

### RNG Compliance
- Audit game outcomes
- Verify RTP over time
- Compliance reporting
- Regulator submission

## Common Operations

### Launch a Game
```bash
curl -X POST http://localhost:3006/v1/api/launch/game \
  -H "Authorization: Bearer <player_token>" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "gameId": "game-uuid",
    "playerId": "player-uuid",
    "currency": "USD",
    "returnUrl": "https://casino.example.com"
  }'
```

### Process Seamless Wallet Callback
```bash
curl -X POST http://localhost:3006/v1/api/callback/bet \
  -H "X-GSC-Signature: <signature>" \
  -d '{
    "transactionId": "gsc-txn-123",
    "playerId": "gsc-player-456",
    "amount": 10.00,
    "currency": "USD",
    "gameId": "game-789",
    "roundId": "round-101112"
  }'
```

### Sync Game Catalog
```bash
curl -X GET http://localhost:3006/v1/api/sync/games \
  -H "X-Internal-Api-Key: <internal_key>"
```

## Error Handling

### Common Errors
- `INSUFFICIENT_BALANCE`: Player wallet too low
- `GAME_NOT_FOUND`: Invalid game ID
- `PROVIDER_UNAVAILABLE`: Provider API down
- `SESSION_EXPIRED`: Game session timeout
- `DUPLICATE_TRANSACTION`: Idempotency violation
- `INVALID_SIGNATURE`: Callback signature mismatch

### Fallback Strategies
- Retry with exponential backoff
- Circuit breaker for provider APIs
- Cached game catalog
- Queue failed transactions for retry
- Graceful degradation

## Deployment Notes

### Service Dependencies
- Deploy Game Catalog first (other services depend on it)
- Aggregator Integration requires GSC credentials
- All services need database migrations

### Scaling
- Session Service: Stateless, horizontally scalable
- Aggregator Integration: Scale based on player count
- Game Catalog: Cache-heavy, CDN-backed
- Provider Integration: Per-provider instances

### Database Partitioning
- Partition transactions by date
- Separate hot (active sessions) and cold (historical) data
- Archive old game rounds

## Future Enhancements

- Tournament system
- Progressive jackpots
- In-game chat
- Spectator mode
- Game statistics and heat maps
- AI-based game recommendations
- Social features (friends, leaderboards)
- Live streaming integration
