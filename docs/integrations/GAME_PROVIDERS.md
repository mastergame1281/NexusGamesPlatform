# Game Provider Integrations

## Overview

NexusGamesPlatform integrates with game providers through the **aggregator-integration** service, which acts as a bridge between the platform and multiple game aggregators. The primary integration is with **GSC (Game Service Cloud)**, which provides access to 100+ game providers.

## GSC (Game Service Cloud) Integration

### Configuration

GSC integration requires the following environment variables:

```bash
# GSC Credentials
GSC_OPERATOR_CODE=your_operator_code
GSC_SECRET_KEY=your_secret_key

# GSC Environment
GSC_ENVIRONMENT=staging|production

# Endpoints
GSC_BASE_URL=https://staging.gsimw.com  # or https://api.gsimw.com for production

# Security
GSC_IP_WHITELIST=comma,separated,ip,addresses

# Callbacks
GSC_CALLBACK_URL=https://your-platform.com/seamless
```

### Authentication Method

GSC uses **MD5 signature-based authentication** with different formats for different API types:

#### Operator APIs (Outgoing Calls)
- **Format**: `md5(request_time + secret_key + action + operator_code)`
- **Used for**: Launch game, get games, get products, create free rounds

#### Wallet/Callback APIs (Incoming Calls)
- **Format**: `md5(operator_code + request_time + action + secret_key)`
- **Used for**: Balance, withdraw, deposit, push bet data callbacks

#### Request Time Formats
- **POST APIs** (launch, free rounds): Seconds timestamp
- **GET APIs** (games, products, wagers): Milliseconds timestamp

### Supported Game Providers (via GSC)

GSC provides access to 100+ providers across multiple product codes:

#### Slots & Casino Games
- **Evolution Gaming** (1002, 1173) - Asia & LATAM
- **Pragmatic Play** (1006)
- **PG Soft** (1007, 1207)
- **CQ9** (1009)
- **JDB** (1085)
- **JILI** (1091)
- **Habanero** (1008, 1197)
- **Microgaming** (1003)
- **NetEnt** (1168, 1174) - Asia & LATAM
- **Red Tiger** (1169, 1175) - Asia & LATAM
- **Big Time Gaming** (1167, 1177)
- **No Limit City** (1166, 1176)
- **Hacksaw** (1153)
- **Spribe** (1138)
- **BGaming** (1058)
- **Booongo** (1070)
- **Endorphina** (1186)
- Many more (50+ slot providers)

#### Live Casino
- **Evolution Gaming** (1002, 1173)
- **BigGaming** (1004)
- **Playtech** (1011, 1242)
- **YeeBet** (1016)
- **WM Casino** (1020)
- **Sexy Gaming** (1022)
- **Dream Gaming** (1052)
- **SA Gaming** (1185)
- **AI Live Casino** (1149)
- **Pretty Gaming** (1194)

#### Sports Betting
- **SBO Sports** (1012)
- **SABA** (1046)
- **WBET** (1040)
- **FB Sports** (1183)
- **Digitain** (1164)
- **1XBET** (1152)
- **Panda Sports** (1229)

#### Other Categories
- **Fishing Games**: Fachai, JDB, JILI
- **Esports**: Various providers
- **Lottery**: Multiple providers
- **Virtual Sports**: Multiple providers

### Key API Endpoints

#### Game Launch Flow

**1. Launch Specific Game**
```http
POST /api/v1/launch/game
Authorization: Bearer {jwt_token}
Content-Type: application/json

{
  "gameId": "game_code",
  "playerIp": "123.45.67.89",
  "language": "en",
  "platform": "desktop|mobile",
  "returnUrl": "https://your-platform.com/lobby",
  "currency": "USD"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "url": "https://game-provider.com/launch?token=...",
    "sessionId": "session_id"
  }
}
```

**2. Launch Product (Sports/No Game Code)**
```http
POST /api/v1/launch/product
Authorization: Bearer {jwt_token}

{
  "productCode": 1012,
  "gameType": "SPORT_BOOK",
  "playerIp": "123.45.67.89",
  "language": "en",
  "platform": "desktop"
}
```

