# Reconciliation Module Architecture

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        RECONCILIATION MODULE                             │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                           API LAYER                                      │
├─────────────────────────────────────────────────────────────────────────┤
│  ReconciliationController                                                │
│  ┌──────────────────────────────────────────────────────────────┐       │
│  │  POST /api/reconciliation/run                                 │       │
│  │  GET  /api/reconciliation/stats/:providerId                   │       │
│  │  GET  /api/reconciliation/unreconciled/:providerId            │       │
│  │  POST /api/reconciliation/manual/:roundId                     │       │
│  │  POST /api/reconciliation/round                               │       │
│  │  POST /api/reconciliation/round/:roundId/close                │       │
│  └──────────────────────────────────────────────────────────────┘       │
└────────────────────────────┬────────────────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────────────────┐
│                        SERVICE LAYER                                     │
├─────────────────────────────────────────────────────────────────────────┤
│  ReconciliationService                                                   │
│  ┌──────────────────────────────────────────────────────────────┐       │
│  │  reconcileRounds()      - Main reconciliation logic           │       │
│  │  fetchOurRounds()       - Get rounds from database            │       │
│  │  fetchProviderRounds()  - Get rounds from provider            │       │
│  │  compareRounds()        - Identify discrepancies              │       │
│  │  generateAlert()        - Create alerts                       │       │
│  │  getReconciliationStats() - Generate statistics               │       │
│  └──────────────────────────────────────────────────────────────┘       │
└───────────┬──────────────────────────────────────┬──────────────────────┘
            │                                       │
┌───────────▼─────────────┐            ┌───────────▼─────────────────────┐
│   DATABASE LAYER        │            │   PROVIDER INTEGRATION          │
├─────────────────────────┤            ├─────────────────────────────────┤
│  GameRoundEntity        │            │  AdapterService                 │
│  ┌─────────────────┐    │            │  ┌───────────────────────────┐  │
│  │ roundId         │    │            │  │ getAdapter(providerId)    │  │
│  │ providerId      │    │            │  │ ↓                         │  │
│  │ playerId        │    │            │  │ BaseProviderAdapter       │  │
│  │ tenantId        │    │            │  │   getRoundHistory()       │  │
│  │ totalBet        │    │            │  │ ↓                         │  │
│  │ totalWin        │    │            │  │ PragmaticAdapter          │  │
│  │ status          │    │            │  │ EvolutionAdapter          │  │
│  │ reconciled      │    │            │  │ ...                       │  │
│  │ reconciledAt    │    │            │  └───────────────────────────┘  │
│  └─────────────────┘    │            └─────────────────────────────────┘
└─────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                      SCHEDULER LAYER                                     │
├─────────────────────────────────────────────────────────────────────────┤
│  ReconciliationScheduler                                                 │
│  ┌──────────────────────────────────────────────────────────────┐       │
│  │  @Cron('0 2 * * *')   Daily Reconciliation                   │       │
│  │  @Cron('0 9 * * 1')   Weekly Summary                         │       │
│  │  @Cron('0 * * * *')   Hourly Unreconciled Check              │       │
│  └──────────────────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                        AUDIT LAYER                                       │
├─────────────────────────────────────────────────────────────────────────┤
│  AuditLogger                                                             │
│  ┌──────────────────────────────────────────────────────────────┐       │
│  │  RECONCILIATION_STARTED                                       │       │
│  │  RECONCILIATION_COMPLETED                                     │       │
│  │  RECONCILIATION_DISCREPANCY                                   │       │
│  │  ROUND_CREATED / ROUND_CLOSED / ROUND_RECONCILED             │       │
│  │  MANUAL_RECONCILIATION                                        │       │
│  │  RECONCILIATION_ALERT_TRIGGERED                               │       │
│  └──────────────────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────────────────┘
```

## Data Flow - Reconciliation Process

```
┌─────────────┐
│   Trigger   │ (Manual API call or Scheduled Job)
└──────┬──────┘
       │
       ▼
