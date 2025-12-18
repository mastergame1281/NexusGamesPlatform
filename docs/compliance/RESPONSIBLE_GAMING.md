# Responsible Gaming Compliance Documentation

## Overview

NexusGamesPlatform implements comprehensive Responsible Gaming (RG) controls compliant with GLI-19 §2.5-2.6 standards. The system provides player protection through self-exclusion, deposit/loss/wager limits, session management, reality checks, and integration with national self-exclusion registries like GAMSTOP.

## Implementation Location

**Module Path**: `agents/gammatrix-core/src/modules/responsible-gaming/`

## Regulatory Framework

**Standard**: GLI-19 §2.5 Player Limits and §2.6 Self-Exclusion
**Jurisdictions Supported**: UK (GAMSTOP), Malta, Curacao, and others

## Core Features

### 1. Self-Exclusion System

**Service**: `services/self-exclusion.service.ts`
**Entity**: `entities/self-exclusion.entity.ts`

#### Exclusion Durations

```typescript
enum SelfExclusionDuration {
  HOURS_24 = '24_hours',     // 24-hour cooling-off period
  DAYS_7 = '7_days',         // 1 week
  DAYS_30 = '30_days',       // 1 month
  MONTHS_6 = '6_months',     // 6 months
  YEAR_1 = '1_year',         // 1 year
  PERMANENT = 'permanent',   // Permanent exclusion (cannot be reversed)
}
```

#### Exclusion Scope

```typescript
enum SelfExclusionScope {
  SINGLE_TENANT = 'single_tenant',     // Exclude from specific brand
  MULTI_TENANT = 'multi_tenant',       // Exclude from all brands in network
}
```

#### Exclusion Status

```typescript
enum SelfExclusionStatus {
  ACTIVE = 'active',         // Currently excluded
  EXPIRED = 'expired',       // Exclusion period ended
  REVERSED = 'reversed',     // Manually reversed (with cooling-off)
  CANCELLED = 'cancelled',   // Cancelled before activation
}
```

#### Self-Exclusion Workflow

**1. Player Requests Self-Exclusion**
```typescript
const exclusion = await selfExclusionService.excludePlayer(
  playerId,
  tenantId,
  SelfExclusionDuration.MONTHS_6,
  'Spending too much time gambling',  // Reason
  'Need to focus on work',             // Notes
  SelfExclusionScope.MULTI_TENANT,     // Scope
  ipAddress,
  userAgent
);

// Immediate effects:
// 1. Player status set to SELF_EXCLUDED
// 2. All active sessions terminated
// 3. Kafka event published to all services
// 4. Audit log created
// 5. Player blocked from all gambling activities
```

**2. Real-Time Exclusion Check (Fail-Closed)**
```typescript
const check = await selfExclusionService.isExcluded(playerId, tenantId);

if (check.isExcluded) {
  // Block access to:
  // - Game launches
  // - Deposits
  // - Bonus claims
  // - Bets/wagers

  throw new ForbiddenException('Player is self-excluded');
}

// CRITICAL: System fails-closed on error
// If exclusion check fails → Block player for safety
```

**Fail-Closed Implementation**:
```typescript
try {
  // Check self-exclusion
  const activeExclusion = await this.checkExclusion(playerId);
  if (activeExclusion) return { isExcluded: true };

  // Check GAMSTOP (if enabled)
  const gamstopCheck = await this.checkGamstop(playerId);
  if (gamstopCheck.isExcluded) return { isExcluded: true };

  return { isExcluded: false };
} catch (error) {
  // CRITICAL: Fail-closed for safety
  this.logger.error('Exclusion check failed - BLOCKING player');

  // Log critical error to audit trail
  await this.auditService.logCritical({
    error: 'Self-exclusion check failure',
    playerId,
    failClosed: true
  });

  // Return excluded to block player
  return { isExcluded: true };
}
```

**3. Automatic Expiry**
- System automatically checks expiry dates
- When exclusion expires:
  - Status updated to EXPIRED
  - Player status reactivated to ACTIVE
  - Kafka event published
  - Audit log created
  - Player can immediately access platform

**4. Reversal Process (Non-Permanent Only)**

Permanent self-exclusions **cannot** be reversed.

For temporary exclusions:

