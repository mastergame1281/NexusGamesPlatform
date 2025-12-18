# GAMMATRIX CORE

## Purpose

Player Account Management Engine serving as the central hub for player profiles, wallet management, transaction processing, betting operations, KYC verification, responsible gaming controls, and session management for the NexusGames platform.

## Architecture

- **Framework**: NestJS
- **Port**: 3000
- **Database**: PostgreSQL (TypeORM)
- **Event Streaming**: Kafka (consumer + producer)
- **Cache**: Redis (optional, can run without)
- **Authentication**: Centralized via Auth Service with JWT
- **API Prefix**: `/api/v1`
- **Documentation**: Swagger at `/api/docs`

## Key Modules

### Player Module
- Player registration and profile management
- Player status tracking (active, suspended, self-excluded)
- Player preferences and settings
- Multi-currency player support
- Player segmentation (VIP, country, tags)
- Player search and filtering
- Identity verification status

### Wallet Module
- Multi-currency wallet management
- Real-time balance tracking
- Balance locking (pending transactions)
- Bonus balance separation
- Credit/debit operations
- Balance history
- Wallet reconciliation

### Transaction Module
- Transaction creation and tracking (deposit, withdrawal, bet, win, adjustment)
- Transaction status management (pending, completed, failed, cancelled)
- Transaction history and reporting
- Idempotency enforcement
- Transaction reversal support
- Audit trail
- Multi-currency transactions

### Betting Module
- Bet placement and validation
- Game round tracking
- Win/loss recording
- Bet history
- RTP calculation
- Betting limits enforcement
- Live betting support

### Session Module
- Player session creation and tracking
- Session timeout management
- Multi-device session handling
- Session history
- Activity tracking
- Idle session cleanup

### Responsible Gaming Module
- Player limits (deposit, bet, loss, session time)
- Self-exclusion management (temporary, permanent)
- Gamstop integration (UK market)
- Reality checks (time-based alerts)
- Cooling-off periods
- Limit change requests (with cooling period)
- Exclusion reversal requests
- Mandatory break enforcement
- Player session duration tracking

### KYC Module
- Document upload and storage
- Verification workflow
- Document status tracking (pending, approved, rejected)
- Compliance checks
- Document expiry management
- Enhanced due diligence (EDD)

### Referral Module
- Referral code generation
- Referral tracking
- Reward distribution
- Referral analytics
- Commission calculations

### Audit Module
- Comprehensive audit logging
- User action tracking
- System event logging
- Compliance reporting
- Auto-capture via interceptor

### Bonus Module (Proxy)
- Integration with Bonus Engine
- Bonus balance queries
- Wagering progress checks
- Bonus forfeiture

### Admin Module
- Administrative operations
- Player management
- System configuration
- Reporting dashboards

### Internal Module
- Internal service endpoints
- Health checks
- Service-to-service communication
- System diagnostics

### Health Module
- Service health monitoring
- Dependency health checks
- Readiness probes

## Database Entities

### Core Entities
- **Player** (`player.entity.ts`): Player profiles and account info
- **Wallet** (`wallet.entity.ts`): Player wallet balances by currency
- **Transaction** (`transaction.entity.ts`): All financial transactions
- **Session** (`session.entity.ts`): Player session tracking

### Betting Entities
- **Bet** (`bet.entity.ts`): Bet placements
- **GameRound** (`game-round.entity.ts`): Game round tracking

### Responsible Gaming Entities
- **PlayerLimit** (`player-limit.entity.ts`): Player-set limits
- **LimitChangeRequest** (`limit-change-request.entity.ts`): Limit modification requests
- **SelfExclusion** (`self-exclusion.entity.ts`): Self-exclusion records
- **ExclusionReversalRequest** (`exclusion-reversal-request.entity.ts`): Reversal requests
- **GamstopCheck** (`gamstop-check.entity.ts`): Gamstop verification records
- **RealityCheck** (`reality-check.entity.ts`): Reality check triggers
- **PlayerSession** (`player-session.entity.ts`): Session duration tracking

