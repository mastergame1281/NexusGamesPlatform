# PCI DSS Compliance Module

This module implements Payment Card Industry Data Security Standard (PCI DSS) requirements for the Money Matrix service.

## PCI DSS Requirements Implemented

### Requirement 3: Protect Stored Cardholder Data
- **Never store full PAN after authorization**
- **Mask PAN when displayed** (show only first 6 and last 4 digits)
- **Encrypt stored cardholder data** using AES-256-GCM
- **Tokenization** for secure storage and retrieval

### Requirement 4: Encrypt Transmission of Cardholder Data
- TLS 1.2+ enforced for all transmissions (configured at infrastructure level)
- Certificate validation enabled

### Requirement 7: Restrict Access by Business Need to Know
- Role-based access control (RBAC) for cardholder data
- `PCIAccessGuard` validates user permissions before data access
- Different permission levels for different operations

### Requirement 10: Track and Monitor All Access
- **Immutable audit logs** for all cardholder data access
- Tamper-evident logging with database triggers
- Automatic suspicious activity detection
- Compliance reporting capabilities

## Components

### Services

#### CardMaskingService
Handles PAN masking, tokenization, and encryption.

```typescript
// Mask PAN for display
const masked = cardMaskingService.maskPan('4111111111111111');
// Returns: { maskedPan: '411111******1111', last4: '1111', first6: '411111', cardBrand: 'VISA' }

// Tokenize card for storage
const token = await cardMaskingService.tokenize({
  pan: '4111111111111111',
  cvv: '123',
  expiryDate: '12/25',
  cardholderName: 'John Doe',
  tenantId: 'tenant-123',
});

// Detokenize (requires audit logging)
const card = await cardMaskingService.detokenize({
  token: 'tok_abc123...',
  tenantId: 'tenant-123',
  userId: 'user-456',
  reason: 'Process refund',
});
```

#### PCIAuditService
Manages audit logging and compliance reporting.

```typescript
// Log PAN access
await pciAuditService.logPANAccess(
  tenantId,
  userId,
  maskedPan,
  PCIAccessAction.VIEW,
  ipAddress,
);

// Log detokenization (high-risk operation)
await pciAuditService.logDetokenization(
  tenantId,
  userId,
  userEmail,
  maskedPan,
  reason,
  ipAddress,
  resourceId,
  true, // accessGranted
);

// Get suspicious activity
const suspicious = await pciAuditService.getSuspiciousActivity(tenantId, 24);

// Generate compliance report
const report = await pciAuditService.generateComplianceReport(
  tenantId,
  startDate,
  endDate,
);
```

### Guards

#### PCIAccessGuard
Enforces role-based access control for PCI data endpoints.

```typescript
// Use decorator on controller methods
@RequiresPCIAccess(PCIDataType.PAN, PCIAccessAction.DETOKENIZE)
@Get('/cards/:token/detokenize')
async detokenizeCard(@Param('token') token: string) {
  // Only users with PCI_ADMIN, FINANCE_MANAGER, or PAYMENT_PROCESSOR roles can access
}
```

**Required Roles by Action:**

- **DETOKENIZE**: `PCI_ADMIN`, `FINANCE_MANAGER`, `PAYMENT_PROCESSOR`
- **TOKENIZE**: `PCI_ADMIN`, `FINANCE_MANAGER`, `PAYMENT_PROCESSOR`, `CASHIER`
- **VIEW/MASK**: `PCI_ADMIN`, `FINANCE_MANAGER`, `PAYMENT_PROCESSOR`, `CASHIER`, `CUSTOMER_SUPPORT_MANAGER`
- **PROCESS**: `PCI_ADMIN`, `PAYMENT_PROCESSOR`, `CASHIER`

### Interceptors

#### CardDataInterceptor
Automatically masks card data in API responses.

```typescript
// Apply to controller
@UseInterceptors(CardDataInterceptor)
@Controller('payments')
export class PaymentsController {
  // All responses will have card data automatically masked
}
```

The interceptor:
- Detects PAN fields (`pan`, `cardNumber`, `card_number`, etc.)
- Validates using Luhn algorithm
- Automatically masks card numbers
- Redacts sensitive fields (`cvv`, `pin`, `password`, etc.)

## Usage Examples

### Example 1: Payment Processing

