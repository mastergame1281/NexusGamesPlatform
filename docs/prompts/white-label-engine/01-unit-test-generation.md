# Unit Test Generation Prompt - White-Label-Engine

## Purpose
Generate comprehensive unit tests for white-label-engine services.

## Prompt Template

```
Language: TypeScript (NestJS + Jest)
Service: [TenantService | ApiKeyService | BillingService | ProvisioningService | OnboardingService]
File: agents/white-label-engine/src/modules/[module]/[service].ts

Generate comprehensive unit tests covering:
- All public methods
- Success paths with valid inputs
- Error paths (not found, validation errors, duplicate entries)
- Edge cases: null/undefined inputs, empty arrays, boundary values
- Mock dependencies: TypeORM repositories, external services (AuthServiceClient, Kafka)

Include:
- beforeEach setup with mocked dependencies
- describe blocks organized by method
- Test naming: "should [expected behavior] when [condition]"
- Assertions for return values AND side effects (repository calls, event emissions)

Focus areas for white-label-engine:
- Tenant slug/subdomain uniqueness validation
- API key generation and bcrypt hashing
- Rate limit checking logic
- Provisioning workflow state transitions
- Multi-tenancy isolation (tenant_id filtering)
```

## Target Files
- `agents/white-label-engine/src/modules/tenant/tenant.service.ts`
- `agents/white-label-engine/src/modules/api/api-key.service.ts`
- `agents/white-label-engine/src/modules/billing/billing.service.ts`
- `agents/white-label-engine/src/modules/provisioning/provisioning.service.ts`
- `agents/white-label-engine/src/modules/onboarding/onboarding.service.ts`

## Expected Output
Jest test file with:
- Mocked repository and service dependencies
- Test suites for each public method
- Coverage of success, error, and edge cases