### Supporting Entities
- **KycDocument** (`kyc-document.entity.ts`): KYC documents
- **Referral** (`referral.entity.ts`): Referral tracking
- **AuditLog** (`audit-log.entity.ts`): Audit trail
- **Admin** (`admin.entity.ts`): Admin users

## Environment Variables

### Core Configuration
```bash
# Server
PORT=3000
NODE_ENV=production

# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=gammatrix_user
DB_PASSWORD=<secure_password>
DB_DATABASE=gammatrix_core
DB_SCHEMA=public
DB_SYNC=false
DB_LOGGING=false
DB_SSL=false
DB_DROP_SCHEMA=false

# JWT
JWT_SECRET=<shared_jwt_secret>

# Redis (Optional)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=<redis_password>

# Kafka
KAFKA_BROKER=kafka:9092
KAFKA_CLIENT_ID=gammatrix-core
KAFKA_GROUP_ID=gammatrix-core-consumer

# Auth Service
AUTH_SERVICE_URL=http://auth-service:3000
AUTH_SERVICE_INTERNAL_KEY=<internal_key>

# Bonus Engine
BONUS_ENGINE_URL=http://bonus-engine:8004

# Money Matrix
MONEY_MATRIX_URL=http://money-matrix:3005

# Responsible Gaming
GAMSTOP_API_URL=<gamstop_api_url>
GAMSTOP_API_KEY=<gamstop_key>
REALITY_CHECK_INTERVAL=3600000
SESSION_WARNING_THRESHOLD=5400000

# Limits
MIN_DEPOSIT=10
MAX_DEPOSIT=10000
MIN_WITHDRAWAL=20
MAX_WITHDRAWAL=50000
```

## Dependencies

### Internal Services
- **Auth Service**: Token validation and authentication
- **Bonus Engine**: Bonus allocation and wagering
- **Money Matrix**: Payment processing
- **Casino Engine**: Game session integration
- **Notification Gateway**: Alerts and notifications
- **Data Hub**: Event streaming and analytics

### External Services
- **Gamstop**: Self-exclusion registry (UK)
- **PostgreSQL**: Primary database
- **Redis**: Caching and session storage (optional)
- **Kafka**: Event streaming
- **S3/MinIO**: Document storage for KYC

## API Endpoints

### Player Management
- `POST /api/v1/player/register` - Register player
- `GET /api/v1/player/:id` - Get player profile
- `PUT /api/v1/player/:id` - Update profile
- `GET /api/v1/player/:id/status` - Get player status
- `PUT /api/v1/player/:id/status` - Update status (admin)

### Wallet Operations
- `GET /api/v1/wallet/:playerId` - Get wallet balance
- `POST /api/v1/wallet/credit` - Credit wallet
- `POST /api/v1/wallet/debit` - Debit wallet
- `GET /api/v1/wallet/:playerId/history` - Transaction history
- `POST /api/v1/wallet/lock` - Lock balance
- `POST /api/v1/wallet/unlock` - Unlock balance

### Transaction Management
- `GET /api/v1/transaction/:id` - Get transaction
- `GET /api/v1/transaction/player/:playerId` - Player transactions
- `POST /api/v1/transaction/reverse` - Reverse transaction

### Betting
- `POST /api/v1/betting/place` - Place bet
- `POST /api/v1/betting/settle` - Settle bet
- `GET /api/v1/betting/player/:playerId` - Bet history
- `GET /api/v1/betting/round/:roundId` - Game round details

### Responsible Gaming
- `GET /api/v1/responsible-gaming/limits/:playerId` - Get player limits
- `POST /api/v1/responsible-gaming/limits` - Set limit
- `PUT /api/v1/responsible-gaming/limits/:id` - Request limit change
- `POST /api/v1/responsible-gaming/self-exclude` - Self-exclude
- `POST /api/v1/responsible-gaming/exclusion-reversal` - Request reversal
- `GET /api/v1/responsible-gaming/gamstop-check/:playerId` - Check Gamstop
- `POST /api/v1/responsible-gaming/reality-check/:playerId` - Trigger reality check
- `GET /api/v1/responsible-gaming/session/:playerId` - Session duration