```typescript
// Step 1: Request reversal (initiates cooling-off period)
const reversalRequest = await selfExclusionService.requestReversal(
  playerId,
  tenantId,
  exclusionId,
  'Financial situation improved',  // Reason
  ipAddress,
  userAgent
);

// Returns:
{
  id: 'uuid',
  status: ReversalRequestStatus.COOLING_OFF,
  coolingOffEndsAt: Date,          // 7 days from request
  coolingOffHours: 168,             // Configurable per tenant
  kycReverified: false              // Must complete KYC re-verification
}

// Step 2: KYC re-verification (during cooling-off period)
await kycService.initiateVerification(playerId, tenantId, 'IDENTITY');
await selfExclusionService.markKycReverified(reversalRequestId, tenantId);

// Step 3: Process reversal (after cooling-off period)
const processed = await selfExclusionService.processReversal(
  reversalRequestId,
  tenantId,
  true,              // Approve = true, Reject = false
  adminId,           // Admin approving
  'Reversal approved after KYC re-verification',
  ipAddress,
  userAgent
);

// Effects of approval:
// 1. Exclusion status set to REVERSED
// 2. Player status reactivated to ACTIVE
// 3. Kafka event published
// 4. Audit log created
// 5. Player can access platform again
```

**Reversal Requirements**:
- Cooling-off period (minimum 7 days, configurable)
- KYC re-verification completed
- Admin approval (optional, configurable)
- Cannot reverse permanent exclusions

### 2. Player Limits System

**Service**: `services/player-limits.service.ts`
**Entity**: `entities/player-limit.entity.ts`

#### Limit Types

```typescript
enum LimitType {
  // Deposit limits
  DEPOSIT_DAILY = 'deposit_daily',
  DEPOSIT_WEEKLY = 'deposit_weekly',
  DEPOSIT_MONTHLY = 'deposit_monthly',

  // Loss limits
  LOSS_DAILY = 'loss_daily',
  LOSS_WEEKLY = 'loss_weekly',
  LOSS_MONTHLY = 'loss_monthly',

  // Wager limits
  WAGER_PER_BET = 'wager_per_bet',

  // Session limits
  SESSION_DURATION = 'session_duration',  // Minutes
}
```

#### Limit Status

```typescript
enum LimitStatus {
  ACTIVE = 'active',                     // Currently enforced
  PENDING_INCREASE = 'pending_increase', // Increase requested, in cooling-off
  INACTIVE = 'inactive',                 // Disabled
  EXPIRED = 'expired',                   // Time-limited, expired
}
```

#### Setting Limits

**Player-Initiated Limits**:
```typescript
// Decrease: Immediate effect
const limit = await playerLimitsService.setLimit(
  playerId,
  tenantId,
  {
    limitType: LimitType.DEPOSIT_DAILY,
    amount: 500,  // €500 per day
  }
);

// Returns:
{
  id: 'uuid',
  limitType: 'deposit_daily',
  amount: 500,
  status: 'active',
  effectiveAt: Date.now(),  // Immediate
  previousAmount: 1000
}
```

**Increase: Cooling-Off Period Required**:
```typescript
// Attempting to increase limit from €500 to €1000
const changeRequest = await playerLimitsService.setLimit(
  playerId,
  tenantId,
  {
    limitType: LimitType.DEPOSIT_DAILY,
    amount: 1000,  // Increase
  }
);

// Returns:
{
  id: 'uuid',
  requestType: 'increase',
  currentAmount: 500,
  requestedAmount: 1000,
  status: 'pending',
  requestedAt: Date.now(),
  effectiveAt: Date.now() + 24 hours,  // Configurable: 24-72 hours
  coolingOffHours: 24
}

// Limit increase becomes active automatically after cooling-off period
```

**Admin Override** (no cooling-off):
```typescript
const limit = await playerLimitsService.adminSetLimit(
  {
    playerId,
    tenantId,
    limitType: LimitType.DEPOSIT_DAILY,
    amount: 10000,
    skipCoolingOff: true,  // Admin can bypass cooling-off
  },
  adminId,
  { ipAddress, userAgent }
);

// Immediate effect, logged as admin action
```

#### Real-Time Limit Enforcement

**Before Every Transaction**:
```typescript
const check = await playerLimitsService.checkLimit({
  playerId,
  tenantId,
  limitType: LimitType.DEPOSIT_DAILY,
  amount: 250  // Attempting €250 deposit
});

// Returns:
{
  allowed: boolean,
  remaining: number,       // Amount remaining before limit
  limitAmount: number,     // Total limit
  usedAmount: number,      // Already used in period
  reason?: string          // If blocked: "deposit_daily limit exceeded"
}

if (!check.allowed) {
  throw new ForbiddenException(check.reason);
}

// If allowed, proceed with transaction
```

