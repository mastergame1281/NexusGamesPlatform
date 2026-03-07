# Feature Requirement: Kafka Resilience & Dead Letter Queue Integration

**Date**: 2026-03-07
**Priority**: High
**Status**: Proposed
**Affected Services**: money-matrix, partner-matrix, bonus-engine, notification-gateway, gammatrix-core

---

## Problem Statement

The Kafka messaging infrastructure has several gaps that caused a **production outage** on 2026-03-07 where ALL deposits were blocked for hours:

1. **Missing Kafka topics** — `fraud.alerts` and potentially `wallet.transactions` topics don't exist on the broker. Since `allowAutoTopicCreation: false` is set on producers, emitting to these topics throws `This server does not host this topic-partition`.
2. **No DLQ on critical consumers** — money-matrix and partner-matrix consumers log failed messages but discard them. Failed messages are permanently lost.
3. **Kafka failures blocking payment-critical paths** — producer `emit()` was re-throwing errors, causing Kafka topic issues to kill the entire deposit/withdrawal flow. (Hotfixed in v1.2.40, but architectural gap remains.)
4. **Inconsistent DLQ implementations** — bonus-engine has inline DLQ (`bonus-engine.dlq` topic), `libs/kafka-dlq` shared library exists but no service uses it.
5. **No topic provisioning automation** — topics are expected to exist but nothing creates them on deployment.

---

## Current State

### Consumer Groups

| Service | Group ID | Topics Consumed | DLQ |
|---|---|---|---|
| money-matrix | `money-matrix-group` | `player.created`, `player.verified`, `player.suspended`, `player.limits.updated`, `bonus.withdrawal.blocked` | None |
| partner-matrix | `partner-matrix-group` | `gammatrix.player.registered`, `gammatrix.wallet.credited`, `gammatrix.wallet.debited`, `game.bet.placed`, `gammatrix.round.settled`, `bonus.bonus.claimed` | None |
| bonus-engine | `bonus-engine-group` | `gammatrix.player.registered`, `gammatrix.player.verified`, `gammatrix.bet.placed`, `gammatrix.bet.won`, `gammatrix.transaction.completed`, `wallet.transactions.withdrawal` | Inline (`bonus-engine.dlq`) |
| notification-gateway | `notification-gateway` | 24 topics | None |
| gammatrix-core | `gammatrix-core-group` | Consumer disabled (producer-only) | N/A |

### Producers

| Service | Topics Produced | Auto-create |
|---|---|---|
| gammatrix-core | `gammatrix.wallet.*`, `gammatrix.transaction.*`, `gammatrix.player.*`, `gammatrix.bet.*`, `gammatrix.round.*` | `true` |
| money-matrix | `wallet.transactions.deposit`, `wallet.transactions.withdrawal`, `fraud.alerts`, `payment.events`, `wallet.transactions` | `false` |
| bonus-engine | `bonus.bonus.*`, `bonus.wagering.*`, `bonus.withdrawal.blocked`, `bonus.loyalty.*`, `bonus.achievement.*`, `bonus-engine.dlq` | `false` |

### Shared Library

`libs/kafka-dlq` — compiled DLQHandler with retry + exponential backoff + DLQ routing. **Not used by any service.**

---

## Requirements

### R1: Topic Provisioning (Critical)

Create all required Kafka topics on broker startup or via an admin script.

**Required topics (full inventory):**

Producer: gammatrix-core
- `gammatrix.wallet.credited`
- `gammatrix.wallet.debited`
- `gammatrix.wallet.locked`
- `gammatrix.wallet.unlocked`
- `gammatrix.transaction.created`
- `gammatrix.transaction.completed`
- `gammatrix.transaction.failed`
- `gammatrix.player.registered`
- `gammatrix.player.verified`
- `gammatrix.player.self_excluded`
- `gammatrix.player.frozen`
- `gammatrix.session.started`
- `gammatrix.session.ended`
- `gammatrix.bet.placed`
- `gammatrix.bet.won`
- `gammatrix.bet.refunded`
- `gammatrix.round.started`
- `gammatrix.round.settled`
- `gammatrix.player.limit_set`
- `gammatrix.player.limit_decreased`
- `gammatrix.player.limit_increase_requested`
- `gammatrix.player.limit_increased`
- `gammatrix.player.limit_checked`
- `gammatrix.player.limit_request_cancelled`
- `gammatrix.player.limit_set_by_admin`