### KYC
- `POST /api/v1/kyc/upload` - Upload document
- `GET /api/v1/kyc/:playerId/documents` - List documents
- `PUT /api/v1/kyc/document/:id/verify` - Verify document (admin)
- `GET /api/v1/kyc/:playerId/status` - KYC status

### Session Management
- `POST /api/v1/session` - Create session
- `GET /api/v1/session/:id` - Get session
- `DELETE /api/v1/session/:id` - End session
- `GET /api/v1/session/player/:playerId` - Player sessions

### Referrals
- `POST /api/v1/referral/generate` - Generate referral code
- `POST /api/v1/referral/use` - Use referral code
- `GET /api/v1/referral/:playerId/stats` - Referral statistics

### Internal Endpoints
- `GET /api/v1/internal/player/:id` - Get player (internal)
- `POST /api/v1/internal/wallet/update` - Update wallet (internal)
- `GET /api/v1/internal/limits/:playerId` - Get limits (internal)

## Event Consumers

Consumes from Kafka:
- `bonus.bonus.completed` - Updates wallet with converted bonus
- `bonus.wagering.completed` - Unlocks wagering balance
- `money.deposit.completed` - Credits wallet
- `money.withdrawal.approved` - Debits wallet
- `game.round.completed` - Updates betting history

## Event Producers

Publishes to Kafka:
- `gammatrix.player.registered` - New player signup
- `gammatrix.player.verified` - KYC approved
- `gammatrix.wallet.credited` - Wallet credit
- `gammatrix.wallet.debited` - Wallet debit
- `gammatrix.bet.placed` - Bet placed
- `gammatrix.bet.settled` - Bet settled
- `gammatrix.limit.set` - Limit configured
- `gammatrix.self_exclusion.activated` - Self-exclusion triggered
- `gammatrix.session.started` - Session created
- `gammatrix.session.ended` - Session terminated

## Business Logic

### Wallet Operations
- **Credit**: Adds funds, creates transaction, publishes event
- **Debit**: Checks balance, subtracts funds, creates transaction
- **Lock**: Reserves funds for pending transactions (withdrawals)
- **Unlock**: Releases locked funds

### Transaction Idempotency
- Uses `idempotencyKey` to prevent duplicate processing
- Checks for existing transaction with same key
- Returns existing result if already processed

### Responsible Gaming Enforcement

#### Limit Types
- **Deposit Limit**: Daily/weekly/monthly deposit cap
- **Bet Limit**: Single bet size limit
- **Loss Limit**: Maximum loss in period
- **Session Time Limit**: Maximum session duration

#### Limit Change Requests
- Changes take 24-72 hours to apply (cooling period)
- Immediate decreases allowed
- Increases require approval wait time
- Player notified when change takes effect

#### Self-Exclusion
- **Temporary**: 24 hours, 1 week, 1 month, 3 months, 6 months
- **Permanent**: Irreversible (or requires manual review)
- **Gamstop**: UK-wide exclusion registry check
- Account locked during exclusion
- No marketing communications allowed
- Reversal requires cooling period and verification

#### Reality Checks
- Triggered at configured intervals (e.g., every hour)
- Shows session duration and net win/loss
- Player must acknowledge to continue
- Configurable per jurisdiction

### KYC Verification Flow
1. Player uploads documents (ID, proof of address)
2. Document stored securely (encrypted)
3. Admin/system reviews document
4. Status updated (approved/rejected)
5. Player notified
6. Withdrawal limits adjusted based on KYC level

## Security Features

### Global Guards
- **JwtAuthCentralizedGuard**: JWT validation
- **RolesCentralizedGuard**: RBAC enforcement
- **TenantValidationGuard**: Multi-tenant isolation

### Global Interceptors
- **AuditLogInterceptor**: Auto-captures POST/PUT/DELETE operations

