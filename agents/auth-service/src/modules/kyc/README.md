# KYC Provider Integration Module

Complete Know Your Customer (KYC) verification system for NexusGames Platform with multi-provider support.

## Overview

The KYC module provides comprehensive identity verification, document verification, PEP screening, sanctions checking, and risk scoring capabilities. It supports integration with multiple KYC providers (Jumio, Onfido, Shufti Pro) with a provider-agnostic interface.

## Architecture

### Multi-Provider Design

The module uses a **provider abstraction pattern** that allows seamless switching between KYC providers:

- **IKycProvider Interface**: Standardized interface that all providers must implement
- **Provider Factory**: Automatically selects and configures the active provider based on environment configuration
- **Mock Provider**: Full-featured testing provider that simulates real provider behavior

### Key Features

- **Multi-level KYC**: 4 verification levels (LEVEL_0 to LEVEL_3)
- **Document Verification**: ID, passport, driver's license, utility bills, bank statements
- **Liveness Detection**: Selfie verification with face matching
- **PEP Screening**: Politically Exposed Persons detection
- **Sanctions Checking**: Global sanctions list screening
- **Risk Scoring**: Automated risk assessment (0-100)
- **Webhook Support**: Secure webhook handling with signature verification
- **Audit Logging**: Complete audit trail for compliance
- **Tenant Isolation**: Full multi-tenancy support

## File Structure

```
kyc/
├── entities/
│   ├── kyc-verification.entity.ts    # Verification tracking
│   └── kyc-document.entity.ts        # Document metadata (NO actual files)
├── interfaces/
│   └── kyc-provider.interface.ts     # Provider abstraction
├── providers/
│   ├── jumio.provider.ts             # Jumio integration
│   └── mock-kyc.provider.ts          # Testing provider
├── services/
│   ├── kyc.service.ts                # Core business logic
│   └── kyc.service.spec.ts           # Unit tests
├── controllers/
│   ├── kyc.controller.ts             # Player endpoints
│   └── kyc-webhook.controller.ts     # Provider webhooks
├── dto/
│   └── kyc.dto.ts                    # Data transfer objects
└── kyc.module.ts                     # Module definition
```

## KYC Levels

| Level | Name | Requirements | Access |
|-------|------|--------------|--------|
| LEVEL_0 | Unverified | None | Limited deposits ($100 max) |
| LEVEL_1 | Basic | Email + Phone verified | Standard deposits ($1,000 max) |
| LEVEL_2 | Verified | ID document verified | Full access, unlimited deposits |
| LEVEL_3 | Enhanced | Enhanced due diligence | High-value players, VIP access |

## Provider Interface Design

### Core Methods

```typescript
interface IKycProvider {
  // Initiate verification session
  initiateVerification(params): Promise<KycProviderResponse>

  // Submit document for verification
  submitDocument(params): Promise<DocumentSubmissionResponse>

  // Get verification status
  getVerificationStatus(id): Promise<VerificationStatusResponse>

  // PEP screening
  performPepScreening(player): Promise<PepScreeningResult>

  // Sanctions screening
  performSanctionsScreening(player): Promise<SanctionsScreeningResult>

  // Liveness check
  performLivenessCheck(id, selfie): Promise<LivenessCheckResult>

  // Webhook verification
  verifyWebhook(params): Promise<boolean>
  parseWebhookPayload(payload): Promise<ParsedData>

  // Configuration check
  isConfigured(): boolean
}
```

### Provider Responses

All providers return standardized response objects:

```typescript
interface KycProviderResponse {
  success: boolean
  verificationId: string
  transactionId?: string
  status: KycVerificationStatus
  riskScore?: number
  data?: Record<string, any>
  error?: string
}
```

## API Endpoints

### Player Endpoints (Authenticated)

#### Initiate Verification
```
POST /kyc/verify/initiate
Body: {
  verificationType: 'IDENTITY' | 'ADDRESS' | 'PEP_SCREENING' | ...
  callbackUrl?: string
  successUrl?: string
  errorUrl?: string
}
Response: VerificationResponseDto (includes redirectUrl for provider)
```

#### Submit Document
```
POST /kyc/documents/submit
Body: {
  verificationId: string
  documentType: 'PASSPORT' | 'DRIVERS_LICENSE' | ...
  fileName?: string
  fileUrl?: string
  base64Data?: string
}
Response: DocumentResponseDto
```

#### Get Verification Status
```
GET /kyc/verify/status
Response: VerificationResponseDto[]
```

#### Check KYC Level
```
POST /kyc/verify/check-level
Body: { level: 'LEVEL_1' | 'LEVEL_2' | 'LEVEL_3' }
Response: {
  isVerified: boolean
  currentLevel: KycLevel
  requestedLevel: KycLevel
}
```

#### PEP Screening
```
POST /kyc/screening/pep
Body: {
  firstName: string
  lastName: string
  dateOfBirth?: string
  country?: string
}
Response: PepScreeningResponseDto
```

#### Sanctions Screening
```
POST /kyc/screening/sanctions
Body: { ... }
Response: SanctionsScreeningResponseDto
```

### Webhook Endpoints (Provider Callbacks)

```
POST /kyc/webhooks/jumio          # Jumio webhooks
POST /kyc/webhooks/onfido         # Onfido webhooks
POST /kyc/webhooks/shufti-pro     # Shufti Pro webhooks
POST /kyc/webhooks/mock           # Mock provider (testing)
POST /kyc/webhooks/generic        # Auto-detect provider
```