Producer: money-matrix
- `wallet.transactions`
- `wallet.transactions.deposit`
- `wallet.transactions.withdrawal`
- `fraud.alerts`
- `payment.events`

Producer: bonus-engine
- `bonus.bonus.created`
- `bonus.bonus.claimed`
- `bonus.bonus.forfeited`
- `bonus.bonus.expired`
- `bonus.bonus.completed`
- `bonus.wagering.updated`
- `bonus.wagering.completed`
- `bonus.withdrawal.blocked`
- `bonus.loyalty.points_awarded`
- `bonus.loyalty.tier_upgraded`
- `bonus.loyalty.cashback_redeemed`
- `bonus.player.level_up`
- `bonus.achievement.unlocked`
- `bonus.campaign.created`
- `bonus.campaign.optimized`

Cross-service consumer topics (mapped by consumers but produced elsewhere):
- `player.created` (consumed by money-matrix, produced by ?)
- `player.verified` (consumed by money-matrix, produced by ?)
- `player.suspended` (consumed by money-matrix, produced by ?)
- `player.limits.updated` (consumed by money-matrix, produced by ?)
- `game.bet.placed` (consumed by partner-matrix, produced by casino-engine)

DLQ topics:
- `money-matrix.dlq`
- `partner-matrix.dlq`
- `bonus-engine.dlq` (already exists)
- `notification-gateway.dlq`

**Implementation options:**

| Option | Approach | Pros | Cons |
|---|---|---|---|
| A. Init container | Sidecar/init container in Kafka ECS task that runs `kafka-topics.sh --create` for all topics on startup | Runs automatically on deploy, no app changes | Requires custom Docker image or script in task def |
| B. App-level admin | Each service creates its own topics on startup via KafkaJS `admin.createTopics()` | Per-service ownership, no infra changes | Scattered logic, race conditions on first deploy |
| C. Terraform | Manage topics as Terraform resources | GitOps, declarative, auditable | Requires Terraform Kafka provider, more infra complexity |

**Recommended: Option A** — init container with a topic provisioning script. Single source of truth, runs before any service starts.

### R2: DLQ Integration for money-matrix (Critical)

Integrate `libs/kafka-dlq` DLQHandler into money-matrix consumer.

**Acceptance criteria:**
- [ ] Failed messages are retried with exponential backoff (3 retries, 1s/2s/4s)
- [ ] After max retries, messages are routed to `money-matrix.dlq` topic
- [ ] DLQ messages include: original topic, partition, offset, error message, retry count, timestamps
- [ ] Player-created/verified/suspended events that fail don't block other message processing
- [ ] CloudWatch alarm on DLQ message count > 0

### R3: DLQ Integration for partner-matrix (Critical)

Integrate `libs/kafka-dlq` DLQHandler into partner-matrix consumer.

**Acceptance criteria:**
- [ ] Failed messages are retried with exponential backoff (3 retries, 1s/2s/4s)
- [ ] After max retries, messages are routed to `partner-matrix.dlq` topic
- [ ] Commission calculation failures are captured in DLQ (not silently dropped)
- [ ] Wallet credited/debited failures don't lose deposit/withdrawal tracking data
- [ ] CloudWatch alarm on DLQ message count > 0

### R4: Standardize bonus-engine DLQ (Medium)

Replace inline DLQ in bonus-engine with `libs/kafka-dlq` shared library.

**Acceptance criteria:**
- [ ] Remove inline DLQ code from `kafka.service.ts` (lines 180-199)
- [ ] Integrate `libs/kafka-dlq` DLQHandler
- [ ] Maintain backward compatibility with existing `bonus-engine.dlq` topic
- [ ] Retry headers (`x-retry-attempt`, etc.) added to failed messages

### R5: DLQ Integration for notification-gateway (Medium)

**Acceptance criteria:**
- [ ] Failed notification messages retried 3 times
- [ ] After max retries, routed to `notification-gateway.dlq`
- [ ] Non-critical notification failures never block consumer group progress