**Usage Calculation**:
- **Deposit limits**: Sum of completed deposits in period
- **Loss limits**: Sum of (bets - wins) in period
- **Wager limits**: Per-bet amount check
- **Session limits**: Current session duration in minutes

**Period Definitions**:
- **Daily**: From 00:00:00 to 23:59:59 UTC (configurable timezone)
- **Weekly**: Monday 00:00:00 to Sunday 23:59:59 UTC
- **Monthly**: 1st 00:00:00 to last day 23:59:59 UTC

#### Current Usage Tracking

```typescript
const usage = await playerLimitsService.getLimits(playerId, tenantId);

// Returns:
{
  limits: [
    {
      limitType: 'deposit_daily',
      amount: 500,
      status: 'active',
      effectiveAt: Date
    },
    // ... other limits
  ],
  pendingRequests: [
    {
      limitType: 'deposit_daily',
      requestedAmount: 1000,
      effectiveAt: Date,
      coolingOffHours: 24
    }
  ],
  currentUsage: {
    dailyDeposits: 250,      // €250 deposited today
    weeklyDeposits: 1200,    // €1200 this week
    monthlyDeposits: 4500,   // €4500 this month
    dailyLosses: 150,        // €150 lost today
    weeklyLosses: 800,
    monthlyLosses: 2500,
    currentSessionDuration: 45  // 45 minutes
  }
}
```

### 3. Reality Check System

**Service**: `services/reality-check.service.ts`
**Entity**: `entities/reality-check.entity.ts`

#### Reality Check Intervals

```typescript
enum RealityCheckInterval {
  MINUTES_15 = '15_minutes',
  MINUTES_30 = '30_minutes',
  HOUR_1 = '1_hour',
  HOURS_2 = '2_hours',
  CUSTOM = 'custom',
}
```

#### Reality Check Workflow

**1. Player Sets Interval**:
```typescript
const realityCheck = await realityCheckService.setInterval(
  playerId,
  tenantId,
  RealityCheckInterval.HOUR_1
);
```

**2. Automatic Trigger During Session**:
```typescript
// Called by session service every X minutes
const triggered = await realityCheckService.checkAndTrigger(
  playerId,
  tenantId,
  sessionId
);

if (triggered) {
  // Display modal to player:
  // "You've been playing for 60 minutes"
  // "Net result: -€150"
  // "Deposits this session: €500"
  // "Withdrawals this session: €0"
  //
  // Options:
  // - Continue playing
  // - Take a break
  // - Set self-exclusion
  // - Adjust limits
}
```

**3. Player Response Logged**:
```typescript
await realityCheckService.recordResponse(
  realityCheckId,
  playerId,
  tenantId,
  'continue',  // or 'break', 'self_exclude'
  metadata
);

// Audit trail maintained for compliance
```

### 4. Session Management

**Entity**: `entities/player-session.entity.ts`

#### Session Limits

```typescript
// Maximum session duration enforcement
const sessionLimit = await playerLimitsService.setLimit(
  playerId,
  tenantId,
  {
    limitType: LimitType.SESSION_DURATION,
    amount: 180  // 180 minutes (3 hours)
  }
);

// During session, check every minute:
const sessionDuration = await calculateSessionDuration(sessionId);
if (sessionDuration >= 180) {
  // Force logout
  await sessionService.terminateSession(sessionId, 'session_limit_exceeded');

  // Display message to player:
  // "Session limit reached. You've been playing for 3 hours."
  // "Please take a break."
}
```

#### Session Tracking

```typescript
interface PlayerSession {
  id: string;
  playerId: string;
  tenantId: string;
  status: SessionStatus;      // ACTIVE, ENDED, TIMEOUT
  startedAt: Date;
  endedAt?: Date;
  durationMinutes?: number;

  // Activity tracking
  totalBets: number;
  totalWins: number;
  netResult: number;          // Wins - Bets
  gamesPlayed: string[];

  // Reality check tracking
  realityChecksTriggered: number;
  lastRealityCheckAt?: Date;
}
```

### 5. GAMSTOP Integration (UK National Self-Exclusion Registry)

**Service**: `services/gamstop.service.ts`
**Entity**: `entities/gamstop-check.entity.ts`