**3. Launch Super Lobby**
```http
POST /api/v1/launch/super-lobby
Authorization: Bearer {jwt_token}

{
  "playerIp": "123.45.67.89",
  "language": "en",
  "platform": "desktop",
  "returnUrl": "https://your-platform.com/lobby"
}
```

#### Game Management

**Get Available Products**
```http
GET /api/v1/sync/products
Authorization: Bearer {jwt_token}
```

**Get Games by Product**
```http
GET /api/v1/sync/games?productCode=1006&gameType=SLOT
Authorization: Bearer {jwt_token}
```

**Sync Game Catalog**
```http
POST /api/v1/sync/catalog
Authorization: Bearer {jwt_token}

{
  "productCodes": [1006, 1007, 1009],
  "force": false
}
```

### Seamless Wallet Callbacks

GSC calls these endpoints to manage player balance during gameplay:

**Callback Base URL**: `https://your-platform.com/seamless`

#### 1. Balance Check
```http
POST /seamless/balance
Content-Type: application/json

{
  "operator_code": "your_operator_code",
  "request_time": 1234567890,
  "sign": "md5_signature",
  "currency": "USD",
  "batch_requests": [
    {
      "member_account": "player_username",
      "product_code": 1006
    }
  ]
}
```

**Response:**
```json
{
  "data": [
    {
      "member_account": "player_username",
      "product_code": 1006,
      "balance": 100.50,
      "code": 0,
      "message": ""
    }
  ]
}
```

#### 2. Withdraw (Deduct Balance)
```http
POST /seamless/withdraw
Content-Type: application/json

{
  "operator_code": "your_operator_code",
  "request_time": 1234567890,
  "sign": "md5_signature",
  "currency": "USD",
  "batch_requests": [
    {
      "member_account": "player_username",
      "product_code": 1006,
      "amount": 10.00,
      "round_id": "round_123",
      "transaction_id": "txn_456",
      "type": 1  // 1=BET, 2=TIP
    }
  ]
}
```

**Response:**
```json
{
  "data": [
    {
      "member_account": "player_username",
      "product_code": 1006,
      "before_balance": 100.50,
      "balance": 90.50,
      "code": 0,
      "message": ""
    }
  ]
}
```

#### 3. Deposit (Credit Winnings)
```http
POST /seamless/deposit
Content-Type: application/json

{
  "operator_code": "your_operator_code",
  "request_time": 1234567890,
  "sign": "md5_signature",
  "currency": "USD",
  "batch_requests": [
    {
      "member_account": "player_username",
      "product_code": 1006,
      "amount": 50.00,
      "round_id": "round_123",
      "transaction_id": "txn_789",
      "type": 1  // 1=WIN, 2=REFUND, 3=TIP_REFUND
    }
  ]
}
```

#### 4. Push Bet Data
```http
POST /seamless/pushbetdata
Content-Type: application/json

{
  "operator_code": "your_operator_code",
  "request_time": 1234567890,
  "sign": "md5_signature",
  "wagers": [
    {
      "code": "wager_code",
      "member_account": "player_username",
      "product_code": 1006,
      "game_code": "game_123",
      "game_type": "SLOT",
      "currency": "USD",
      "bet_amount": 10.00,
      "valid_bet_amount": 10.00,
      "prize_amount": 50.00,
      "tip_amount": 0,
      "status": 2,  // 1=PENDING, 2=SETTLED, 3=CANCELLED
      "bet_at": "2025-01-15T10:30:00Z",
      "settled_at": "2025-01-15T10:30:15Z",
      "round_id": "round_123"
    }
  ]
}
```

**Response:**
```json
{
  "code": 0,
  "message": ""
}
```

### Security Requirements

#### IP Whitelisting
Configure GSC IP addresses in `GSC_IP_WHITELIST`:
```bash
GSC_IP_WHITELIST=123.45.67.89,98.76.54.32
```

#### Signature Verification
All incoming callbacks are verified using:
1. Operator code validation
2. Request timestamp validation (5-minute window)
3. MD5 signature verification
4. IP whitelist check