### R6: Producer Resilience Standardization (High)

Ensure all producers handle Kafka failures gracefully.

**Current state after v1.2.40 hotfix:**

| Service | Producer error handling | Status |
|---|---|---|
| money-matrix | Logs error, does NOT throw (v1.2.40) | Fixed |
| gammatrix-core | Returns `false` on failure, does NOT throw | OK |
| bonus-engine | Returns `false` on failure, does NOT throw | OK |

**Acceptance criteria:**
- [ ] No producer `emit()` method throws on Kafka failure (audit all services)
- [ ] All producers log failed messages with full context (topic, key, error)
- [ ] Consider local buffer/retry for transient failures (optional)
- [ ] `isConnected` flag prevents sending to disconnected brokers (already in place)

### R7: Kafka Health Monitoring (Medium)

**Acceptance criteria:**
- [ ] CloudWatch metric filter for `This server does not host this topic-partition` across all services
- [ ] CloudWatch metric filter for `ENOTFOUND kafka` (DNS resolution failures)
- [ ] CloudWatch metric filter for `KafkaJSNumberOfRetriesExceeded` (consumer crash)
- [ ] CloudWatch metric filter for DLQ message production (`Sent.*to DLQ`, `Message sent to DLQ`)
- [ ] SNS alert to ops team on any of the above
- [ ] Health endpoint in each service reports Kafka consumer/producer connection status

### R8: Topic-Partition Error Root Cause (Critical — Immediate)

The `fraud.alerts` topic throws `This server does not host this topic-partition`. Need to:

- [ ] Exec into Kafka broker and list all existing topics
- [ ] Create missing topics manually (`fraud.alerts`, `wallet.transactions`, `payment.events`, etc.)
- [ ] Verify partition assignment after topic creation
- [ ] Force-redeploy money-matrix to clear cached metadata
- [ ] Confirm deposits flow end-to-end after fix

**Blocked by**: Kafka container doesn't support ECS exec (no SSM agent). Need to either:
1. Update Kafka task definition with `initProcessEnabled: true` and an image that includes SSM, OR
2. Run a one-off admin container in the same VPC with Kafka tools, OR
3. Add a Kafka admin API endpoint to gammatrix-core (temporary)

---

## Task Breakdown

### Phase 1: Unblock Production (Immediate)

| Task | Priority | Estimate | Depends On |
|---|---|---|---|
| R8: Create missing Kafka topics on broker | P0 | 1h | Kafka exec access |
| R6: Audit all producer error handling | P0 | 1h | — |
| R1: Topic provisioning init container | P1 | 3h | Kafka task def access |

### Phase 2: DLQ Integration (This Sprint)

| Task | Priority | Estimate | Depends On |
|---|---|---|---|
| R2: money-matrix DLQ integration | P1 | 3h | R1 (DLQ topic exists) |
| R3: partner-matrix DLQ integration | P1 | 3h | R1 (DLQ topic exists) |
| R4: bonus-engine DLQ standardization | P2 | 2h | — |
| R5: notification-gateway DLQ | P2 | 2h | — |

### Phase 3: Monitoring (Next Sprint)

| Task | Priority | Estimate | Depends On |
|---|---|---|---|
| R7: CloudWatch metric filters + alarms | P1 | 2h | — |
| R7: Health endpoint Kafka status | P2 | 1h per service | — |

---

## Risk Assessment

| Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|
| Missing topics block payments again | High | Medium | R1 topic provisioning prevents recurrence |
| DLQ topic itself doesn't exist | Medium | High | Include DLQ topics in R1 provisioning |
| DLQ fills up with no alerting | Medium | Medium | R7 monitoring catches this |
| Consumer group rebalance during DLQ deploy | Low | Low | Rolling deploy, one service at a time |
| `libs/kafka-dlq` has bugs (untested in prod) | Medium | Low | Test with bonus-engine first (R4), then roll out |

---

## Out of Scope

- Multi-broker Kafka cluster (currently single broker KRaft mode)
- Kafka schema registry / Avro serialization
- Exactly-once semantics (current design is at-least-once with idempotent consumers)
- Kafka Connect for DB sync
- Consumer lag monitoring dashboard (future iteration)
