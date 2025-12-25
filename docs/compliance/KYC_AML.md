# KYC/AML Compliance Documentation

## Overview

NexusGamesPlatform implements comprehensive Know Your Customer (KYC) and Anti-Money Laundering (AML) controls to meet regulatory requirements for online gaming platforms. The system provides identity verification, risk scoring, transaction monitoring, and suspicious activity reporting.

## Implementation Architecture

### KYC Module
**Location**: `agents/auth-service/src/modules/kyc/`

### AML Module
**Location**: `agents/money-matrix/src/modules/aml/`

## KYC (Know Your Customer) Implementation

### KYC Verification Levels

The platform implements a tiered KYC approach:

```typescript
enum KycLevel {
  LEVEL_0 = 'LEVEL_0',  // Unverified (limited deposits)
  LEVEL_1 = 'LEVEL_1',  // Email + Phone verified
  LEVEL_2 = 'LEVEL_2',  // ID verified (full access)
  LEVEL_3 = 'LEVEL_3',  // Enhanced due diligence (high-value players)
}
```

### Verification Types

```typescript
enum KycVerificationType {
  EMAIL = 'EMAIL',
  PHONE = 'PHONE',
  IDENTITY = 'IDENTITY',                    // Government-issued ID
  ADDRESS = 'ADDRESS',                      // Proof of address
  PEP_SCREENING = 'PEP_SCREENING',         // Politically Exposed Person check
  SANCTIONS_SCREENING = 'SANCTIONS_SCREENING', // International sanctions lists
  ENHANCED_DUE_DILIGENCE = 'ENHANCED_DUE_DILIGENCE', // For high-risk players
}
```

### Verification Statuses

```typescript
enum KycVerificationStatus {
  PENDING = 'PENDING',           // Verification initiated
  IN_PROGRESS = 'IN_PROGRESS',   // Documents submitted, under review
  SUBMITTED = 'SUBMITTED',        // Awaiting provider response
  APPROVED = 'APPROVED',          // Verification successful
  REJECTED = 'REJECTED',          // Verification failed
  EXPIRED = 'EXPIRED',            // Verification expired (30 days)
  CANCELLED = 'CANCELLED',        // Player cancelled
}
```

### KYC Provider Integration

**Primary Provider**: Jumio (configurable)
**File**: `providers/jumio.provider.ts`