┌─────────────────────────────────────────────────┐
│ ReconciliationService.reconcileRounds()         │
│ - providerId: "pragmatic"                       │
│ - dateRange: { start, end }                     │
└──────┬──────────────────────────────────────────┘
       │
       ├─────────────────────┬─────────────────────┐
       │                     │                     │
       ▼                     ▼                     ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ Audit Event  │    │  Fetch Our   │    │Fetch Provider│
│  STARTED     │    │   Rounds     │    │   Rounds     │
└──────────────┘    └──────┬───────┘    └──────┬───────┘
                           │                    │
                    ┌──────▼──────┐      ┌──────▼──────┐
                    │  Database   │      │  Provider   │
                    │   Query     │      │  API Call   │
                    │ GameRound   │      │getRoundHist │
                    │  Entity     │      │   ory()     │
                    └──────┬──────┘      └──────┬──────┘
                           │                    │
                           └────────┬───────────┘
                                    │
                           ┌────────▼─────────┐
                           │  Compare Rounds  │
                           │  - Create Maps   │
                           │  - Match by ID   │
                           │  - Compare Amt   │
                           └────────┬─────────┘
                                    │
                ┌───────────────────┼───────────────────┐
                │                   │                   │
         ┌──────▼─────┐      ┌──────▼──────┐    ┌──────▼──────┐
         │  Matched   │      │ Discrepancy │    │   Totals    │
         │   Rounds   │      │  Detection  │    │ Calculation │
         │  (Mark as  │      │  - Missing  │    │  - Our Bet  │
         │Reconciled) │      │  - Mismatch │    │  - Prov Bet │
         └────────────┘      └──────┬──────┘    └─────────────┘
                                    │
                            ┌───────▼────────┐
                            │ Audit Events   │
                            │  DISCREPANCY   │
                            │   per round    │
                            └────────────────┘
                                    │
                            ┌───────▼────────┐
                            │Build Result    │
                            │ - ourRounds    │
                            │ - provRounds   │
                            │ - matched      │
                            │ - discrepancy[]│
                            │ - totals       │
                            └───────┬────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    │               │               │
             ┌──────▼──────┐ ┌──────▼──────┐ ┌────▼────┐
             │Audit Event  │ │   Generate  │ │ Return  │
             │ COMPLETED   │ │    Alert    │ │ Result  │
             └─────────────┘ │ (if needed) │ └─────────┘
                             └──────┬──────┘
                                    │
                             ┌──────▼──────┐
                             │ Audit Event │
                             │   ALERT     │
                             │  TRIGGERED  │
                             └─────────────┘
```

## Discrepancy Detection Logic

```
For each round ID in (Our Rounds ∪ Provider Rounds):

  ┌────────────────────────────────────────┐
  │ Does round exist in our system?        │
  └────────┬──────────────────┬────────────┘
           NO                YES
           │                  │
           ▼                  ▼
  ┌────────────────┐  ┌────────────────────┐
  │ Does round     │  │ Does round exist   │
  │ exist at       │  │ at provider?       │
  │ provider?      │  └────────┬───────────┘
  └────┬───────────┘          YES    NO
      YES                      │      │
       │                       │      ▼
       │                       │  ┌──────────────┐
       ▼                       │  │ Discrepancy: │
  ┌──────────────┐             │  │  missing_    │
  │ Discrepancy: │             │  │  provider    │
  │  missing_    │             │  └──────────────┘
  │  ours        │             │
  └──────────────┘             │
                               ▼
                     ┌─────────────────────┐
                     │ Compare amounts:    │
                     │ |ourBet - provBet|  │
                     │ |ourWin - provWin|  │
                     └──────────┬──────────┘
                               YES > 0.01
                                │
                        ┌───────▼──────────┐
                        │   Discrepancy:   │
                        │ amount_mismatch  │
                        └──────────────────┘
```

## Alert Severity Calculation

```
totalAmountDiff = |ourTotalBet - provTotalBet| + |ourTotalWin - provTotalWin|