```typescript
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly cardMaskingService: CardMaskingService,
    private readonly pciAuditService: PCIAuditService,
  ) {}

  @Post('tokenize')
  @RequiresPCIAccess(PCIDataType.PAN, PCIAccessAction.TOKENIZE)
  async tokenizeCard(@Body() dto: TokenizeCardDto, @Req() request) {
    // Tokenize the card
    const token = await this.cardMaskingService.tokenize(dto);

    // Audit the tokenization
    await this.pciAuditService.logTokenization(
      dto.tenantId,
      request.user.id,
      token.maskedPan,
      token.token,
      request.ip,
    );

    return token;
  }

  @Get(':token/detokenize')
  @RequiresPCIAccess(PCIDataType.PAN, PCIAccessAction.DETOKENIZE)
  async detokenizeCard(
    @Param('token') token: string,
    @Query('reason') reason: string,
    @Req() request,
  ) {
    const tenantId = request.user.tenantId;

    // Detokenize the card
    const card = await this.cardMaskingService.detokenize({
      token,
      tenantId,
      userId: request.user.id,
      reason,
    });

    if (!card) {
      throw new NotFoundException('Token not found or expired');
    }

    // Audit the detokenization
    await this.pciAuditService.logDetokenization(
      tenantId,
      request.user.id,
      request.user.email,
      card.maskedPan,
      reason,
      request.ip,
      token,
      true,
    );

    return card;
  }
}
```

### Example 2: Viewing Transaction Details

```typescript
@Controller('transactions')
@UseInterceptors(CardDataInterceptor) // Auto-mask responses
export class TransactionsController {
  @Get(':id')
  @RequiresPCIAccess(PCIDataType.PAN, PCIAccessAction.VIEW)
  async getTransaction(@Param('id') id: string, @Req() request) {
    const transaction = await this.transactionsService.findOne(id);

    // Audit the view
    await this.pciAuditService.logPANAccess(
      request.user.tenantId,
      request.user.id,
      transaction.maskedPan,
      PCIAccessAction.VIEW,
      request.ip,
      { transactionId: id },
    );

    // Response will be automatically masked by CardDataInterceptor
    return transaction;
  }
}
```

### Example 3: Compliance Monitoring

```typescript
@Controller('pci-compliance')
export class PCIComplianceController {
  constructor(private readonly pciAuditService: PCIAuditService) {}

  @Get('suspicious-activity')
  @Roles('PCI_ADMIN', 'SECURITY_OFFICER')
  async getSuspiciousActivity(@Query('hours') hours: number = 24) {
    return this.pciAuditService.getSuspiciousActivity(
      tenantId,
      hours,
    );
  }

  @Get('compliance-report')
  @Roles('PCI_ADMIN', 'COMPLIANCE_OFFICER')
  async getComplianceReport(
    @Query('startDate') startDate: Date,
    @Query('endDate') endDate: Date,
  ) {
    return this.pciAuditService.generateComplianceReport(
      tenantId,
      startDate,
      endDate,
    );
  }
}
```

## Environment Variables

Required configuration in `.env`:

```bash
# PCI DSS Encryption Key (minimum 32 characters)
PCI_ENCRYPTION_KEY=your-super-secret-encryption-key-min-32-chars

# Database with SSL for PCI compliance
DB_SSL=true

# TLS configuration (handled at infrastructure level)
# Ensure TLS 1.2+ is enforced
```

## Database Migration

Run the migration to create the PCI access logs table:

```bash
npm run migration:run
```

This creates:
- `pci_access_logs` table with proper indexes
- Database triggers to prevent log modification/deletion
- Comments documenting PCI DSS requirements

## Security Best Practices

1. **Never log full PAN** - Always use masked values in logs
2. **Encrypt at rest** - Use AES-256-GCM for card data
3. **Encrypt in transit** - Enforce TLS 1.2+ at load balancer
4. **Audit everything** - Log all access to cardholder data
5. **Least privilege** - Use role-based access control
6. **Monitor actively** - Check for suspicious activity daily
7. **Retain logs** - Keep audit logs for minimum 1 year
8. **Immutable logs** - Prevent log tampering with DB triggers

## Compliance Checklist

- [x] Requirement 3.3: Mask PAN when displayed
- [x] Requirement 3.4: Render PAN unreadable (encryption)
- [x] Requirement 3.5: Document key management procedures
- [x] Requirement 7.1: Limit access by business need to know
- [x] Requirement 7.2: Implement access control systems (RBAC)
- [x] Requirement 10.2: Log all access to cardholder data
- [x] Requirement 10.3: Record audit trail entries
- [x] Requirement 10.5: Protect audit trails (immutable logs)
- [x] Requirement 10.6: Review logs daily
- [x] Requirement 10.7: Retain audit logs for 1 year

## Testing

```bash
# Unit tests
npm test pci-compliance

# Integration tests
npm test -- --testPathPattern=pci-compliance
```

## Monitoring and Alerts

Set up alerts for:
- Excessive detokenization attempts (>10 in 24h)
- Multiple denied access attempts (>5 in 24h)
- Access from unusual IP addresses
- Access outside business hours
- High volume of card data access

## Audit Schedule

- **Daily**: Review suspicious activity
- **Weekly**: Review access logs for anomalies
- **Monthly**: Generate compliance reports
- **Quarterly**: Review and test security controls
- **Annually**: Full PCI DSS compliance audit