#### GAMSTOP Overview

GAMSTOP is the UK's national online gambling self-exclusion scheme. Once registered, players are blocked from all participating gambling sites.

#### GAMSTOP Check Reasons

```typescript
enum GamstopCheckReason {
  REGISTRATION = 'registration',              // New player registration
  LOGIN = 'login',                            // Player login
  DEPOSIT = 'deposit',                        // Before processing deposit
  PERIODIC_VERIFICATION = 'periodic_verification',  // Regular re-verification
  MANUAL_REQUEST = 'manual_request',          // Admin-initiated check
}
```

#### GAMSTOP Exclusion Status

```typescript
enum GamstopExclusionStatus {
  NOT_EXCLUDED = 'not_excluded',    // Player clear
  EXCLUDED = 'excluded',            // Player on GAMSTOP register
  ERROR = 'error',                  // Check failed (fail-closed)
}
```

#### GAMSTOP Check Workflow

**1. Tenant Configuration**:
```typescript
// Enable GAMSTOP for UK-licensed tenants
GAMSTOP_ENABLED_TENANTS=tenant-uk-1,tenant-uk-2
GAMSTOP_USE_MOCK=false              // Use real API in production
GAMSTOP_FAIL_MODE=closed            // Fail-closed on API error
```

**2. Automatic Check on Registration**:
```typescript
// During registration flow (UK players only)
const gamstopCheck = await gamstopService.checkPlayer(
  playerId,
  tenantId,
  GamstopCheckReason.REGISTRATION,
  ipAddress,
  userAgent
);

if (gamstopCheck.isExcluded) {
  // BLOCK registration immediately
  throw new ForbiddenException(
    'You are registered with GAMSTOP and cannot create an account until ' +
    gamstopCheck.exclusionEndDate
  );
}

// Allow registration if not excluded
```

**3. Periodic Re-Verification**:
```typescript
// Check every 24 hours for active players
const gamstopCheck = await gamstopService.checkPlayer(
  playerId,
  tenantId,
  GamstopCheckReason.PERIODIC_VERIFICATION
);

if (gamstopCheck.isExcluded) {
  // Player added to GAMSTOP since last check
  // Immediately self-exclude player
  await selfExclusionService.excludePlayer(
    playerId,
    tenantId,
    SelfExclusionDuration.PERMANENT,
    'GAMSTOP exclusion detected',
    null,
    SelfExclusionScope.MULTI_TENANT
  );

  // Terminate active sessions
  await sessionService.terminateAllSessions(playerId);
}
```

**4. Fail-Closed Policy**:

If GAMSTOP API fails, system behavior is configurable per tenant:

```typescript
GAMSTOP_FAIL_MODE=closed  // BLOCK player on error (recommended)
// OR
GAMSTOP_FAIL_MODE=open    // ALLOW player on error (risky)
```

**Fail-Closed Implementation**:
```typescript
try {
  const result = await gamstopApi.checkExclusion(playerData);
  return result;
} catch (error) {
  const failMode = this.getFailModeForTenant(tenantId);

  if (failMode === 'closed') {
    // CRITICAL: Block player on API error
    this.logger.error('GAMSTOP API error - BLOCKING player (fail-closed)');

    await this.auditService.logCritical({
      event: 'GAMSTOP_CHECK_FAILED',
      playerId,
      failMode: 'closed',
      errorMessage: error.message
    });

    return {
      isExcluded: true,
      status: GamstopExclusionStatus.ERROR,
      errorMessage: 'GAMSTOP check failed - access blocked for safety'
    };
  } else {
    // Allow player but log warning
    this.logger.warn('GAMSTOP API error - ALLOWING player (fail-open)');
    return { isExcluded: false };
  }
}
```

**5. GAMSTOP Data Exchange**:
```typescript
// Data sent to GAMSTOP API
{
  firstName: string,
  lastName: string,
  dateOfBirth: Date,
  email: string,
  postcode: string
}

// Response from GAMSTOP
{
  isExcluded: boolean,
  checkId: string,
  exclusionEndDate?: Date,
  matchConfidence: number,    // 0-100% match confidence
  checkedAt: Date
}
```

**6. GAMSTOP Check History**:
```typescript
const history = await gamstopService.getPlayerCheckHistory(playerId, tenantId);

// Returns array of checks:
[
  {
    checkId: 'uuid',
    playerId: 'player-123',
    reason: 'registration',
    status: 'not_excluded',
    isExcluded: false,
    checkedAt: Date,
    requestData: {...},
    responseData: {...}
  },
  // ... more checks
]
```

