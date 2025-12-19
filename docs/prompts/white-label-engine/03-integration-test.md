# Integration Test Prompt - White-Label-Engine

## Purpose
Write integration tests for Kafka event publishing and service communication.

## Prompt Template

```
Write integration tests for white-label-engine Kafka event publishing.

Test scenarios:
1. tenant.created event emitted when TenantService.create() succeeds
2. tenant.provisioned event emitted when all provisioning steps complete
3. tenant.suspended event contains correct tenant state
4. Event payload includes: tenantId, timestamp, metadata

Setup:
- Mock KafkaProducerService or use test Kafka broker
- Verify emit() called with correct topic and payload structure
- Test event ordering for related operations

File: agents/white-label-engine/src/shared/kafka/kafka-producer.service.ts
```

## Kafka Events Reference

| Event | Trigger | Payload |
|-------|---------|---------|
| `tenant.created` | TenantService.create() | tenantId, name, tier, ownerEmail |
| `tenant.provisioned` | All provisioning steps complete | tenantId, steps[], duration |
| `tenant.activated` | TenantService.activate() | tenantId, activatedAt |
| `tenant.suspended` | TenantService.suspend() | tenantId, reason |
| `tenant.config.updated` | TenantConfigService.update() | tenantId, changes[] |

## Expected Output
Jest integration tests that:
- Mock or connect to Kafka broker
- Verify event emission
- Validate payload structure
- Test event ordering
