# AML Transaction Monitoring Module

**Compliance Standard**: 5AMLD/6AMLD (5th & 6th Anti-Money Laundering Directives)

## Overview

The AML (Anti-Money Laundering) Transaction Monitoring module provides comprehensive transaction analysis and suspicious activity detection for the money-matrix service. It implements industry-standard AML rules and generates alerts for compliance teams to review.

## Features

### 1. Real-time Transaction Analysis
- Analyzes every deposit and withdrawal before processing
- Returns risk assessment with recommended action (allow/review/block)
- Supports multiple AML detection rules running in parallel

### 2. AML Detection Rules

#### AML001: Large Transaction Detection
- **Threshold**: €10,000
- **Severity**: Alert (€10k-€50k), Critical (>€50k)
- **Description**: Flags transactions exceeding regulatory reporting thresholds
- **Action**: Review required for all large transactions

#### AML002: Velocity Breach Detection
- **Thresholds**:
  - Hourly: 5 deposits or €5,000
  - Daily: 10 deposits or €15,000
  - Weekly: 30 deposits or €50,000
  - Monthly: 100 deposits or €200,000
- **Severity**: Warning
- **Description**: Detects unusual transaction frequency patterns
- **Action**: Review if multiple thresholds breached

#### AML003: Structured Deposits (Smurfing)
- **Threshold**: 90% of large transaction threshold (€9,000)
- **Time Window**: 24 hours
- **Minimum Occurrences**: 3 transactions
- **Severity**: Critical
- **Description**: Detects multiple deposits just below reporting threshold to avoid detection
- **Action**: Block and review immediately

#### AML004: Rapid Withdrawal Detection
- **Time Window**: 24 hours after deposit
- **Threshold**: Withdrawal ≥ 80% of recent deposits
- **Minimum Play**: €100
- **Severity**: Alert
- **Description**: Detects deposits followed by quick withdrawals with minimal play (potential money laundering)
- **Action**: Review and verify legitimate gameplay

#### AML005: Geographic Anomaly
- **Severity**: Info
- **Description**: Flags transactions from countries not previously used by the player
- **Action**: Monitor for further anomalies

#### AML006: Payment Method Mismatch
- **Severity**: Warning
- **Description**: Detects withdrawals to different payment methods than deposits
- **Action**: Review for legitimate use cases

### 3. Player Risk Scoring

The system maintains a dynamic risk score (0-100) for each player based on:

- **Alert History (40% weight)**: Number and severity of AML alerts
- **Transaction Volume (30% weight)**: Total deposit/withdrawal amounts
- **Geographic Diversity (15% weight)**: Number of countries used
- **Payment Method Diversity (15% weight)**: Number of different payment methods

**Risk Levels**:
- Low: 0-24
- Medium: 25-49
- High: 50-74
- Critical: 75-100

### 4. Suspicious Activity Reports (SAR)

Automatically generates SAR reports when:
- Player risk score ≥ 80
- Multiple critical alerts within 90 days
- Manual trigger by compliance team

SAR reports include:
- Player information
- Suspicious activity description
- Related transactions
- All AML alerts triggered
- Supporting documents

### 5. Alert Management

All alerts are tracked with:
- Status: open, under_review, resolved, escalated, sar_filed
- Severity: info, warning, alert, critical
- Assignment to compliance officers
- Resolution tracking
- Full audit trail

## Usage

### Analyzing a Transaction

```typescript
import { AMLMonitoringService } from '@modules/aml/services/aml-monitoring.service';
import { TransactionForAnalysis } from '@modules/aml/interfaces/aml-monitoring.interface';

// Inject the service
constructor(private readonly amlService: AMLMonitoringService) {}

// Analyze transaction
const transactionData: TransactionForAnalysis = {
  transactionId: 'txn-123',
  playerId: 'player-456',
  tenantId: 'tenant-001',
  type: 'deposit',
  amount: 15000,
  currency: 'EUR',
  paymentMethod: 'credit_card',
  ipAddress: '192.168.1.1',
  countryCode: 'DE',
  timestamp: new Date(),
};

const result = await this.amlService.analyzeTransaction(transactionData);

// Handle result
if (result.action === 'block') {
  throw new Error('Transaction blocked due to AML compliance');
}

if (result.action === 'review') {
  // Flag for manual review but allow transaction to proceed
  console.log(`Transaction requires review: ${result.flags.map(f => f.name).join(', ')}`);
}

console.log(`Risk Level: ${result.riskLevel}, Score: ${result.riskScore}`);
```

### Getting Player Risk Score

```typescript
const riskScore = await this.amlService.getPlayerRiskScore('player-456', 'tenant-001');

console.log(`Player Risk: ${riskScore.riskLevel} (${riskScore.overallScore}/100)`);
console.log('Risk Factors:', riskScore.factors);

if (riskScore.riskLevel === 'high' || riskScore.riskLevel === 'critical') {
  // Implement enhanced monitoring
}
```

### Checking Velocity Metrics

```typescript
const velocity = await this.amlService.getVelocityMetrics('player-456', 'tenant-001');

console.log('Hourly:', velocity.periods.hourly);
console.log('Daily:', velocity.periods.daily);

if (velocity.isAnomalous) {
  console.log('Anomalies detected:', velocity.anomalies);
}
```

### Flagging for Manual Review

```typescript
await this.amlService.flagForReview(
  'txn-123',
  'Unusual transaction pattern detected',
  'tenant-001'
);
```

### Generating SAR Report

