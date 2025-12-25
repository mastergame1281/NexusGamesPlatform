# White-Label-Engine Prompt Templates

Curated prompts for testing, debugging, code review, and architecture design of the white-label-engine service.

## Prompt Index

### Testing Prompts
| # | File | Purpose |
|---|------|---------|
| 01 | [01-unit-test-generation.md](./01-unit-test-generation.md) | Generate Jest unit tests for services |
| 02 | [02-e2e-test-script.md](./02-e2e-test-script.md) | Create E2E API test scripts |
| 03 | [03-integration-test.md](./03-integration-test.md) | Test Kafka event integration |

### Debugging Prompts
| # | File | Purpose |
|---|------|---------|
| 04 | [04-debug-general.md](./04-debug-general.md) | General debugging template |
| 05 | [05-debug-api-key-auth.md](./05-debug-api-key-auth.md) | API key authentication issues |
| 06 | [06-debug-tenant-resolution.md](./06-debug-tenant-resolution.md) | Tenant resolution failures |
| 07 | [07-debug-provisioning.md](./07-debug-provisioning.md) | Provisioning workflow errors |

### Code Review Prompts
| # | File | Purpose |
|---|------|---------|
| 08 | [08-code-review-service.md](./08-code-review-service.md) | Service code review |
| 09 | [09-code-review-security.md](./09-code-review-security.md) | Security-focused review |

### Architecture Design Prompts
| # | File | Purpose |
|---|------|---------|
| 10 | [10-architecture-new-feature.md](./10-architecture-new-feature.md) | Design new features |
| 11 | [11-architecture-scalability.md](./11-architecture-scalability.md) | Scalability analysis |
| 12 | [12-architecture-migration.md](./12-architecture-migration.md) | Migration planning |

### Multi-Tenant Configuration Prompts
| # | File | Purpose |
|---|------|---------|
| 13 | [13-multi-tenant-setup.md](./13-multi-tenant-setup.md) | Create and configure multiple tenants via API |
| 14 | [14-tenant-player-isolation.md](./14-tenant-player-isolation.md) | Player isolation between tenants |
| 15 | [15-bonus-engine-tenant-isolation.md](./15-bonus-engine-tenant-isolation.md) | **CRITICAL** Fix missing tenant isolation in bonus-engine |
| 16 | [16-admin-portal-tenant-guide.md](./16-admin-portal-tenant-guide.md) | Admin portal UI for tenant management |
| 17 | [17-complete-two-tenant-setup-script.md](./17-complete-two-tenant-setup-script.md) | Complete bash script to create 2 tenants with players |
| 18 | [18-tenant-isolation-architecture.md](./18-tenant-isolation-architecture.md) | Multi-tenant architecture deep dive |

## Quick Reference - Key Files

| Purpose | Path |
|---------|------|
| Tenant service | `agents/white-label-engine/src/modules/tenant/tenant.service.ts` |
| API key guard | `agents/white-label-engine/src/modules/api/guards/api-key.guard.ts` |
| JWT auth guard | `agents/white-label-engine/src/common/guards/jwt-auth.guard.ts` |
| Tenant resolver | `agents/white-label-engine/src/middleware/tenant-resolver.middleware.ts` |
| Provisioning | `agents/white-label-engine/src/modules/provisioning/provisioning.service.ts` |
| Kafka producer | `agents/white-label-engine/src/shared/kafka/kafka-producer.service.ts` |

## Usage

1. Copy the prompt template from the relevant file
2. Fill in the placeholders (e.g., `[service name]`, `[error message]`)
3. Execute with Claude or your preferred AI assistant
4. Review and apply the generated output

## Tech Stack Reference

- **Framework**: NestJS 10.3
- **Database**: PostgreSQL 16 + TypeORM 0.3.19
- **Queue**: Bull 4.16.5 (Redis-based)
- **Events**: Kafka (kafkajs 2.2.4)
- **Auth**: JWT + Passport.js
- **Validation**: class-validator