## Configuration

### Environment Variables

```bash
# Provider Selection
KYC_PROVIDER=mock|jumio|onfido|shufti-pro

# Jumio Configuration
JUMIO_API_TOKEN=your_api_token
JUMIO_API_SECRET=your_api_secret
JUMIO_BASE_URL=https://api.jumio.com
JUMIO_WEBHOOK_SECRET=your_webhook_secret
JUMIO_WORKFLOW_IDENTITY=workflow_id
JUMIO_WORKFLOW_ADDRESS=workflow_id
JUMIO_WORKFLOW_EDD=workflow_id

# Onfido Configuration (TODO)
ONFIDO_API_TOKEN=your_api_token
ONFIDO_WEBHOOK_SECRET=your_webhook_secret

# Shufti Pro Configuration (TODO)
SHUFTI_PRO_CLIENT_ID=your_client_id
SHUFTI_PRO_SECRET_KEY=your_secret_key
```

## Usage Examples

### Initiate Identity Verification

```typescript
// Player initiates ID verification
const result = await kycService.initiateVerification(
  playerId,
  tenantId,
  KycVerificationType.IDENTITY,
  'https://myapp.com/kyc/callback',
  'https://myapp.com/kyc/success',
  'https://myapp.com/kyc/error',
);

// Redirect player to provider's verification page
return { redirectUrl: result.providerResponse.redirectUrl };
```

### Check Player KYC Level

```typescript
// Check if player can make large deposit
const isVerified = await kycService.isVerified(
  playerId,
  tenantId,
  KycLevel.LEVEL_2,
);

if (!isVerified) {
  throw new ForbiddenException('KYC verification required for this action');
}
```

### PEP Screening

```typescript
// Screen player for PEP status
const pepResult = await kycService.performPepScreening(
  playerId,
  tenantId,
  {
    firstName: 'John',
    lastName: 'Doe',
    dateOfBirth: new Date('1990-01-01'),
    country: 'USA',
  },
);

if (pepResult.isPep) {
  // Trigger enhanced due diligence
  await flagForManualReview(playerId, pepResult);
}
```

## Security Features

### Document Storage

**CRITICAL**: This module **NEVER** stores actual document files in the database.

- Only metadata is stored (filename, size, hash)
- Actual documents are stored by the KYC provider
- Provider document IDs are stored for reference
- File hashes (SHA-256) for integrity verification

### Webhook Security

All webhooks are verified before processing:

```typescript
// Signature verification
const isValid = await provider.verifyWebhook({
  signature: headers['x-provider-signature'],
  payload: requestBody,
  headers: allHeaders,
});

if (!isValid) {
  throw new UnauthorizedException('Invalid webhook signature');
}
```

### Tenant Isolation

**Every query includes tenantId**:

```typescript
// All queries enforce tenant isolation
const verification = await verificationRepository.findOne({
  where: { id, playerId, tenantId }, // tenantId ALWAYS required
});
```

### Audit Logging

All KYC actions are logged:

- `KYC_VERIFICATION_INITIATED`
- `KYC_DOCUMENT_SUBMITTED`
- `KYC_VERIFICATION_STATUS_UPDATED`
- `KYC_PEP_SCREENING`
- `KYC_SANCTIONS_SCREENING`

## Testing

### Running Tests

```bash
npm test -- kyc.service.spec.ts
```

### Test Coverage

- 30 test cases covering:
  - Verification initiation
  - Document submission
  - Status updates
  - Level checking
  - PEP/Sanctions screening
  - Tenant isolation
  - Error handling

### Mock Provider for Development

The `MockKycProvider` provides full functionality without external API calls:

```typescript
// Automatically approves verifications after 5 seconds
// Simulates PEP matches for names containing "PEP"
// Simulates sanctions matches for names containing "SANCTION"
// Always returns valid webhook signatures
```

## Integration with App Module

Add to `app.module.ts`:

```typescript
import { KycModule } from './modules/kyc/kyc.module';

@Module({
  imports: [
    // ... other modules
    KycModule,
  ],
})
export class AppModule {}
```

## Database Migrations

Create migration for KYC tables:

```bash
npm run migration:generate -- -n CreateKycTables
```

The migration should create:
- `kyc_verifications` table
- `kyc_documents` table
- Indexes on `playerId`, `tenantId`, `status`, `verificationType`

## Future Enhancements

### Onfido Provider
- [ ] Implement `OnfidoProvider` class
- [ ] Add Onfido-specific workflow mappings
- [ ] Configure Onfido webhook handling

### Shufti Pro Provider
- [ ] Implement `ShuftiProProvider` class
- [ ] Add Shufti Pro-specific API integration
- [ ] Configure Shufti Pro webhook handling

### Additional Features
- [ ] Document expiry notifications
- [ ] Re-verification workflows
- [ ] Batch verification processing
- [ ] Advanced analytics dashboard
- [ ] Machine learning risk scoring

## Compliance Notes

This module is designed to support:
- **GDPR**: Data minimization (no document storage)
- **AML/CTF**: PEP and sanctions screening
- **KYC Regulations**: Multi-level verification
- **Audit Requirements**: Complete audit trail

## Support

For issues or questions:
- Review the provider interface documentation
- Check provider-specific API docs (Jumio, Onfido, etc.)
- Ensure all environment variables are configured
- Review audit logs for debugging

## License

Proprietary - NexusGames Platform
