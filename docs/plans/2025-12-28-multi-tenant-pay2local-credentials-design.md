# Multi-Tenant Pay2Local Credentials Design

**Date**: 2025-12-28
**Status**: Approved
**Author**: Design Session

## Overview

This design enables multi-tenant support for the Pay2Local payment provider by migrating from environment variable-based credentials to database-stored, tenant-specific credentials. Each tenant will have their own Pay2Local merchant account with unique access keys and public keys.

## Problem Statement

The current Pay2Local provider implementation reads credentials from environment variables (`PAY2LOCAL_ACCESS_KEY`, `PAY2LOCAL_PUBLIC_KEY`, `PAY2LOCAL_BASE_URL`, `PAY2LOCAL_REDIRECT_URL`), which are global to the application. In a multi-tenant system, each tenant needs their own Pay2Local merchant account with unique credentials.

## Architecture Overview

### Solution Components

1. **PaymentProviderFactory Service**: Central factory responsible for instantiating payment provider instances (Pay2Local, Stripe, etc.) with tenant-specific credentials fetched from the `tenant_payment_providers` table.

2. **Enhanced Pay2LocalProvider**: Refactor the provider class to accept credentials via constructor injection rather than reading from environment variables. Each instance is immutable and bound to a specific tenant's configuration.

3. **Credential Management Flow**: When a payment is initiated, the system retrieves the tenant context, uses the factory to create a provider instance with decrypted credentials, executes the payment operation, then discards the instance (no caching of credentials in memory).

### Key Benefits

- Complete tenant isolation - credentials never leak between tenants
- No global environment variables - easier to manage in Kubernetes
- Extensible pattern for adding new providers
- Credentials validated at configuration time, reducing runtime failures

## Database Schema

### No Migration Required

The existing `tenant_payment_providers` table already supports the required structure. The `credentials` JSONB column is flexible enough to store Pay2Local's requirements.

### Pay2Local Credential Structure

Stored in `credentials` JSONB column:

```typescript
{
  accessKey: string;      // Pay2Local merchant access key
  publicKey: string;      // Pay2Local public key for signatures
  baseUrl: string;        // Pay2Local API endpoint (e.g., https://api.pay2local.com)
  redirectUrl: string;    // Callback URL for payment completion
}
```

All credentials are automatically encrypted using AES-256-GCM before storage via `EncryptionService`.

### Auto-Provisioning Behavior

When a tenant attempts to use Pay2Local but no `tenant_payment_providers` record exists:

1. System creates a new record with `status: 'PENDING_SETUP'`
2. Credentials remain empty (`{}`)
3. Payment fails with error: `Pay2LocalProviderNotConfiguredException`
4. Admin is notified to configure credentials via the API

### Status Transitions

- `PENDING_SETUP` → Created automatically, credentials empty
- `PENDING_SETUP` → `ACTIVE` → After admin saves & validates credentials
- `ACTIVE` → `INACTIVE` → Admin disables provider
- `INACTIVE` → `ACTIVE` → Admin re-enables provider

## PaymentProviderFactory Service Implementation

### Location

`agents/money-matrix/src/modules/providers/services/payment-provider.factory.ts`

### Responsibilities

1. Fetch and decrypt tenant-specific credentials from database
2. Instantiate provider classes with credentials injected via constructor
3. Handle auto-provisioning when credentials don't exist
4. Validate provider status before creating instances

### Core Method Signature

```typescript
async createProvider<T>(
  tenantId: string,
  providerCode: 'pay2local' | 'stripe' | ...,
  options?: { autoProvision?: boolean }
): Promise<T>
```

### Implementation Flow

1. Query `tenant_payment_providers` table for the tenant + provider combination
2. If not found and `autoProvision: true` → create PENDING_SETUP record, throw `ProviderNotConfiguredException`
3. If status is not `ACTIVE` → throw `ProviderNotActiveException`
4. Decrypt credentials using `EncryptionService`
5. Switch on `providerCode` and instantiate the appropriate provider class
6. Return typed provider instance

### Provider Constructor Changes

Refactor `Pay2LocalProvider` to accept configuration object:

```typescript
constructor(
  private readonly config: {
    accessKey: string;
    publicKey: string;
    baseUrl: string;
    redirectUrl: string;
  },
  httpService: HttpService
)
```

### Usage Example

In payment service:

```typescript
const provider = await this.providerFactory.createProvider<Pay2LocalProvider>(
  tenantId,
  'pay2local',
  { autoProvision: true }
);
await provider.processDeposit(depositDto);
```

### Error Handling

- `ProviderNotConfiguredException` - credentials not set up
- `ProviderNotActiveException` - provider disabled for tenant
- `InvalidCredentialsException` - decryption failed

## Provider Credential Validation

### Validation Trigger

When admin calls the `POST /tenant-providers/:providerId/enable` or `PATCH /tenant-providers/:providerId` endpoints with new credentials.

### Validation Flow