```typescript
const sar = await this.amlService.generateSAR(
  'player-456',
  'tenant-001',
  'Multiple structured deposits detected over 30-day period'
);

console.log(`SAR Report Generated: ${sar.reportId}`);
console.log(`Report Number: ${sar.reportNumber}`);
```

## API Endpoints

### POST /aml/analyze
Analyze a transaction for AML compliance.

**Request Body**:
```json
{
  "transactionId": "txn-123",
  "playerId": "player-456",
  "tenantId": "tenant-001",
  "type": "deposit",
  "amount": 15000,
  "currency": "EUR",
  "paymentMethod": "credit_card",
  "ipAddress": "192.168.1.1",
  "countryCode": "DE",
  "timestamp": "2023-12-14T10:00:00Z"
}
```

**Response**:
```json
{
  "transactionId": "txn-123",
  "riskLevel": "medium",
  "riskScore": 30,
  "action": "review",
  "requiresEDD": false,
  "requiresSAR": false,
  "flags": [
    {
      "code": "AML001",
      "name": "Large Transaction",
      "description": "Transaction amount (€15,000.00) exceeds threshold of €10,000",
      "severity": "alert"
    }
  ]
}
```

### GET /aml/risk-score/:playerId/:tenantId
Get player risk score.

**Response**:
```json
{
  "playerId": "player-456",
  "tenantId": "tenant-001",
  "overallScore": 45,
  "riskLevel": "medium",
  "factors": [
    {
      "name": "Alert History",
      "weight": 0.4,
      "score": 50,
      "description": "5 total alerts, 2 high severity"
    }
  ],
  "lastUpdated": "2023-12-14T10:00:00Z"
}
```

### GET /aml/velocity/:playerId/:tenantId
Get velocity metrics for a player.

### POST /aml/flag-for-review
Flag a transaction for manual review.

### POST /aml/generate-sar
Generate a Suspicious Activity Report.

## Database Schema

### aml_alerts
Stores all AML alerts generated by the system.

**Key Fields**:
- `player_id`, `tenant_id`: Player and tenant identifiers
- `transaction_id`: Related transaction (nullable)
- `alert_code`: Rule code (AML001-AML006)
- `severity`: info, warning, alert, critical
- `status`: open, under_review, resolved, escalated, sar_filed
- `risk_score`: Calculated risk score (0-100)
- `requires_edd`: Enhanced Due Diligence required
- `requires_sar`: SAR filing required

### player_risk_profiles
Maintains player risk scores and historical data.

**Key Fields**:
- `player_id`, `tenant_id`: Player and tenant identifiers
- `overall_score`: Calculated risk score (0-100)
- `risk_level`: low, medium, high, critical
- `risk_factors`: JSON array of risk factors
- `total_deposits`, `total_withdrawals`: Lifetime amounts
- `alert_count`, `high_severity_alert_count`: Alert counters
- `countries_used`, `payment_methods_used`: Usage tracking

### sar_reports
Stores Suspicious Activity Reports.

**Key Fields**:
- `player_id`, `tenant_id`: Player and tenant identifiers
- `report_number`: Unique report identifier
- `status`: draft, submitted, acknowledged
- `content`: Full report content (JSON)
- `generated_at`, `submitted_at`, `acknowledged_at`: Timestamps

## Integration with Payment Flows

### Deposit Flow
1. Validate deposit request
2. **Run AML analysis** ← Insert here
3. Handle AML result (allow/review/block)
4. Create transaction
5. Process payment

### Withdrawal Flow
1. Validate withdrawal request
2. Check KYC level
3. **Run AML analysis** ← Insert here
4. Handle AML result (stricter than deposits)
5. Reserve funds
6. Create transaction
7. Process withdrawal

See `examples/payment-integration.example.ts` for complete integration code.

## Tenant Isolation

All AML operations enforce strict tenant isolation:
- All database queries include `tenantId` filter
- Alerts are scoped to tenant
- Risk scores are calculated per tenant
- SAR reports are tenant-specific

## Testing

Run comprehensive tests:
```bash
npm test -- aml-monitoring.service.spec.ts
```

Tests cover:
- Each AML rule independently
- Multiple rules triggering simultaneously
- Risk score calculation
- Velocity metrics
- SAR generation
- Tenant isolation
- Edge cases and error handling

## Compliance Notes

### Regulatory Requirements
- **5AMLD/6AMLD**: EU Anti-Money Laundering Directives
- **Reporting Threshold**: €10,000 (or equivalent)
- **Record Retention**: 5 years minimum
- **SAR Filing**: Within 24 hours of detection
- **Staff Training**: Annual AML training required

### Audit Trail
All AML activities are logged and auditable:
- Transaction analysis results
- Alert creation and updates
- SAR generation and submission
- Risk score calculations

### Privacy & Data Protection
- Player data handled per GDPR requirements
- Access controls on sensitive AML data
- Secure storage of SAR reports
- Data retention policies enforced

## Future Enhancements

1. **Machine Learning Integration**: Train ML models on historical alert data
2. **Advanced Pattern Detection**: Graph analysis for transaction networks
3. **External Data Sources**: Integrate with sanctions lists and PEP databases
4. **Real-time Risk Scoring**: Update risk scores in real-time as transactions occur
5. **Automated SAR Submission**: Direct integration with regulatory bodies
6. **Enhanced Reporting**: Business intelligence dashboards for compliance teams

## Support

For questions or issues with the AML module:
- Review the integration examples
- Check test cases for usage patterns
- Contact compliance team for regulatory questions

## License

Internal use only. Confidential and proprietary.