**Jumio Integration Features**:
- Document verification (Passport, Driver's License, National ID)
- Liveness detection (selfie matching)
- PEP (Politically Exposed Persons) screening
- Sanctions list screening
- Webhook support for async verification updates
- Risk scoring based on verification results

**Provider Interface**: `interfaces/kyc-provider.interface.ts`
- Abstraction allows switching between KYC providers
- Mock provider available for testing: `providers/mock-kyc.provider.ts`

### KYC Workflow

**1. Initiate Verification**
```typescript
const verification = await kycService.initiateVerification(
  playerId,
  tenantId,
  KycVerificationType.IDENTITY,
  callbackUrl,
  successUrl,
  errorUrl
);

// Returns:
{
  id: 'uuid',
  status: 'PENDING',
  provider: 'jumio',
  providerVerificationId: 'jumio-transaction-ref',
  expiresAt: Date (30 days from now)
}
```

**2. Submit Documents**
```typescript
const document = await kycService.submitDocument(
  playerId,
  tenantId,
  verificationId,
  DocumentType.PASSPORT,
  {
    fileName: 'passport.jpg',
    mimeType: 'image/jpeg',
    size: 1024000,
    base64: '...' // Or URL
  }
);
```

**3. Provider Webhook Callback**
- Jumio sends webhook when verification completes
- Webhook signature verified using HMAC-SHA256
- Verification status updated automatically
- Player notified of verification result

**4. Check Verification Status**
```typescript
const status = await kycService.getVerificationStatus(playerId, tenantId);
// Automatically fetches latest status from provider if pending
```

### PEP and Sanctions Screening

**PEP (Politically Exposed Persons) Screening**:
```typescript
const pepResult = await kycService.performPepScreening(
  playerId,
  tenantId,
  {
    firstName: 'John',
    lastName: 'Doe',
    dateOfBirth: new Date('1980-01-01'),
    country: 'GB'
  }
);

// Returns:
{
  isPep: boolean,
  pepCategory: string,      // 'domestic_pep', 'foreign_pep', 'international_organization'
  pepLevel: string,         // 'high', 'medium', 'low'
  matches: [...]            // Matching records
}
```

**Sanctions Screening**:
```typescript
const sanctionsResult = await kycService.performSanctionsScreening(
  playerId,
  tenantId,
  playerData
);

// Returns:
{
  isSanctioned: boolean,
  sanctionLists: ['OFAC', 'UN', 'EU'],  // Lists with matches
  matches: [...]                         // Matching records
}
```

**Risk Scoring**:
- Each verification generates a risk score (0-100)
- PEP match: Score 80, status REJECTED
- Sanctions match: Score 100, status REJECTED
- Document verification issues: Score varies by severity

### Document Management

**Supported Document Types**:
```typescript
enum DocumentType {
  PASSPORT = 'PASSPORT',
  DRIVERS_LICENSE = 'DRIVERS_LICENSE',
  NATIONAL_ID = 'NATIONAL_ID',
  PROOF_OF_ADDRESS = 'PROOF_OF_ADDRESS',
  SELFIE = 'SELFIE',
  BANK_STATEMENT = 'BANK_STATEMENT',
}
```

**Document Security**:
- Documents stored with third-party KYC provider (Jumio)
- Only metadata stored in NexusGames database
- No raw document files stored on platform servers
- Document IDs tracked for audit purposes

**Document Entity** (`entities/kyc-document.entity.ts`):
- Provider document ID reference
- Document type and status
- Extracted data (name, DOB, address, etc.)
- Verification results
- No binary storage

## AML (Anti-Money Laundering) Implementation

### Real-Time Transaction Monitoring

**Service**: `services/aml-monitoring.service.ts`

The AML system analyzes every transaction in real-time before processing:

```typescript
const analysis = await amlMonitoringService.analyzeTransaction({
  transactionId: 'TX-123',
  playerId: 'player-456',
  tenantId: 'tenant-789',
  type: 'deposit',
  amount: 5000,
  currency: 'EUR',
  paymentMethod: 'credit_card',
  countryCode: 'GB',
  ipAddress: '192.168.1.1'
});

// Returns:
{
  riskLevel: 'low' | 'medium' | 'high' | 'critical',
  flags: [...],              // Array of triggered AML rules
  action: 'allow' | 'review' | 'block',
  requiresEDD: boolean,      // Enhanced Due Diligence required
  requiresSAR: boolean,      // Suspicious Activity Report required
  riskScore: 0-100
}
```

### AML Detection Rules

**Rule 1: Large Transaction Detection**
- **Threshold**: €10,000+ EUR equivalent
- **Severity**: CRITICAL if ≥€50,000
- **Action**: Automatic review for >€10,000

**Rule 2: Velocity Breach Detection**
- **Hourly**: Max 10 deposits OR €5,000
- **Daily**: Max 50 deposits OR €25,000
- **Weekly**: Max 200 deposits OR €100,000
- **Monthly**: Max 500 deposits OR €250,000
- **Severity**: WARNING
- **Action**: Review if any threshold breached

**Rule 3: Structured Deposits (Smurfing)**
- **Detection**: 5+ deposits just below €10,000 in 24 hours
- **Pattern**: Each deposit 80-99% of large transaction threshold
- **Severity**: CRITICAL
- **Action**: Block and require investigation

**Rule 4: Rapid Withdrawal Detection**
- **Detection**: Withdrawal within 24 hours of deposit with minimal play
- **Threshold**: Withdrawal ≥80% of deposit amount
- **Minimum**: Total deposits >€1,000
- **Severity**: ALERT
- **Action**: Review

**Rule 5: Geographic Anomaly**
- **Detection**: Transaction from new country not in player history
- **Severity**: INFO
- **Action**: Log for pattern analysis

**Rule 6: Payment Method Mismatch**
- **Detection**: Withdrawal method differs from deposit methods
- **Severity**: WARNING
- **Action**: Review

### Risk Scoring Algorithm

**Risk Level Calculation**:
```
Score 0-24:   LOW - Allow automatically
Score 25-49:  MEDIUM - Monitor closely
Score 50-79:  HIGH - Require manual review
Score 80-100: CRITICAL - Block transaction, escalate immediately
```

**Risk Factors**:
- Large transaction: +30 points (or +50 for >€50,000)
- Velocity breach: +25 points per breach
- Smurfing pattern: +40 points
- Rapid withdrawal: +35 points
- Geographic anomaly: +20 points
- Payment method mismatch: +15 points

**Action Determination**:
- CRITICAL risk level: BLOCK transaction
- HIGH risk level OR critical flags: REVIEW required
- ALERT severity flags: REVIEW required
- Otherwise: ALLOW

### Player Risk Profiling

**Entity**: `entities/player-risk-profile.entity.ts`

**Risk Profile Components**:
```typescript
{
  playerId: string,
  tenantId: string,
  overallScore: number,        // 0-100 calculated risk score
  riskLevel: RiskLevel,        // LOW, MEDIUM, HIGH, CRITICAL
  riskFactors: [
    {
      name: 'Alert History',
      weight: 0.4,              // 40% of overall score
      score: number,
      description: string
    },
    {
      name: 'Transaction Volume',
      weight: 0.3,              // 30% of overall score
      score: number,
      description: string
    },
    {
      name: 'Geographic Diversity',
      weight: 0.15,             // 15% of overall score
      score: number,
      description: string
    },
    {
      name: 'Payment Method Diversity',
      weight: 0.15,             // 15% of overall score
      score: number,
      description: string
    }
  ],
  totalDeposits: decimal,
  totalWithdrawals: decimal,
  alertCount: number,
  highSeverityAlertCount: number,
  countriesUsed: string[],
  paymentMethodsUsed: string[],
  lastCalculatedAt: Date
}
```

**Risk Profile Updates**:
- Updated after every flagged transaction
- Recalculated based on transaction history
- Alerts aggregated with severity weighting
- Geographic and payment method diversity tracked

### AML Alerts

**Entity**: `entities/aml-alert.entity.ts`

**Alert Severity Levels**:
```typescript
enum AlertSeverity {
  INFO = 'info',           // Informational, no action required
  WARNING = 'warning',     // Monitor closely
  ALERT = 'alert',        // Review required
  CRITICAL = 'critical',   // Immediate escalation required
}
```

**Alert Status Flow**:
```typescript
enum AlertStatus {
  OPEN = 'open',                   // Newly created, awaiting review
  UNDER_REVIEW = 'under_review',   // Compliance team reviewing
  RESOLVED = 'resolved',           // Investigation complete, no issue
  ESCALATED = 'escalated',         // Escalated to senior compliance
  SAR_FILED = 'sar_filed',        // SAR submitted to authorities
}
```

**Alert Metadata**:
- Player ID and tenant ID
- Associated transaction ID
- Alert code and name (e.g., "LARGE_TRANSACTION", "SMURFING")
- Description of suspicious activity
- Risk score contribution
- Flags for EDD (Enhanced Due Diligence) requirement
- Flags for SAR (Suspicious Activity Report) requirement
- Assignment to compliance officer
- Resolution notes

### Suspicious Activity Reports (SAR)

**Entity**: `entities/sar-report.entity.ts`

**SAR Generation**:
```typescript
const sar = await amlMonitoringService.generateSAR(
  playerId,
  tenantId,
  'Multiple large structured deposits detected over 14-day period'
);

// Returns:
{
  reportId: 'uuid',
  reportNumber: 'SAR-TENA-20240115-0042',  // Formatted SAR number
  playerId: string,
  tenantId: string,
  status: SARStatus.DRAFT,                  // DRAFT, UNDER_REVIEW, SUBMITTED
  generatedAt: Date,
  submittedAt: Date | null,
  content: {
    playerInfo: {...},                      // Player details
    suspiciousActivity: string,             // Description
    transactions: [...],                    // Related transactions
    alertsTriggered: [...],                 // AML alerts
    supportingDocuments: [...]              // Evidence
  }
}
```

**SAR Workflow**:
1. **Auto-generation**: Triggered when risk score ≥80 or 2+ critical alerts
2. **DRAFT**: Compliance officer reviews and adds notes
3. **UNDER_REVIEW**: Senior compliance approval required
4. **SUBMITTED**: Filed with regulatory authorities
5. **ARCHIVED**: Retained for regulatory requirements

**SAR Status Types**:
```typescript
enum SARStatus {
  DRAFT = 'draft',                    // Being prepared
  UNDER_REVIEW = 'under_review',      // Internal review
  SUBMITTED = 'submitted',            // Filed with authorities
  ACKNOWLEDGED = 'acknowledged',       // Authority confirmed receipt
  ARCHIVED = 'archived',              // Closed, archived for retention
}
```

### Enhanced Due Diligence (EDD)

**Triggers**:
- Risk score ≥60
- Any critical severity flag
- PEP match
- Sanctions screening failure
- 2+ high-severity alerts in 90 days
- Cumulative deposits >€50,000 in 30 days

**EDD Process**:
1. Flag transaction for manual review
2. Assign to compliance officer
3. Require additional documentation:
   - Source of funds verification
   - Proof of income
   - Business registration (if applicable)
   - Enhanced identity verification
4. Update player risk profile
5. Make decision: APPROVE, REJECT, or ESCALATE
6. Document decision with detailed notes

### Velocity Metrics

**Service Method**: `getVelocityMetrics(playerId, tenantId)`

**Metrics Tracked**:
```typescript
{
  playerId: string,
  tenantId: string,
  periods: {
    hourly: {
      depositCount: number,
      depositAmount: number,
      withdrawalCount: number,
      withdrawalAmount: number,
      threshold: number,
      breached: boolean
    },
    daily: {...},
    weekly: {...},
    monthly: {...}
  },
  anomalies: string[],        // List of threshold breaches
  isAnomalous: boolean
}
```

**Thresholds** (configured in `interfaces/aml-monitoring.interface.ts`):
```typescript
VELOCITY_THRESHOLDS = {
  HOURLY: {
    DEPOSIT_COUNT: 10,
    DEPOSIT_AMOUNT: 5000,     // EUR
    WITHDRAWAL_COUNT: 5
  },
  DAILY: {
    DEPOSIT_COUNT: 50,
    DEPOSIT_AMOUNT: 25000,
    WITHDRAWAL_COUNT: 20
  },
  WEEKLY: {
    DEPOSIT_COUNT: 200,
    DEPOSIT_AMOUNT: 100000,
    WITHDRAWAL_COUNT: 100
  },
  MONTHLY: {
    DEPOSIT_COUNT: 500,
    DEPOSIT_AMOUNT: 250000,
    WITHDRAWAL_COUNT: 300
  }
}
```

## Integration Points

### KYC-AML Integration

**1. Registration Flow**:
```
Player registers → Email verification (KYC LEVEL_1) →
Phone verification (KYC LEVEL_1) → Identity verification (KYC LEVEL_2) →
PEP/Sanctions screening → AML risk profile created
```

**2. Deposit Flow**:
```
Player initiates deposit → AML transaction analysis →
Check velocity limits → Check player risk profile →
If flags triggered: Create AML alert → Manual review if needed →
Process or block transaction
```

**3. Withdrawal Flow**:
```
Player requests withdrawal → KYC level check (LEVEL_2 required) →
AML transaction analysis (rapid withdrawal detection) →
Payment method mismatch check → Risk assessment →
Process, review, or block
```

### Audit Trail

**KYC Audit Events**:
- `KYC_VERIFICATION_INITIATED`
- `KYC_DOCUMENT_SUBMITTED`
- `KYC_VERIFICATION_STATUS_UPDATED`
- `KYC_PEP_SCREENING`
- `KYC_SANCTIONS_SCREENING`

**AML Audit Events**:
- `AML_TRANSACTION_ANALYZED`
- `AML_ALERT_CREATED`
- `AML_ALERT_REVIEWED`
- `AML_SAR_GENERATED`
- `AML_SAR_SUBMITTED`
- `AML_RISK_PROFILE_UPDATED`

All events logged with:
- Timestamp
- User/Admin ID
- IP address and User-Agent
- Tenant ID and Player ID
- Event metadata (verification type, risk score, alert details, etc.)

## Environment Variables

```bash
# KYC Configuration
JUMIO_API_TOKEN=<api-token>
JUMIO_API_SECRET=<api-secret>
JUMIO_BASE_URL=https://api.jumio.com
JUMIO_WEBHOOK_SECRET=<webhook-secret>
JUMIO_WORKFLOW_IDENTITY=<workflow-id>
JUMIO_WORKFLOW_ADDRESS=<workflow-id>
JUMIO_WORKFLOW_EDD=<workflow-id>

# AML Configuration
AML_LARGE_TRANSACTION_THRESHOLD=10000  # EUR
AML_VELOCITY_WINDOW_HOURS=24
AML_SMURFING_DETECTION_ENABLED=true
AML_SMURFING_THRESHOLD_PERCENTAGE=0.9  # 90% of large transaction threshold
AML_RAPID_WITHDRAWAL_HOURS=24
```

## Compliance Checklist

### KYC Compliance
- [x] Multi-level verification (LEVEL_0 to LEVEL_3)
- [x] Identity verification via Jumio
- [x] Document verification (Passport, Driver's License, National ID)
- [x] Liveness detection (selfie matching)
- [x] PEP screening
- [x] Sanctions screening
- [x] Enhanced Due Diligence for high-risk players
- [x] Verification expiry (30 days)
- [x] Complete audit trail
- [x] Webhook integration for async updates
- [x] Provider abstraction (switchable providers)

### AML Compliance
- [x] Real-time transaction monitoring
- [x] Large transaction detection (€10,000+)
- [x] Velocity limit enforcement (hourly, daily, weekly, monthly)
- [x] Smurfing detection (structured deposits)
- [x] Rapid withdrawal detection
- [x] Geographic anomaly detection
- [x] Payment method mismatch detection
- [x] Player risk profiling
- [x] Automated alert generation
- [x] SAR generation and submission workflow
- [x] EDD requirement flagging
- [x] Multi-factor risk scoring
- [x] Complete audit trail

## Regulatory Reporting

### SAR Filing
- Automatic detection of suspicious patterns
- Manual SAR generation capability
- Report numbering: `SAR-{TENANT}-{DATE}-{SEQUENCE}`
- Status tracking through submission workflow
- 90-day lookback for related alerts and transactions

### Compliance Reports
- Player risk profile reports
- Alert summary reports (by severity, status, type)
- Transaction monitoring statistics
- SAR submission logs
- KYC verification statistics

## Related Documentation
- Auth Service Architecture: `docs/services/auth-service.md`
- Money Matrix Integration: `docs/services/money-matrix.md`
- Transaction Processing: `docs/architecture/transaction-flow.md`
- Player Management: `docs/services/gammatrix-core.md`