1. Admin submits credentials via API
2. Before encrypting and saving to database, create a temporary Pay2Local provider instance with the submitted credentials
3. Make a test API call to Pay2Local - use a lightweight endpoint like checking account balance or making a test authentication request
4. If validation succeeds → encrypt credentials, save to database, set status to `ACTIVE`
5. If validation fails → return detailed error to admin, don't save credentials

### Test Endpoint Options

Choose one of these approaches:

- **Option A**: Call Pay2Local's authentication endpoint (`/auth/verify` or similar) to verify keys work
- **Option B**: Make a minimal transaction status check call with a dummy request ID (should fail gracefully but authenticate successfully)
- **Option C**: Use Pay2Local's dedicated credential validation endpoint if they provide one

### Validation Service Method

```typescript
async validatePay2LocalCredentials(credentials: {
  accessKey: string;
  publicKey: string;
  baseUrl: string;
  redirectUrl: string;
}): Promise<{ valid: boolean; error?: string }>
```

### Enhanced API Response

Success response:

```typescript
{
  success: true,
  provider: { id, status: 'ACTIVE', credentialsConfigured: true }
}
```

Validation failure response:

```typescript
{
  success: false,
  error: 'CREDENTIAL_VALIDATION_FAILED',
  details: 'Invalid access key or public key. Please check your Pay2Local merchant dashboard.'
}
```

### Retry Logic

No automatic retries during validation - if it fails, admin must fix credentials and resubmit.

## Migration Strategy

### Clean Break Approach

Remove all Pay2Local environment variables and require database-based configuration.

### Step 1: Code Changes

- Implement `PaymentProviderFactory` service
- Refactor `Pay2LocalProvider` constructor to accept config object
- Update all payment processing code to use factory instead of directly instantiating providers
- Add credential validation logic to tenant-provider controller
- Remove all references to `process.env.PAY2LOCAL_*` from Pay2Local provider

### Step 2: Environment Variable Removal

Remove from all deployment configs (staging, production):

- `PAY2LOCAL_ACCESS_KEY`
- `PAY2LOCAL_PUBLIC_KEY`
- `PAY2LOCAL_BASE_URL`
- `PAY2LOCAL_REDIRECT_URL`

Keep only:

- `ENCRYPTION_KEY` (required for credential encryption/decryption)

### Step 3: Tenant Configuration

Before deploying to production:

1. Identify all tenants currently using Pay2Local
2. Contact tenant admins to obtain their Pay2Local merchant credentials
3. Use admin API to configure credentials for each tenant via `POST /tenant-providers/{pay2local-provider-id}/enable`
4. Verify each tenant's credentials pass validation
5. Test a small payment transaction for each tenant

### Step 4: Deployment

1. Deploy code changes to staging
2. Configure staging tenants with test Pay2Local credentials
3. Run integration tests
4. Deploy to production during low-traffic window
5. Monitor error logs for any `ProviderNotConfiguredException` errors

### Rollback Plan

If issues arise, revert deployment and temporarily re-add environment variables as a hotfix while investigating the issue.

### Documentation Updates

- Update deployment README with new credential configuration process
- Create admin guide for configuring Pay2Local credentials via API
- Add runbook for troubleshooting credential validation failures

## Implementation Files

### New Files

- `agents/money-matrix/src/modules/providers/services/payment-provider.factory.ts` - Factory service
- `agents/money-matrix/src/modules/providers/exceptions/*.exception.ts` - Custom exceptions

### Modified Files

- `agents/money-matrix/src/modules/providers/integrations/pay2local.provider.ts` - Constructor changes
- `agents/money-matrix/src/modules/providers/controllers/tenant-provider.controller.ts` - Add validation
- `agents/money-matrix/src/modules/providers/services/tenant-provider.service.ts` - Integration with factory
- `agents/money-matrix/src/modules/providers/providers.module.ts` - Register factory service

## Testing Strategy

### Unit Tests

- `PaymentProviderFactory` creation logic
- `Pay2LocalProvider` with mocked config
- Credential validation service
- Auto-provisioning logic

### Integration Tests

- End-to-end payment flow with tenant-specific credentials
- Credential validation with real Pay2Local test credentials
- Error handling for missing/invalid credentials
- Multi-tenant isolation (ensure tenant A cannot use tenant B's credentials)

### Manual Testing

- Configure credentials for test tenant via API
- Verify validation catches invalid credentials
- Process test deposit and withdrawal
- Verify auto-provisioning creates PENDING_SETUP records

## Security Considerations

- All credentials encrypted at rest using AES-256-GCM
- Credentials decrypted only when creating provider instances (in-memory, never cached)
- API responses never expose raw credentials (only `{ configured: true }` flag)
- Tenant isolation enforced at database query level
- Validation prevents storing invalid credentials

## Future Enhancements

- Support for credential rotation (versioning system)
- Audit logging for credential changes
- Webhook signature verification per tenant
- Provider health monitoring per tenant
- Automatic credential expiration warnings
