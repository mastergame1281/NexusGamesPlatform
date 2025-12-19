# Responsible Gaming Module

This module implements responsible gaming features for the GamMatrix Core service, ensuring compliance with GLI-19 §2.8 requirements for player activity statements.

## Features

### Activity Statements

Players can access detailed activity statements showing their gambling history for any period up to 12 months.

**Endpoint:** `GET /api/players/:playerId/activity-statement`

**Query Parameters:**
- `from` (required): Start date in ISO 8601 format (e.g., "2024-01-01")
- `to` (required): End date in ISO 8601 format (e.g., "2024-01-31")

**Authorization:**
- Players can only access their own activity statements
- Admins can access statements for players in their tenant
- Super admins can access any player's statement
- Service accounts can access any player's statement

**Response includes:**
- **Summary:** Aggregated financial metrics
  - Total deposits
  - Total withdrawals
  - Total wagered
  - Total won
  - Net position (deposits - withdrawals + won - wagered)
  - Total session time (in minutes)

- **Deposits:** List of all completed deposits in the period
- **Withdrawals:** List of all completed withdrawals in the period
- **Gaming Activity:** List of all settled game rounds with bet amounts, win amounts, and net results
- **Bonuses:** List of all bonuses awarded in the period

## Implementation Details

### Service: ActivityStatementService

**Location:** `src/modules/responsible-gaming/services/activity-statement.service.ts`

**Key Methods:**
- `generateActivityStatement(playerId, tenantId, dateRange, ipAddress?, userAgent?)`: Generates a complete activity statement

**Features:**
- **Tenant Isolation:** All queries are scoped to the player's wallets, ensuring tenant data isolation
- **Date Range Validation:** Maximum 12-month period, cannot exceed current date
- **Session Time Calculation:** Aggregates session durations from session tracking
- **Audit Logging:** Logs `ACTIVITY_STATEMENT_GENERATED` event for compliance

### Controller: ResponsibleGamingController

**Location:** `src/modules/responsible-gaming/responsible-gaming.controller.ts`

**Routes:**
- `GET /api/players/:playerId/activity-statement` - Generate activity statement

**Guards:**
- `PlayerAccessGuard` - Ensures users can only access authorized player data
- `JwtAuthCentralizedGuard` (global) - Validates authentication

### DTOs

**Location:** `src/modules/responsible-gaming/dto/activity-statement.dto.ts`

- `DateRangeDto` - Date range for the statement period
- `ActivityStatementDto` - Complete activity statement response
- `ActivityStatementSummaryDto` - Summary of financial activity
- `TransactionSummaryDto` - Individual transaction details
- `GameActivitySummaryDto` - Individual game round details
- `BonusSummaryDto` - Individual bonus details
- `GetActivityStatementQueryDto` - Query parameters for the endpoint

## Data Sources

The service aggregates data from multiple sources:

1. **Transactions** - Deposits and withdrawals from the `transactions` table
2. **Game Rounds** - Gaming activity from the `game_rounds` table
3. **Sessions** - Session time calculation from the `sessions` table
4. **Bonuses** - Bonus awards from the `transactions` table (type: BONUS_AWARD)

All queries include tenant isolation through the player's wallet IDs.

## Audit Logging

Every activity statement generation is logged with:
- Action: `ACTIVITY_STATEMENT_GENERATED`
- Entity Type: `ActivityStatement`
- Entity ID: Player ID
- Metadata: Date range and summary data
- IP Address and User Agent (when available)

## Compliance

This implementation satisfies GLI-19 §2.8 requirements by:
- ✅ Providing detailed gambling history
- ✅ Including all deposits, withdrawals, bets, and wins
- ✅ Showing net position
- ✅ Including session time
- ✅ Supporting up to 12-month historical periods
- ✅ Audit logging for regulatory compliance

## Testing

Run tests with:
```bash
npm test -- activity-statement.service.spec.ts
```

Tests cover:
- Player validation and tenant isolation
- Date range validation
- Empty statements for players with no activity
- Correct calculation of summary metrics
- Audit logging

## Example Usage

### Player accessing their own statement

```bash
GET /api/players/123e4567-e89b-12d3-a456-426614174000/activity-statement?from=2024-01-01&to=2024-01-31
Authorization: Bearer <player-jwt-token>
```

