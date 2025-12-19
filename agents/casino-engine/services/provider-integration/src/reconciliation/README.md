# Game Round Reconciliation Module

This module implements GLI-19 §5 compliant financial reconciliation between the platform and game providers.

## Overview

The reconciliation module provides:

- **Automated Daily Reconciliation**: Runs at 2 AM to reconcile previous day's transactions
- **Manual Reconciliation**: REST API endpoints for on-demand reconciliation
- **Discrepancy Detection**: Identifies missing rounds and amount mismatches
- **Alert System**: Notifies operators when discrepancies exceed thresholds
- **Audit Trail**: Comprehensive logging of all reconciliation events

## Components

### GameRoundEntity

Database entity that tracks all game rounds:

```typescript
{
  roundId: string;          // Provider's round ID
  providerId: string;       // Game provider identifier
  playerId: string;         // Player identifier
  tenantId: string;         // Tenant/operator identifier
  totalBet: number;         // Total bet amount
  totalWin: number;         // Total win amount
  status: 'open' | 'closed' | 'cancelled';
  reconciled: boolean;      // Reconciliation status
  reconciledAt?: Date;      // When reconciled
}
```

### ReconciliationService

Core service that handles reconciliation logic:

- `reconcileRounds()` - Main reconciliation method
- `getReconciliationStats()` - Get reconciliation statistics
- `getUnreconciledRounds()` - Fetch unreconciled rounds
- `manuallyReconcile()` - Manually mark round as reconciled
- `generateAlert()` - Generate alerts for discrepancies

### ReconciliationController

REST API endpoints:

- `POST /api/reconciliation/run` - Trigger reconciliation
- `GET /api/reconciliation/stats/:providerId` - Get statistics
- `GET /api/reconciliation/unreconciled/:providerId` - Get unreconciled rounds
- `POST /api/reconciliation/manual/:roundId` - Manual reconciliation
- `POST /api/reconciliation/round` - Create/update round
- `POST /api/reconciliation/round/:roundId/close` - Close round

### ReconciliationScheduler

Automated scheduled jobs:

- **Daily Reconciliation**: 2 AM - Reconciles previous day
- **Weekly Summary**: Every Monday 9 AM - Generates weekly report
- **Hourly Check**: Every hour - Checks for old unreconciled rounds

## Usage

### Manual Reconciliation via API

```bash
curl -X POST http://localhost:3000/api/reconciliation/run \
  -H "Content-Type: application/json" \
  -d '{
    "providerId": "pragmatic",
    "startDate": "2024-01-01T00:00:00Z",
    "endDate": "2024-01-01T23:59:59Z"
  }'
```

### Response Format

```json
{
  "providerId": "pragmatic",
  "dateRange": {
    "startDate": "2024-01-01T00:00:00Z",
    "endDate": "2024-01-01T23:59:59Z"
  },
  "ourRounds": 1000,
  "providerRounds": 1000,
  "matched": 998,
  "discrepancies": [
    {
      "roundId": "round-123",
      "type": "amount_mismatch",
      "ourAmount": 10.00,
      "providerAmount": 10.50,
      "details": "Amount mismatch - Our bet: 10.00, Provider bet: 10.50"
    }
  ],
  "totalBetOurs": 50000.00,
  "totalBetProvider": 50000.00,
  "totalWinOurs": 25000.00,
  "totalWinProvider": 25000.00,
  "reconciliationDate": "2024-01-02T02:00:00Z"
}
```

## Discrepancy Types

1. **missing_ours** - Round exists in provider but not in our system
2. **missing_provider** - Round exists in our system but not in provider
3. **amount_mismatch** - Round amounts don't match between systems

## Alert Thresholds

Default alert thresholds (configurable):

- **Discrepancy Count**: 10 rounds
- **Amount Difference**: $100

Alert severity levels:

- **Low**: Within 1x threshold
- **Medium**: 2x threshold
- **High**: 5x threshold
- **Critical**: 10x threshold

## Provider Integration

Providers must implement the `getRoundHistory()` method in their adapter:

```typescript
class ProviderAdapter extends BaseProviderAdapter {
  async getRoundHistory(startDate: Date, endDate: Date): Promise<ProviderRound[]> {
    // Fetch rounds from provider API
    const response = await this.request('/reports/rounds', {
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString()
    });

    return response.rounds.map(round => ({
      roundId: round.id,
      playerId: round.playerId,
      gameId: round.gameId,
      totalBet: round.bet,
      totalWin: round.win,
      currency: round.currency,
      status: round.status,
      timestamp: new Date(round.timestamp)
    }));
  }
}
```

## Audit Events

All reconciliation activities are logged:

- `RECONCILIATION_STARTED` - When reconciliation begins
- `RECONCILIATION_COMPLETED` - When reconciliation completes
- `RECONCILIATION_DISCREPANCY` - When discrepancy is found
- `ROUND_CREATED` - When round is created
- `ROUND_CLOSED` - When round is closed
- `ROUND_RECONCILED` - When round is marked as reconciled
- `MANUAL_RECONCILIATION` - When manual reconciliation occurs
- `RECONCILIATION_ALERT_TRIGGERED` - When alert is generated

## Database Migration

Create the game_rounds table:

```sql
CREATE TABLE game_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id VARCHAR(255) NOT NULL,
  game_id VARCHAR(255) NOT NULL,
  provider_id VARCHAR(100) NOT NULL,
  player_id VARCHAR(255) NOT NULL,
  tenant_id VARCHAR(100) NOT NULL,
  session_id VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  total_bet DECIMAL(18, 2) DEFAULT 0,
  total_win DECIMAL(18, 2) DEFAULT 0,
  net_result DECIMAL(18, 2) DEFAULT 0,
  currency VARCHAR(3) NOT NULL,
  used_bonus_funds BOOLEAN DEFAULT false,
  bonus_id VARCHAR(255),
  bonus_contribution DECIMAL(18, 2),
  started_at TIMESTAMP NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMP,
  metadata JSONB,
  reconciled BOOLEAN DEFAULT false,
  reconciled_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_game_rounds_round_provider ON game_rounds(round_id, provider_id);
CREATE INDEX idx_game_rounds_player_tenant_status ON game_rounds(player_id, tenant_id, status);
CREATE INDEX idx_game_rounds_provider_started ON game_rounds(provider_id, started_at);
```

## Testing

Run tests:

```bash
npm test reconciliation.service.spec.ts
```

## Configuration

Environment variables:

- `RECONCILIATION_ENABLED` - Enable/disable automated reconciliation (default: true)
- `RECONCILIATION_ALERT_THRESHOLD_COUNT` - Discrepancy count threshold (default: 10)
- `RECONCILIATION_ALERT_THRESHOLD_AMOUNT` - Amount difference threshold (default: 100)

## Compliance

This implementation satisfies:

- **GLI-19 §5** - Financial reconciliation requirements
- **Audit trail** - Complete transaction history
- **Accuracy** - Automated discrepancy detection
- **Timeliness** - Daily automated reconciliation