## Integration with Other Services

### Money Matrix Integration

**Before Deposit**:
```typescript
// 1. Check self-exclusion
const exclusionCheck = await selfExclusionService.isExcluded(playerId, tenantId);
if (exclusionCheck.isExcluded) {
  throw new ForbiddenException('Player is self-excluded');
}

// 2. Check deposit limit
const limitCheck = await playerLimitsService.checkLimit({
  playerId,
  tenantId,
  limitType: LimitType.DEPOSIT_DAILY,
  amount: depositAmount
});

if (!limitCheck.allowed) {
  throw new ForbiddenException(`Daily deposit limit exceeded. Remaining: €${limitCheck.remaining}`);
}

// 3. If UK player, check GAMSTOP
if (player.country === 'GB') {
  const gamstopCheck = await gamstopService.checkPlayer(
    playerId,
    tenantId,
    GamstopCheckReason.DEPOSIT
  );

  if (gamstopCheck.isExcluded) {
    throw new ForbiddenException('GAMSTOP exclusion active');
  }
}

// 4. Process deposit
await moneyMatrixService.processDeposit(depositRequest);
```

### Game Launch Integration

**Before Launching Game**:
```typescript
// 1. Check self-exclusion (fail-closed)
const exclusionCheck = await selfExclusionService.isExcluded(playerId, tenantId);
if (exclusionCheck.isExcluded) {
  return { blocked: true, reason: 'Player is self-excluded' };
}

// 2. Check session duration limit
const sessionCheck = await playerLimitsService.checkLimit({
  playerId,
  tenantId,
  limitType: LimitType.SESSION_DURATION,
  amount: 1  // Adding 1 minute to session
});

if (!sessionCheck.allowed) {
  return { blocked: true, reason: 'Session duration limit reached' };
}

// 3. Launch game
return casinoService.launchGame(gameId, playerId);
```

### Bonus Engine Integration

**Before Claiming Bonus**:
```typescript
// Self-excluded players cannot claim bonuses
const exclusionCheck = await selfExclusionService.isExcluded(playerId, tenantId);
if (exclusionCheck.isExcluded) {
  throw new ForbiddenException('Cannot claim bonus - player is self-excluded');
}

// Proceed with bonus claim
```

## Kafka Events

**Published Events**:
```typescript
// Self-exclusion events
'gammatrix.player.self_excluded'
'gammatrix.player.exclusion_ended'
'gammatrix.player.exclusion_reversed'

// Limit events
'gammatrix.player.limit_set'
'gammatrix.player.limit_decreased'
'gammatrix.player.limit_increase_requested'
'gammatrix.player.limit_increased'
'gammatrix.player.limit_checked'

// Session events
'gammatrix.player.session_started'
'gammatrix.player.session_ended'
'gammatrix.player.session_limit_reached'

// Reality check events
'gammatrix.player.reality_check_triggered'
'gammatrix.player.reality_check_responded'

// GAMSTOP events
'gammatrix.player.gamstop_check_performed'
'gammatrix.player.gamstop_exclusion_detected'
```

**Event Consumption**:
- **Money Matrix**: Blocks deposits/withdrawals for excluded players
- **Casino Engine**: Blocks game launches and bets
- **Bonus Engine**: Blocks bonus claims and wagering
- **Session Service**: Terminates active sessions
- **Auth Service**: Blocks login for excluded players

## Audit Trail

All responsible gaming actions are logged to audit trail with:
- Timestamp
- Player ID
- Tenant ID
- Action type
- IP address
- User-Agent
- Metadata (duration, amount, reason, etc.)
- Admin ID (if admin-initiated)

**Audit Actions**:
```typescript
enum AuditAction {
  // Self-exclusion
  PLAYER_SELF_EXCLUDED = 'player_self_excluded',
  SELF_EXCLUSION_EXPIRED = 'self_exclusion_expired',
  SELF_EXCLUSION_REVERSAL_REQUESTED = 'self_exclusion_reversal_requested',
  SELF_EXCLUSION_REVERSAL_APPROVED = 'self_exclusion_reversal_approved',
  SELF_EXCLUSION_REVERSAL_REJECTED = 'self_exclusion_reversal_rejected',

  // Limits
  LIMIT_SET = 'limit_set',
  LIMIT_INCREASED = 'limit_increased',
  LIMIT_DECREASED = 'limit_decreased',
  LIMIT_EXCEEDED = 'limit_exceeded',

  // GAMSTOP
  GAMSTOP_CHECK_PERFORMED = 'gamstop_check_performed',
  GAMSTOP_EXCLUSION_DETECTED = 'gamstop_exclusion_detected',
  GAMSTOP_CONFIG_UPDATED = 'gamstop_config_updated',

  // Reality check
  REALITY_CHECK_TRIGGERED = 'reality_check_triggered',
  REALITY_CHECK_RESPONDED = 'reality_check_responded',
}
```