**Guards**: `GscCallbackAuthGuard` at `callback/callback-auth.guard.ts`

### Free Rounds & Bonuses

#### Create Free Round
```http
POST /api/v1/launch/freeround
Authorization: Bearer {jwt_token}

{
  "playerId": "player_id",
  "bonusId": "bonus_123",
  "gameIds": ["game_1", "game_2"],
  "rounds": 10,
  "betValues": [
    {
      "betPerLine": 0.10,
      "totalBetAmount": 1.00,
      "currency": "USD"
    }
  ],
  "currency": "USD"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "bonusCode": "gsc_bonus_code_xyz"
  }
}
```

#### Cancel Free Round
```http
POST /api/v1/launch/freeround/cancel

{
  "playerId": "player_id",
  "bonusId": "bonus_123"
}
```

#### Get Player Free Rounds
```http
GET /api/v1/launch/freeround/player/{playerId}?currency=USD&productCode=1006&gameType=SLOT
```

### Currency Handling

GSC uses special currency codes for certain Asian currencies with 1:1000 ratio:

| Internal | GSC Code | Ratio |
|----------|----------|-------|
| IDR      | IDR2     | 1:1000|
| VND      | VND2     | 1:1000|
| KRW      | KRW2     | 1:1000|
| MMK      | MMK2     | 1:1000|
| USD      | USD      | 1:1   |
| EUR      | EUR      | 1:1   |
| GBP      | GBP      | 1:1   |

**Currency conversion is handled automatically by `GscCurrencyService`**

### Wagering & Reporting

#### Get Wager List
```http
GET /api/v1/sync/wagers?startTime=2025-01-01T00:00:00Z&endTime=2025-01-02T00:00:00Z&pageSize=5000
Authorization: Bearer {jwt_token}
```

#### Get Single Wager
```http
GET /api/v1/sync/wagers/{wagerCode}
Authorization: Bearer {jwt_token}
```

#### Get Game History URL
```http
GET /api/v1/launch/history/{wagerCode}
Authorization: Bearer {jwt_token}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "url": "https://game-history.gsimw.com/..."
  }
}
```

#### Get Wagering Summary
```http
GET /api/v1/launch/wagering/{playerId}?startDate=2025-01-01&endDate=2025-01-31
Authorization: Bearer {jwt_token}
```

### Game Types

GSC supports the following game types:

- `SLOT` - Slot machines
- `LIVE_CASINO` - Live dealer games
- `LIVE_CASINO_PREMIUM` - Premium live casino
- `SPORT_BOOK` - Sports betting
- `VIRTUAL_SPORT` - Virtual sports
- `LOTTERY` - Lottery games
- `QIPAI` - Card games (Chinese)
- `P2P` - Peer-to-peer games
- `FISHING` - Fishing games
- `COCK_FIGHTING` - Cockfighting
- `BONUS` - Bonus games
- `ESPORT` - Esports betting
- `POKER` - Poker games
- `OTHERS` - Other game types

### Reconciliation

The platform performs automatic reconciliation of game transactions:

- **Frequency**: Hourly
- **Mechanism**: Pull wagers from GSC API, compare with local transactions
- **Discrepancy Detection**: Automatic flagging of mismatches
- **Service**: `ReconciliationScheduler` at `reconciliation/reconciliation.scheduler.ts`

### Error Codes

#### GSC Error Codes (Wallet Callbacks)
- `0` - SUCCESS
- `1` - INVALID_SIGNATURE
- `2` - INVALID_OPERATOR
- `3` - INSUFFICIENT_BALANCE
- `4` - DUPLICATE_TRANSACTION
- `5` - PLAYER_NOT_FOUND
- `6` - TRANSACTION_NOT_FOUND
- `7` - INTERNAL_ERROR

#### GSC Carrier Codes (Operator APIs)
- `200` - SUCCESS (for operator API responses)
- `400` - BAD_REQUEST
- `401` - UNAUTHORIZED
- `403` - FORBIDDEN
- `500` - INTERNAL_ERROR

### Data Flow