### Admin accessing player statement

```bash
GET /api/players/123e4567-e89b-12d3-a456-426614174000/activity-statement?from=2024-01-01&to=2024-01-31
Authorization: Bearer <admin-jwt-token>
X-Tenant-Id: tenant-123
```

### Example Response

```json
{
  "playerId": "123e4567-e89b-12d3-a456-426614174000",
  "tenantId": "tenant-123",
  "period": {
    "from": "2024-01-01",
    "to": "2024-01-31"
  },
  "generatedAt": "2024-02-01T10:30:00Z",
  "summary": {
    "totalDeposits": 500.00,
    "totalWithdrawals": 200.00,
    "totalWagered": 1500.00,
    "totalWon": 1350.00,
    "netPosition": 150.00,
    "totalSessionTime": 240
  },
  "deposits": [
    {
      "id": "txn-1",
      "type": "DEPOSIT",
      "amount": 500.00,
      "currency": "USD",
      "status": "COMPLETED",
      "paymentMethod": "CREDIT_CARD",
      "paymentProvider": "STRIPE",
      "createdAt": "2024-01-15T14:30:00Z"
    }
  ],
  "withdrawals": [
    {
      "id": "txn-2",
      "type": "WITHDRAWAL",
      "amount": 200.00,
      "currency": "USD",
      "status": "COMPLETED",
      "paymentMethod": "BANK_TRANSFER",
      "createdAt": "2024-01-25T16:45:00Z"
    }
  ],
  "gamingActivity": [
    {
      "id": "round-1",
      "gameCode": "SLOT001",
      "gameName": "Mega Jackpot Slots",
      "gameType": "SLOT",
      "provider": "PRAGMATIC",
      "totalBetAmount": 10.00,
      "totalWinAmount": 25.00,
      "netResult": 15.00,
      "currency": "USD",
      "isFreeRound": false,
      "startedAt": "2024-01-20T12:00:00Z",
      "settledAt": "2024-01-20T12:01:30Z"
    }
  ],
  "bonuses": [
    {
      "id": "bonus-1",
      "description": "Welcome Bonus",
      "amount": 50.00,
      "currency": "USD",
      "awardedAt": "2024-01-15T15:00:00Z"
    }
  ]
}
```

## GAMSTOP Integration

### Overview

GAMSTOP is the UK's national self-exclusion scheme for online gambling. This module integrates with GAMSTOP to check if UK players are self-excluded before allowing registration, login, or deposits.

**GLI-19 §2.6 Compliance**

### Features

- **Tenant-Configurable**: Enable GAMSTOP checks per tenant
- **Multi-Point Checks**: Checks on registration, login, deposit, and manual admin checks
- **Audit Trail**: Complete audit logging for all GAMSTOP checks
- **Mock & Real Providers**: Support for testing (mock) and production (API) providers
- **UK Players Only**: Automatically checks player country and only queries UK players

### API Endpoints

#### POST /api/gamstop/check
Perform a manual GAMSTOP check on a player (Admin/Compliance only)

**Request:**
```json
{
  "playerId": "123e4567-e89b-12d3-a456-426614174000",
  "reason": "MANUAL_CHECK"
}
```

**Response:**
```json
{
  "isExcluded": false,
  "checkId": "gamstop-check-uuid",
  "status": "NOT_EXCLUDED",
  "exclusionEndDate": null,
  "checkedAt": "2024-12-14T10:30:00Z",
  "matchConfidence": 0
}
```

#### GET /api/gamstop/players/:playerId/history
Get GAMSTOP check history for a player

**Query Parameters:**
- `limit` (optional): Number of records to return (default: 10)

**Response:**
```json
[
  {
    "id": "check-uuid",
    "checkId": "gamstop-check-uuid",
    "playerId": "player-uuid",
    "reason": "REGISTRATION",
    "status": "NOT_EXCLUDED",
    "isExcluded": false,
    "exclusionEndDate": null,
    "createdAt": "2024-12-14T10:30:00Z"
  }
]
```

#### GET /api/gamstop/players/:playerId/latest
Get the most recent GAMSTOP check for a player

#### GET /api/gamstop/health
Check GAMSTOP API health status

### Configuration

Environment variables:

```bash
# Enable/disable GAMSTOP
GAMSTOP_USE_MOCK=true  # Use mock provider (default: true for dev/test)

# Comma-separated list of tenant IDs with GAMSTOP enabled
# Leave empty to enable for all tenants
GAMSTOP_ENABLED_TENANTS=tenant-uk-1,tenant-uk-2

# Production API settings (for real provider)
GAMSTOP_API_URL=https://api.gamstop.co.uk/v1
GAMSTOP_API_KEY=your-api-key-here
GAMSTOP_TIMEOUT=5000  # Request timeout in milliseconds
```

### Integration Points

#### Player Registration

```typescript
// In player registration flow
const gamstopResult = await gamstopService.checkPlayer(
  playerId,
  tenantId,
  GamstopCheckReason.REGISTRATION,
  ipAddress,
  userAgent,
);

if (gamstopResult.isExcluded) {
  throw new ForbiddenException('Player is excluded from GAMSTOP');
}
```

#### Player Login

```typescript
// In authentication flow
const gamstopResult = await gamstopService.checkPlayer(
  playerId,
  tenantId,
  GamstopCheckReason.LOGIN,
  ipAddress,
  userAgent,
);

if (gamstopResult.isExcluded) {
  throw new ForbiddenException('Account is excluded from GAMSTOP');
}
```

#### Deposit

```typescript
// Before processing deposit
const gamstopResult = await gamstopService.checkPlayer(
  playerId,
  tenantId,
  GamstopCheckReason.DEPOSIT,
  ipAddress,
  userAgent,
);

if (gamstopResult.isExcluded) {
  throw new ForbiddenException('Cannot deposit - GAMSTOP exclusion active');
}
```

### Database Schema

#### gamstop_checks

Stores audit trail for all GAMSTOP checks:

| Column | Type | Description |
|--------|------|-------------|
| id | uuid | Primary key |
| checkId | string | Unique GAMSTOP check ID |
| playerId | uuid | Player ID |
| tenantId | string | Tenant ID |
| reason | enum | Reason for check (REGISTRATION, LOGIN, DEPOSIT, etc.) |
| status | enum | Exclusion status (NOT_EXCLUDED, EXCLUDED, ERROR) |
| isExcluded | boolean | Whether player is excluded |
| exclusionEndDate | timestamp | Date exclusion ends (null if permanent) |
| matchConfidence | decimal | Match confidence score (0-100) |
| requestData | jsonb | Request payload sent to GAMSTOP |
| responseData | jsonb | Response from GAMSTOP API |
| errorMessage | string | Error message if check failed |
| ipAddress | inet | IP address of requester |
| userAgent | string | User agent of requester |
| createdAt | timestamp | Check timestamp |

### Mock Provider

The mock provider simulates GAMSTOP behavior for testing:

**Mock Excluded Emails:**
- john.doe@test.com
- excluded.player@test.com
- test.excluded@gamstop.com

Any player with these emails will return `isExcluded: true` in mock mode.

### Testing

Run GAMSTOP service tests:

```bash
npm test -- gamstop.service.spec.ts
```

Test coverage includes:
- UK player checks (excluded and not excluded)
- Non-UK player skipping
- Check history retrieval
- Latest check retrieval
- Health checks
- Tenant configuration

### Audit Logging

All GAMSTOP checks are logged with:
- Action: `GAMSTOP_CHECK_PERFORMED`
- Entity Type: `GamstopCheck`
- Entity ID: Check ID
- Metadata: Reason, status, match confidence
- Player ID, Tenant ID, IP Address, User Agent

### Production Deployment

**Important:** Before enabling real GAMSTOP integration:

1. Obtain GAMSTOP operator credentials
2. Review GAMSTOP API documentation
3. Complete GAMSTOP certification process
4. Configure production API endpoint and credentials
5. Set `GAMSTOP_USE_MOCK=false` in production
6. Test thoroughly in staging environment
7. Monitor error rates and API performance

### Future Enhancements

Potential future additions to the responsible gaming module:
- Export activity statements as PDF
- Email activity statements to players
- Scheduled automatic statement generation
- Additional responsible gaming features (deposit limits tracking, reality checks, etc.)
- ROFUS integration (Denmark)
- CRUKS integration (Netherlands)
- Spelpaus integration (Sweden)