if (discrepancyCount >= threshold OR totalAmountDiff >= amountThreshold):

    severity = CRITICAL  if totalAmountDiff >= threshold * 10
    severity = HIGH      if totalAmountDiff >= threshold * 5
    severity = MEDIUM    if totalAmountDiff >= threshold * 2
    severity = LOW       otherwise

    Generate Alert:
    {
        severity,
        message,
        discrepancyCount,
        totalAmountDifference,
        providerId,
        dateRange
    }
```

## Module Dependencies

```
ReconciliationModule
  │
  ├── TypeOrmModule.forFeature([GameRoundEntity, Provider])
  │   └── Provides database access
  │
  ├── ScheduleModule.forRoot()
  │   └── Enables cron jobs
  │
  └── AdapterModule
      └── Provides provider adapters for API calls

ReconciliationService
  │
  ├── Injects: Repository<GameRoundEntity>
  │   └── Database operations on game rounds
  │
  └── Injects: AdapterService
      └── Get provider adapters for round history

ReconciliationScheduler
  │
  ├── Injects: ReconciliationService
  │   └── Calls reconciliation methods
  │
  └── Injects: Repository<Provider>
      └── Get list of active providers
```

## Integration Points

```
┌─────────────────────────────────────────────────────────────┐
│                   EXTERNAL INTEGRATIONS                      │
└─────────────────────────────────────────────────────────────┘

Provider APIs
  │
  ├── Pragmatic Play
  │   └── POST /reports/round-history
  │       Returns: rounds[], totalCount
  │
  ├── Evolution Gaming
  │   └── GET /api/reports/game-rounds
  │       Returns: gameRounds[]
  │
  └── Other Providers
      └── Implement getRoundHistory() in adapter

Database (PostgreSQL)
  │
  └── game_rounds table
      ├── Indexes: (round_id, provider_id)
      ├── Indexes: (player_id, tenant_id, status)
      └── Indexes: (provider_id, started_at)

Audit System (Future)
  │
  ├── Kafka Topic: reconciliation-events
  ├── SIEM Integration
  └── DataDog / CloudWatch Logs

Notification System (Future)
  │
  ├── Email alerts (high severity)
  ├── SMS alerts (critical severity)
  └── Slack notifications (all severities)

Wallet Service (gammatrix-core)
  │
  └── Cross-reference transactions
      Verify wallet balance accuracy
```

## State Transitions

```
Game Round Lifecycle:

  [Round Created]
       │
       │ totalBet > 0
       ▼
    [OPEN]
       │
       │ Round settles
       │ totalWin set
       ▼
   [CLOSED]
       │
       │ Reconciliation runs
       │ Matches provider data
       ▼
  [RECONCILED]
       │
       │ Time passes (archived)
       ▼
  [ARCHIVED]

Alternate paths:
  OPEN → [CANCELLED] (refund)
  CLOSED → [MANUAL_RECONCILIATION] (discrepancy resolved manually)
```

## Performance Considerations

1. **Batch Processing**
   - Reconciliation fetches rounds in batches
   - Provider API pagination (1000 rounds/page)
   - Database queries use indexed fields

2. **Caching**
   - Provider rounds cached during reconciliation
   - Reduces duplicate API calls
   - Cache cleared after reconciliation completes

3. **Parallel Processing**
   - Multiple providers reconciled in parallel
   - Each provider runs in separate Promise
   - Errors isolated per provider

4. **Database Optimization**
   - Composite indexes for fast lookups
   - Batch updates for reconciled flag
   - Partitioning by date (future enhancement)

## Security Considerations

1. **API Authentication**
   - Provider API calls use secure credentials
   - Credentials stored in environment variables
   - Never logged or exposed

2. **Data Validation**
   - Input DTOs validated with class-validator
   - Provider data sanitized before storage
   - SQL injection prevented by TypeORM

3. **Audit Trail**
   - All operations logged with user context
   - Immutable audit records
   - Tamper-proof timestamps

4. **Access Control**
   - API endpoints protected by guards (future)
   - Role-based access (ADMIN only)
   - Manual reconciliation requires authorization