```
┌─────────────┐
│   Player    │
└──────┬──────┘
       │ 1. Launch game
       ▼
┌─────────────────┐
│   Platform API  │
└────────┬────────┘
         │ 2. Request launch URL
         ▼
┌──────────────────────┐
│ Aggregator Service   │
│ (GSC Adapter)        │
└────────┬─────────────┘
         │ 3. POST /launch-game
         ▼
┌──────────────────────┐
│   GSC API            │
└────────┬─────────────┘
         │ 4. Return game URL
         ▼
┌──────────────────────┐
│   Game Provider      │
│   (Evolution, etc)   │
└────────┬─────────────┘
         │ 5. During gameplay
         ▼
┌──────────────────────┐
│   GSC Seamless       │
│   Wallet Callbacks   │
└────────┬─────────────┘
         │ 6. Balance/Withdraw/Deposit
         ▼
┌──────────────────────┐
│   Platform Wallet    │
└──────────────────────┘
```

### Service Architecture

```
agents/casino-engine/services/aggregator-integration/
├── src/
│   ├── aggregator/
│   │   ├── gsc/
│   │   │   ├── gsc.adapter.ts          # Main GSC API client
│   │   │   ├── gsc.config.ts           # Configuration & constants
│   │   │   ├── gsc.types.ts            # TypeScript types
│   │   │   ├── gsc-signature.util.ts   # Signature generation
│   │   │   └── gsc-currency.service.ts # Currency conversion
│   │   └── base-aggregator.adapter.ts  # Base adapter interface
│   ├── callback/
│   │   ├── seamless-wallet.controller.ts # Callback endpoints
│   │   ├── seamless-wallet.service.ts    # Wallet logic
│   │   ├── callback-auth.guard.ts        # Security guard
│   │   └── gsc-transaction.validator.ts  # Transaction validation
│   ├── launch/
│   │   ├── launch.controller.ts          # Launch endpoints
│   │   ├── game-launch.service.ts        # Launch orchestration
│   │   ├── gsc-freeround.service.ts      # Free rounds
│   │   └── gsc-wagering.service.ts       # Wagering stats
│   ├── sync/
│   │   ├── sync.controller.ts            # Sync endpoints
│   │   └── game-sync.service.ts          # Game catalog sync
│   └── reconciliation/
│       ├── reconciliation.service.ts     # Reconciliation logic
│       └── reconciliation.scheduler.ts   # Scheduled jobs
```

## Evolution Gaming (Direct Integration)

While Evolution is available through GSC, the platform can also integrate directly:

### Configuration
```bash
EVOLUTION_API_KEY=your_api_key
EVOLUTION_CASINO_KEY=your_casino_key
EVOLUTION_ENVIRONMENT=staging|production
```

### Direct vs GSC Integration

| Feature | GSC | Direct |
|---------|-----|--------|
| Setup Complexity | Low | High |
| Provider Access | 100+ | 1 |
| Revenue Share | GSC fee | Direct |
| Support | GSC handles | Direct contract |
| Recommended | Multi-provider | Evolution-only |

## Testing

### Test Endpoints
```bash
# Health check
GET /api/v1/health

# Get products (staging)
GET /api/v1/sync/products

# Test game launch (requires auth)
POST /api/v1/launch/game
Authorization: Bearer {test_token}
```

### Callback Testing
Use tools like ngrok to expose local callback endpoints:
```bash
ngrok http 3000
# Update GSC_CALLBACK_URL to ngrok URL
```

## Monitoring

### Key Metrics
- Launch success rate
- Callback response time
- Signature verification failures
- Balance sync accuracy
- Reconciliation discrepancies

### Logs
```bash
# Watch aggregator logs
docker logs -f aggregator-integration

# Filter by component
docker logs aggregator-integration | grep "LaunchController"
docker logs aggregator-integration | grep "SeamlessWallet"
```

## Support & Resources

- **GSC Documentation**: Contact GSC for API v2.0.5 documentation
- **Platform Codebase**: `agents/casino-engine/services/aggregator-integration`
- **Testing**: Use staging environment first
- **Contact**: Platform engineering team for integration support