## Environment Variables

```bash
# Self-exclusion configuration
SELF_EXCLUSION_COOLING_OFF_DAYS=7          # Reversal cooling-off period

# Limit configuration
TENANT_{TENANT_ID}_LIMIT_COOLING_OFF_HOURS=24  # Per-tenant cooling-off for increases

# GAMSTOP configuration
GAMSTOP_ENABLED_TENANTS=tenant-uk-1,tenant-uk-2
GAMSTOP_USE_MOCK=false                      # true=mock, false=real API
GAMSTOP_FAIL_MODE=closed                    # closed=block on error, open=allow on error
GAMSTOP_API_URL=https://api.gamstop.co.uk
GAMSTOP_API_KEY=<api-key>
GAMSTOP_API_SECRET=<api-secret>

# Reality check configuration
REALITY_CHECK_DEFAULT_INTERVAL=60           # Default: 60 minutes
REALITY_CHECK_MANDATORY=true                # Force players to set interval
```

## Compliance Checklist

### GLI-19 §2.5 Player Limits
- [x] Deposit limits (daily, weekly, monthly)
- [x] Loss limits (daily, weekly, monthly)
- [x] Wager limits (per-bet maximum)
- [x] Session duration limits
- [x] Real-time enforcement before transactions
- [x] Immediate effect for limit decreases
- [x] Cooling-off period for limit increases (24-72 hours)
- [x] Player-initiated limit setting
- [x] Admin override capability (with audit)
- [x] Current usage tracking and display
- [x] Limit change request management
- [x] Complete audit trail

### GLI-19 §2.6 Self-Exclusion
- [x] Multiple exclusion durations (24h to permanent)
- [x] Single-tenant and multi-tenant exclusion scope
- [x] Immediate effect upon request
- [x] Automatic session termination
- [x] Fail-closed exclusion checking
- [x] Reversal process with cooling-off period (7+ days)
- [x] KYC re-verification before reversal
- [x] Permanent exclusions cannot be reversed
- [x] Complete audit trail
- [x] Kafka event integration
- [x] Cross-service blocking (casino, payments, bonuses)

### National Registry Integration (GAMSTOP)
- [x] Automatic checks on registration
- [x] Automatic checks on deposit
- [x] Periodic re-verification (24-hour intervals)
- [x] Fail-closed policy on API errors
- [x] UK player detection (country=GB)
- [x] Exclusion end date tracking
- [x] Match confidence scoring
- [x] Complete check history
- [x] Audit logging
- [x] Configurable per-tenant fail mode

### Session Management & Reality Checks
- [x] Session duration tracking
- [x] Session limit enforcement
- [x] Reality check intervals (15min, 30min, 1h, 2h, custom)
- [x] Automatic reality check triggering
- [x] Session statistics display (time played, net result)
- [x] Player response logging
- [x] Integration with self-exclusion options

## Reporting and Analytics

### Player Protection Reports

**1. Self-Exclusion Report**:
- Total exclusions by duration
- Total exclusions by scope
- Active exclusions count
- Reversal request statistics
- Average exclusion duration

**2. Limit Usage Report**:
- Players with limits set (by type)
- Average limit amounts
- Limit breach attempts
- Limit increase requests pending
- Players approaching limits (>80% usage)

**3. GAMSTOP Compliance Report**:
- Total checks performed
- Exclusions detected
- Failed checks (error rate)
- Average check duration
- Checks by reason

**4. Reality Check Report**:
- Reality checks triggered
- Average session duration
- Player response breakdown (continue/break/exclude)
- Most common intervals set

## Related Documentation
- Gammatrix Core Service: `docs/services/gammatrix-core.md`
- Player Management: `docs/architecture/player-management.md`
- Session Management: `docs/architecture/session-management.md`
- Compliance Overview: `docs/compliance/README.md`
