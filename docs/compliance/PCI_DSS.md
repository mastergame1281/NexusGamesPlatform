# PCI DSS Compliance Documentation

## Overview

The NexusGamesPlatform implements Payment Card Industry Data Security Standard (PCI DSS) compliance for secure handling of cardholder data. The PCI compliance module is located in `agents/money-matrix/src/modules/pci-compliance/` and provides comprehensive protection for payment card information.

## Implementation Location

**Module Path**: `agents/money-matrix/src/modules/pci-compliance/`

## PCI DSS Requirements Coverage

### Requirement 3: Protect Stored Cardholder Data

**Implementation**: Card Masking and Tokenization Service
- **File**: `services/card-masking.service.ts`
- **Encryption**: AES-256-GCM for cardholder data
- **Key Features**:
  - PAN masking (displays only first 6 and last 4 digits)
  - Tokenization with cryptographically secure tokens
  - CVV never stored after authorization
  - Automatic token expiration (30 days)

**Encryption Details**:
```typescript
Algorithm: AES-256-GCM
Key Source: PCI_ENCRYPTION_KEY environment variable (minimum 32 characters)
IV: Random 16 bytes per encryption operation
Authentication: GCM auth tag for tamper detection
```

**Card Masking Format**:
- Format: `XXXXXX******XXXX` (first 6, middle masked, last 4)
- Card brand detection based on BIN (first 6 digits)
- Luhn algorithm validation for PAN verification

### Requirement 7: Restrict Access by Business Need-to-Know

**Implementation**: Role-Based Access Control (RBAC)
- **File**: `guards/pci-access.guard.ts`
- **Access Levels**:
  - `SUPER_ADMIN`: Full access to all PCI operations
  - `PCI_ADMIN`: Full PCI data access including detokenization
  - `FINANCE_MANAGER`: Tokenization and detokenization
  - `PAYMENT_PROCESSOR`: Processing and tokenization
  - `CASHIER`: Limited access (tokenization, viewing masked data)
  - `CUSTOMER_SUPPORT_MANAGER`: View/mask only (no detokenization)

**Access Control Matrix**:
| Role | View | Mask | Tokenize | Detokenize | Process |
|------|------|------|----------|------------|---------|
| SUPER_ADMIN | ✓ | ✓ | ✓ | ✓ | ✓ |
| PCI_ADMIN | ✓ | ✓ | ✓ | ✓ | ✓ |
| FINANCE_MANAGER | ✓ | ✓ | ✓ | ✓ | ✓ |
| PAYMENT_PROCESSOR | ✓ | ✓ | ✓ | ✓ | ✓ |
| CASHIER | ✓ | ✓ | ✓ | ✗ | ✓ |
| CUSTOMER_SUPPORT_MANAGER | ✓ | ✓ | ✗ | ✗ | ✗ |

### Requirement 10: Track and Monitor All Access to Cardholder Data

**Implementation**: PCI Audit Service
- **File**: `services/pci-audit.service.ts`
- **Entity**: `entities/pci-access-log.entity.ts`

**Audit Log Features**:
- Immutable audit logs (no update or delete operations)
- Comprehensive tracking of all PCI data access
- Logged information includes:
  - User ID and email
  - Data type accessed (PAN, CVV, CARD_TOKEN)
  - Action performed (VIEW, TOKENIZE, DETOKENIZE, MASK, PROCESS)
  - Resource ID (transaction/payment reference)
  - Masked value (for audit trail)
  - IP address and User-Agent
  - Request ID (for correlation)
  - Access granted/denied status
  - Denial reason (if applicable)
  - Timestamp

**Data Types Tracked**:
```typescript
enum PCIDataType {
  PAN = 'PAN',              // Primary Account Number
  CVV = 'CVV',              // Card Verification Value
  CARD_TOKEN = 'CARD_TOKEN', // Tokenized card reference
}
```