### Required Headers
- `Authorization: Bearer <token>`
- `X-Tenant-Id: <tenant-uuid>`
- `X-Internal-Api-Key` (for internal endpoints)

### Data Protection
- Sensitive data encrypted at rest
- PII access logged
- GDPR compliance (data export, deletion)
- Session timeout enforcement

## Monitoring & Metrics

### Key Metrics
- Active players
- Wallet balance totals
- Transaction volume
- Transaction failure rate
- Bet volume and RTP
- Self-exclusion rate
- Limit breach attempts
- KYC completion rate
- Session duration averages

### Health Checks
- `GET /api/v1/health` - Service health
- Database connectivity
- Redis connectivity (if enabled)
- Kafka connectivity
- External service availability

## Scheduled Jobs

### Daily Jobs
- **Session Cleanup**: Remove expired sessions
- **Limit Reset**: Reset daily limits at midnight
- **Reality Check Triggers**: Check session durations
- **Self-Exclusion Check**: Validate exclusion periods

### Weekly/Monthly Jobs
- **Limit Reset**: Reset weekly/monthly limits
- **Wallet Reconciliation**: Compare balances with transaction log
- **Inactive Player Cleanup**: Archive old accounts

## Common Operations

### Register a Player
```bash
curl -X POST http://localhost:3000/api/v1/player/register \
  -H "Content-Type: application/json" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "email": "player@example.com",
    "password": "SecurePass123!",
    "firstName": "John",
    "lastName": "Doe",
    "dateOfBirth": "1990-01-01",
    "currency": "USD",
    "country": "US"
  }'
```

### Credit Player Wallet
```bash
curl -X POST http://localhost:3000/api/v1/wallet/credit \
  -H "Authorization: Bearer <admin_token>" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "playerId": "player-uuid",
    "amount": 100.00,
    "currency": "USD",
    "transactionType": "DEPOSIT",
    "reference": "deposit-123"
  }'
```

### Set Deposit Limit
```bash
curl -X POST http://localhost:3000/api/v1/responsible-gaming/limits \
  -H "Authorization: Bearer <player_token>" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "limitType": "DEPOSIT",
    "period": "DAILY",
    "amount": 100.00,
    "currency": "USD"
  }'
```

### Self-Exclude
```bash
curl -X POST http://localhost:3000/api/v1/responsible-gaming/self-exclude \
  -H "Authorization: Bearer <player_token>" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "duration": "6_MONTHS",
    "reason": "Need a break"
  }'
```

## Error Handling

Common errors:
- `400`: Invalid input or business rule violation
- `401`: Authentication failure
- `403`: Insufficient permissions or account restricted
- `404`: Resource not found
- `409`: Conflict (duplicate, insufficient balance)
- `422`: Limit exceeded or responsible gaming block
- `500`: Internal server error

## Deployment Notes

### Database Migrations
- Disable `DB_SYNC` in production
- Run migrations manually via TypeORM CLI
- Backup database before migrations

### Redis Dependency
- Optional (can run without)
- Improves performance for session caching
- Graceful degradation if unavailable

### Kafka Dependency
- Service starts without Kafka (logs warning)
- Events buffered and sent when available
- Consumer reconnects automatically

### Scaling
- Horizontally scalable (stateless with JWT)
- Database connection pooling configured
- Redis cluster support

## Compliance & Regulatory

### UKGC (UK Gambling Commission)
- Gamstop integration
- Reality checks
- Self-exclusion
- Deposit limits
- Time limits
- Loss limits

### MGA (Malta Gaming Authority)
- Player protection measures
- Responsible gaming tools
- Audit trail
- Transaction reporting

### GDPR
- Right to access (data export)
- Right to deletion
- Consent management
- Data minimization

## Future Enhancements

- AI-based fraud detection
- Advanced player segmentation
- Predictive responsible gaming interventions
- Blockchain wallet integration
- Cryptocurrency support
- Social features (friends, chat)
- Player journey analytics
- Personalized recommendations