**Actions Logged**:
```typescript
enum PCIAccessAction {
  VIEW = 'VIEW',
  MASK = 'MASK',
  TOKENIZE = 'TOKENIZE',
  DETOKENIZE = 'DETOKENIZE',  // High-risk operation - always logged
  PROCESS = 'PROCESS',
}
```

**Detokenization Logging**:
- High-risk operation requiring explicit justification
- Separate security log entries for critical operations
- Automatic alerts for excessive detokenization attempts
- Tracking of denied access attempts

### Requirement 10.2: Automated Audit Trails

**Suspicious Activity Detection**:
- **Method**: `getSuspiciousActivity(tenantId, timeWindowHours)`
- Detects:
  - Excessive detokenization attempts (>10 in 24 hours)
  - Multiple denied access attempts (>5 in 24 hours)
  - Severity levels: LOW, MEDIUM, HIGH, CRITICAL

**Compliance Reporting**:
- **Method**: `generateComplianceReport(tenantId, startDate, endDate)`
- Report includes:
  - Total accesses by data type
  - Total accesses by action
  - Denied access count
  - Unique users accessing PCI data
  - Detokenization count
  - Suspicious activity summary
  - Generated timestamp

### Requirement 10.7: Retain Audit Logs for at Least One Year

**Log Retention**:
- **Method**: `archiveOldLogs(retentionDays = 365)`
- Default retention: 365 days (configurable)
- Logs older than retention period are archived (not deleted in production)
- Archive operations are logged

**Database Indexes**:
```sql
CREATE INDEX idx_pci_logs_user_time ON pci_access_logs (userId, accessedAt);
CREATE INDEX idx_pci_logs_type_time ON pci_access_logs (dataType, accessedAt);
CREATE INDEX idx_pci_logs_tenant_time ON pci_access_logs (tenantId, accessedAt);
```

### Requirement 3.3: Mask PAN When Displayed

**Implementation**: Card Data Interceptor
- **File**: `interceptors/card-data.interceptor.ts`
- **Automatic Masking**: NestJS interceptor that automatically masks card data in API responses
- **Recursive Processing**: Traverses nested objects and arrays
- **Field Detection**: Automatically detects PAN fields by name (cardNumber, pan, creditCardNumber, etc.)
- **Sensitive Field Redaction**: CVV, PIN, passwords, encryption keys automatically redacted

**Response Processing**:
- Detects PAN-like fields using heuristics
- Validates using Luhn algorithm before masking
- Adds metadata fields: `last4`, `first6`, `cardBrand`
- Completely redacts sensitive fields (CVV, PIN)

## Security Best Practices Implemented

### 1. Never Log Full PAN
```typescript
// CRITICAL: Never log the full PAN
this.logger.debug(`Masked PAN ending in ${last4}`);
```

### 2. Secure Token Generation
```typescript
// Cryptographically secure token generation
const randomBytes = crypto.randomBytes(32);
const hash = crypto.createHash('sha256')
  .update(`${randomBytes}${tenantId}${timestamp}`)
  .digest('hex');
return `tok_${hash.substring(0, 48)}`;
```

### 3. Encryption Key Validation
```typescript
// Enforce minimum key length for PCI compliance
if (!key || key.length < 32) {
  throw new Error('PCI_ENCRYPTION_KEY must be at least 32 characters');
}
```

### 4. Fail-Closed Logging
```typescript
// PCI DSS: Logging failures must be alerted
if (loggingFails) {
  this.logger.error('Failed to log PCI access: ${error.message}');
  throw error; // Fail-closed: don't allow operation if logging fails
}
```

## Data Flow

### Tokenization Flow
```
1. Client submits card data (PAN, CVV, expiry, name)
   ↓
2. CardMaskingService.tokenize()
   ↓
3. Generate secure token (crypto.randomBytes + SHA256)
   ↓
4. Encrypt card data (AES-256-GCM)
   ↓
5. Store encrypted data with token reference
   ↓
6. Log tokenization event
   ↓
7. Return token + masked PAN to client
```

### Detokenization Flow (High Risk)
```
1. Service requests detokenization with justification
   ↓
2. PCIAccessGuard verifies user role
   ↓
3. Log access attempt (granted/denied)
   ↓
4. CardMaskingService.detokenize()
   ↓
5. Verify tenant ownership
   ↓
6. Decrypt card data
   ↓
7. Log detokenization event with WARNING level
   ↓
8. Return decrypted card data
```

## Environment Variables

```bash
# Required for PCI compliance module
PCI_ENCRYPTION_KEY=<minimum 32 characters>

# Optional configuration
PCI_TOKEN_EXPIRY_DAYS=30
PCI_LOG_RETENTION_DAYS=365
```

## API Usage Examples

### Tokenize Card
```typescript
const cardToken = await cardMaskingService.tokenize({
  pan: '4111111111111111',
  cvv: '123',
  expiryDate: '12/25',
  cardholderName: 'John Doe',
  tenantId: 'tenant-123'
});

// Returns:
{
  token: 'tok_abc123...',
  maskedPan: '411111******1111',
  last4: '1111',
  first6: '411111',
  cardBrand: 'VISA',
  expiresAt: '2024-02-15T...'
}
```

### Check Access and Detokenize
```typescript
// Detokenization requires high-privilege role
const card = await cardMaskingService.detokenize({
  token: 'tok_abc123...',
  tenantId: 'tenant-123',
  userId: 'admin-456',
  reason: 'Processing refund for transaction TX-789'
});

// Automatically logs:
// [PCI AUDIT] DETOKENIZE - User: admin-456, IP: 192.168.1.1,
// Resource: TX-789, Reason: Processing refund for transaction TX-789
```

### Query Audit Logs
```typescript
const logs = await pciAuditService.getAccessLogs(
  'tenant-123',
  {
    userId: 'admin-456',
    action: PCIAccessAction.DETOKENIZE,
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-01-31')
  },
  100
);
```

## Compliance Checklist

- [x] PCI DSS Requirement 3: Protect stored cardholder data
  - [x] AES-256-GCM encryption
  - [x] Tokenization with secure token generation
  - [x] PAN masking for display
  - [x] CVV never stored
  - [x] Automatic token expiration

- [x] PCI DSS Requirement 7: Restrict access by business need-to-know
  - [x] Role-based access control
  - [x] Detokenization restricted to authorized roles
  - [x] Access control enforced at guard level

- [x] PCI DSS Requirement 10: Track and monitor access
  - [x] Immutable audit logs
  - [x] All access logged with full context
  - [x] Detokenization events highlighted
  - [x] Suspicious activity detection
  - [x] Compliance reporting
  - [x] 365-day log retention

- [x] Additional Security Measures
  - [x] Automatic response masking via interceptor
  - [x] Luhn algorithm validation
  - [x] Fail-closed logging (operations fail if logging fails)
  - [x] No full PAN in logs
  - [x] Tenant isolation for tokens

## Audit and Monitoring

### Real-Time Monitoring
- All PCI data access generates audit logs immediately
- High-risk operations (detokenization) trigger WARNING-level logs
- Denied access attempts logged with reason

### Periodic Reviews
- Run compliance reports monthly: `generateComplianceReport()`
- Review suspicious activity: `getSuspiciousActivity()`
- Monitor detokenization frequency per user
- Archive old logs annually: `archiveOldLogs()`

### Alerting Thresholds
- Detokenization: >10 attempts in 24 hours
- Denied access: >5 attempts in 24 hours
- Failed logging: Immediate alert (fail-closed)

## Related Documentation
- Money Matrix Payment Integration: `docs/services/money-matrix.md`
- Transaction Processing: `docs/architecture/transaction-flow.md`
- Security Architecture: `docs/architecture/security.md`
