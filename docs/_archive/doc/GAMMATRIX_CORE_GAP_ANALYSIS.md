# Gammatrix Core Service - Gap Analysis & Development Plan

**Date**: November 27, 2025
**Version**: 1.0.0
**Status**: ✅ Implementation Complete - Ready for Testing
**Priority**: CRITICAL (Central Platform Service)

---

## Overview

Gammatrix Core is the **central microservice** for NexusGamesPlatform, handling player management, wallet operations, authentication, bonuses, and serves as the integration hub for all other services.

## Deployment Summary

| Environment | Status | Endpoint |
|-------------|--------|----------|
| Staging | **Deployed** | `https://api.staging.nexusgames.xyz/gammatrix/*` |
| Production | Pending | TBD |

---

## Architecture

### Service Details

| Property | Value |
|----------|-------|
| Port | 8001 |
| Kong Route | `/gammatrix/*` |
| Namespace | applications |
| Replicas | 1 (needs HPA) |
| Image | `nexusgamesstaging.azurecr.io/gammatrix-core:staging-latest` |
| API Prefix | `/api/v1` |

### Dependencies

| Service | Endpoint | Status |
|---------|----------|--------|
| PostgreSQL | Azure PostgreSQL | Connected |
| Redis | `redis.gateway:6379` | Connected |
| Kafka | `kafka.messaging:9092` | **Disabled (commented)** |

### Dependent Services (Consumers)

| Service | Integration Status | Calls |
|---------|-------------------|-------|
| Money Matrix | **Partial** | Wallet balance, credit/debit |
| Casino Engine | **Partial** | Player validation, wallet ops |
| Bonus Engine | Internal Module | N/A (part of gammatrix-core) |
| Compliance Engine | **Not Integrated** | Player limits, KYC status |
| Analytics Platform | **Not Integrated** | Player events, transaction data |

---

## Current Implementation Status

### Implemented Features ✅

| Module | Endpoints | Status |
|--------|-----------|--------|
| Auth | 9 endpoints | ✅ Complete |
| Player | 6 endpoints | ✅ Complete |
| Wallet | 5 endpoints | ⚠️ Partial |
| Transaction | 2 endpoints | ⚠️ Partial |
| Bonus | 11 endpoints | ✅ Complete |
| Campaign | 10 endpoints | ✅ Complete |
| Loyalty | 10 endpoints | ✅ Complete |
| Gamification | 10 endpoints | ✅ Complete |
| KYC | 3 endpoints | ⚠️ Basic |
| Health | 3 endpoints | ✅ Complete |

### Existing Wallet Endpoints

| Method | Endpoint | Guard | Notes |
|--------|----------|-------|-------|
| GET | `/wallets/player/:playerId` | ServiceAuth | ✅ Works |
| GET | `/wallets/:id` | ServiceAuth | ✅ Works |
| GET | `/wallets/:id/balance` | ServiceAuth | ✅ Works |
| POST | `/wallets/:id/reserve` | ServiceAuth | ✅ Works |
| POST | `/wallets/:id/release` | ServiceAuth | ✅ Works |

### Existing Service Methods (Not Exposed)

| Service | Method | Status |
|---------|--------|--------|
| WalletService | `createWallet()` | ❌ No HTTP endpoint |
| WalletService | `credit()` | ❌ No HTTP endpoint |
| WalletService | `debit()` | ❌ No HTTP endpoint |
| TransactionService | `create()` | ❌ No HTTP endpoint |

---

## Gap Analysis

### PRIORITY 1: Critical Wallet Endpoints (Money Matrix Integration)

These endpoints are **BLOCKING** Money Matrix full integration:

| # | Endpoint | Method | Purpose | Blocker For |
|---|----------|--------|---------|-------------|
| 1 | `/wallets` | POST | Create wallet for player | Player onboarding |
| 2 | `/wallets/:id/credit` | POST | Credit wallet (deposits) | Deposit flow |
| 3 | `/wallets/:id/debit` | POST | Debit wallet (withdrawals) | Withdrawal flow |
| 4 | `/wallets/player/:playerId/currency/:currency` | GET | Find wallet by currency | Balance checks |
| 5 | `/wallets/:id/lock` | POST | Lock wallet (fraud) | Risk management |
| 6 | `/wallets/:id/unlock` | POST | Unlock wallet | Risk management |

### PRIORITY 2: Player Management Endpoints

| # | Endpoint | Method | Purpose | Blocker For |
|---|----------|--------|---------|-------------|
| 7 | `/players/:id/limits` | GET | Get RG limits | Compliance |
| 8 | `/players/:id/limits` | PUT | Update RG limits | Self-exclusion |
| 9 | `/players/:id/freeze` | POST | Regulatory freeze | AML compliance |
| 10 | `/players/:id/wallets` | GET | Get all player wallets | Money Matrix |

### PRIORITY 3: Transaction Endpoints

| # | Endpoint | Method | Purpose | Blocker For |
|---|----------|--------|---------|-------------|
| 11 | `/transactions` | POST | Create transaction (internal) | Audit trail |
| 12 | `/transactions/player/:playerId` | GET | Player transaction history | Reporting |
| 13 | `/transactions/:id/status` | PUT | Update transaction status | Settlement |

### PRIORITY 4: Admin & Reporting Endpoints

| # | Endpoint | Method | Purpose |
|---|----------|--------|---------|
| 14 | `/admin/wallets` | GET | List all wallets |
| 15 | `/admin/wallets/:id/adjust` | POST | Manual adjustment |
| 16 | `/admin/players/search` | GET | Advanced player search |
| 17 | `/reports/daily-settlement` | GET | Settlement report |

### PRIORITY 5: Infrastructure Gaps

| # | Item | Current | Required |
|---|------|---------|----------|
| 18 | HPA | Missing | 2-10 replicas |
| 19 | PDB | Missing | minAvailable: 1 |
| 20 | NetworkPolicy | Missing | Ingress/Egress rules |
| 21 | ConfigMap | Missing | Non-sensitive config |
| 22 | ServiceAccount | Missing | RBAC |
| 23 | Kafka | Disabled | Enable for events |
| 24 | Circuit Breaker | Missing | External call protection |

---

## Integration Matrix

### Kong Gateway Integration

**Current Route**: `/gammatrix/*` → `http://gammatrix-core.applications:8001`

**Missing Kong Plugins**:
- [ ] Rate limiting per endpoint
- [ ] Request size limits
- [ ] Response transformation

### Kafka Topics (To Enable)

| Topic | Direction | Purpose | Status |
|-------|-----------|---------|--------|
| `player.registered` | Producer | New player event | **Disabled** |
| `player.updated` | Producer | Profile changes | **Not Implemented** |
| `wallet.credited` | Producer | Deposit completed | **Not Implemented** |
| `wallet.debited` | Producer | Withdrawal completed | **Not Implemented** |
| `transaction.created` | Producer | New transaction | **Not Implemented** |
| `game.bet.placed` | Consumer | Wagering tracking | **Disabled** |
| `game.round.completed` | Consumer | Win tracking | **Disabled** |

### Service-to-Service Auth

**Current Implementation**: ✅ ServiceAuthGuard

```
Header: X-Internal-Api-Key: <INTERNAL_API_KEY>
Header: X-Service-Name: <calling-service>
```

**Consumers**:
- Money Matrix → Gammatrix Core (wallet ops)
- Casino Engine → Gammatrix Core (player validation)
- Compliance Engine → Gammatrix Core (limits)

---

## Development TODO List

### Phase 1: Critical Wallet Endpoints ✅ COMPLETED

- [x] **1.1** Create `POST /api/v1/wallets` endpoint
  - Request: `{ playerId, currency, walletType }`
  - Response: Created wallet object
  - Guard: ServiceAuthGuard

- [x] **1.2** Create `POST /api/v1/wallets/:id/credit` endpoint ✅
- [x] **1.3** Create `POST /api/v1/wallets/:id/debit` endpoint ✅
- [x] **1.4** Create `GET /api/v1/wallets/player/:playerId/currency/:currency` endpoint ✅
- [x] **1.5** Create `POST /api/v1/wallets/:id/lock` endpoint ✅
- [x] **1.6** Create `POST /api/v1/wallets/:id/unlock` endpoint ✅

### Phase 2: Player Management ✅ COMPLETED

- [x] **2.1** Create `GET /api/v1/players/:id/limits` endpoint ✅
- [x] **2.2** Create `PUT /api/v1/players/:id/limits` endpoint ✅
- [x] **2.3** Create `POST /api/v1/players/:id/freeze` endpoint ✅
- [x] **2.4** Create `GET /api/v1/players/:id/wallets` endpoint ✅
- [x] **2.5** Create `POST /api/v1/players/:id/self-exclude` endpoint ✅
- [x] **2.6** Create `POST /api/v1/players/:id/check-deposit-limit` endpoint ✅

### Phase 3: Transaction Endpoints ✅ COMPLETED

- [x] **3.1** Create `POST /api/v1/transactions` endpoint ✅
- [x] **3.2** Create `GET /api/v1/transactions/player/:playerId` endpoint ✅
- [x] **3.3** Create `PUT /api/v1/transactions/:id/status` endpoint ✅

### Phase 4: Kafka Integration ✅ COMPLETED

- [x] **4.1** Enable KafkaModule in app.module.ts ✅
- [x] **4.2** Add Kafka event publishing to wallet/transaction operations ✅
  - `gammatrix.wallet.credited` - Wallet credit events
  - `gammatrix.wallet.debited` - Wallet debit events
  - `gammatrix.wallet.locked` - Wallet lock events
  - `gammatrix.wallet.unlocked` - Wallet unlock events
  - `gammatrix.transaction.created` - Transaction creation events
  - `gammatrix.transaction.completed` - Transaction completion events
  - `gammatrix.transaction.failed` - Transaction failure events
- [x] **4.3** KafkaService with optional connection (KAFKA_ENABLED env var) ✅
- [x] **4.4** Updated deployment with Kafka env vars from ConfigMap ✅

### Phase 5: Infrastructure ✅ COMPLETED

- [x] **5.1** Create `gammatrix-core-configmap.yaml` ✅
- [x] **5.2** Create `gammatrix-core-hpa.yaml` (2-10 replicas) ✅
- [x] **5.3** Create `gammatrix-core-pdb.yaml` (minAvailable: 1) ✅
- [x] **5.4** Create `gammatrix-core-networkpolicy.yaml` ✅
- [x] **5.5** Create `gammatrix-core-serviceaccount.yaml` ✅
- [x] **5.6** Update deployment with resource limits (2 replicas, 256Mi-512Mi) ✅
- [ ] **5.7** Add circuit breaker for external calls

### Phase 6: Admin & Reporting ✅ COMPLETED

- [x] **6.1** Create `GET /api/v1/admin/wallets` endpoint ✅
  - Paginated wallet listing with filters (playerId, currency, status)
- [x] **6.2** Create `POST /api/v1/admin/wallets/:id/adjust` endpoint ✅
  - Manual balance adjustment with audit trail
  - Supports both credit and debit adjustments
- [x] **6.3** Create `GET /api/v1/admin/players/search` endpoint ✅
  - Advanced player search (email, username, name, status, vipTier, registration date)
- [x] **6.4** Create `GET /api/v1/admin/reports/daily-settlement` endpoint ✅
  - Daily settlement report with deposits, withdrawals, GGR metrics
  - Active players, new registrations, first-time depositors

---

## Testing Requirements

### Unit Tests

- [ ] WalletService.credit() - success, insufficient balance, locked wallet
- [ ] WalletService.debit() - success, insufficient balance, locked wallet
- [ ] WalletService.createWallet() - success, duplicate wallet
- [ ] PlayerService.freeze() - success, already frozen
- [ ] TransactionService.create() - success, duplicate externalId

### Integration Tests

- [ ] Money Matrix → Gammatrix Core credit flow
- [ ] Money Matrix → Gammatrix Core debit flow
- [ ] Casino Engine → Gammatrix Core balance check
- [ ] Kafka event publishing verification

### Load Tests

- [ ] 1000 concurrent wallet balance checks
- [ ] 100 concurrent credit/debit operations
- [ ] Verify pessimistic locking under load

---

## Deployment Commands

### Build and Push Image

```bash
az acr build --registry nexusgamesstaging \
  --image gammatrix-core:staging-latest \
  --file agents/gammatrix-core/Dockerfile .
```

### Apply Manifests

```bash
# Apply all resources
kubectl apply -f infrastructure/k8s/base/agents/gammatrix-deployment.yaml
kubectl apply -f infrastructure/k8s/base/agents/gammatrix-service.yaml
kubectl apply -f infrastructure/k8s/base/agents/gammatrix-core-configmap.yaml
kubectl apply -f infrastructure/k8s/base/agents/gammatrix-core-hpa.yaml
kubectl apply -f infrastructure/k8s/base/agents/gammatrix-core-pdb.yaml

# Restart deployment
kubectl rollout restart deployment/gammatrix-core -n applications

# Check status
kubectl rollout status deployment/gammatrix-core -n applications
```

### Verify Endpoints

```bash
# Health check
curl https://api.staging.nexusgames.xyz/gammatrix/api/v1/health

# Get player wallets (with JWT)
curl https://api.staging.nexusgames.xyz/gammatrix/api/v1/wallets/player/<playerId> \
  -H "Authorization: Bearer <JWT>"

# Credit wallet (service-to-service)
curl -X POST https://api.staging.nexusgames.xyz/gammatrix/api/v1/wallets/<walletId>/credit \
  -H "X-Internal-Api-Key: <API_KEY>" \
  -H "X-Service-Name: money-matrix" \
  -H "Content-Type: application/json" \
  -d '{"amount": 100.00, "transactionId": "txn-001", "type": "DEPOSIT"}'
```

---

## Rollback

```bash
# Rollback to previous version
kubectl rollout undo deployment/gammatrix-core -n applications

# Check rollout history
kubectl rollout history deployment/gammatrix-core -n applications
```

---

## Cross-Service Integration Analysis

### Casino-Engine Integration Gaps

**Current Status**: Partial integration with HTTP fallback pattern

#### Working Integrations
| Endpoint | Purpose | Status |
|----------|---------|--------|
| `GET /api/v1/players/:id` | Player details for game launch | ✅ Works |
| `GET /api/v1/wallets/player/:playerId` | Balance for GSC callbacks | ✅ Works |
| `GET /api/v1/wallets/:id/balance` | Wallet balance check | ✅ Works |

#### Broken/Missing Integrations
| Issue | Severity | Location |
|-------|----------|----------|
| `POST /wallets/:id/credit` not exposed | **CRITICAL** | WalletService method exists, no HTTP endpoint |
| `POST /wallets/:id/debit` not exposed | **CRITICAL** | WalletService method exists, no HTTP endpoint |
| JWT timestamp validation DISABLED | **HIGH** | `callback-auth.guard.ts:35` |
| No KYC check before game launch | **HIGH** | `game-launch.service.ts:104` |
| Currency validation disabled | **MEDIUM** | `game-launch.service.ts:136` |
| No idempotency keys on transactions | **HIGH** | Missing header support |
| Weak session password (MD5) | **HIGH** | `game-launch.service.ts:294` |
| No wallet creation on first access | **MEDIUM** | Returns 0 balance if not found |

#### Missing Kafka Events
| Topic | Direction | Status |
|-------|-----------|--------|
| `player.updated` | Gammatrix → Casino | **Not Published** |
| `wallet.credited` | Gammatrix → Casino | **Not Published** |
| `wallet.debited` | Gammatrix → Casino | **Not Published** |
| `kyc.verified` | Gammatrix → Casino | **Not Published** |

### Compliance-Engine Integration Gaps

**Current Status**: Skeleton service only - NO implementation

#### Missing Gammatrix-Core Endpoints for Compliance
| Endpoint | Purpose | Priority |
|----------|---------|----------|
| `GET /players/:id/responsible-gaming-limits` | RG limits check | HIGH |
| `PUT /players/:id/responsible-gaming-limits` | Update limits | HIGH |
| `POST /players/:id/check-deposit-limit` | Pre-deposit validation | HIGH |
| `GET /kyc/player/:id/status` | KYC status summary | MEDIUM |
| `GET /players/:id/aml-status` | AML risk profile | MEDIUM |
| `POST /players/:id/self-exclude` | Self-exclusion | HIGH |

#### Missing Kafka Events for Compliance
| Topic | Purpose | Status |
|-------|---------|--------|
| `kyc.document.uploaded` | Document submission | **Not Published** |
| `kyc.verified` | KYC approved | **Not Published** |
| `kyc.rejected` | KYC rejected | **Not Published** |
| `aml.alert.triggered` | High-risk detected | **Not Published** |
| `player.limits.breached` | Limit exceeded | **Not Published** |
| `player.self_excluded` | Self-exclusion | **Not Published** |

### Money-Matrix Integration Gaps

**Current Status**: GammatrixCoreClient exists but endpoints missing

#### Client Methods vs Endpoints
| Client Method | Expected Endpoint | Status |
|---------------|-------------------|--------|
| `getPlayerWallets()` | `GET /wallets/player/:id` | ✅ Works |
| `getWallet()` | `GET /wallets/:id` | ✅ Works |
| `getBalance()` | `GET /wallets/:id/balance` | ✅ Works |
| `creditWallet()` | `POST /wallets/:id/credit` | ❌ **MISSING** |
| `debitWallet()` | `POST /wallets/:id/debit` | ❌ **MISSING** |
| `reserveFunds()` | `POST /wallets/:id/reserve` | ✅ Works |
| `releaseFunds()` | `POST /wallets/:id/release` | ✅ Works |

---

## Integration Priority Matrix

| Integration | Blocker For | Priority | Effort |
|-------------|-------------|----------|--------|
| Wallet credit/debit endpoints | Money Matrix deposits/withdrawals | **P0** | Low |
| Kafka event publishing | All async workflows | **P1** | Medium |
| Player limits endpoints | Compliance, RG | **P1** | Low |
| KYC status endpoint | Casino launch, Compliance | **P2** | Low |
| AML endpoints | Compliance | **P2** | Medium |
| Idempotency support | Transaction safety | **P1** | Medium |

---

## Security Issues to Fix

| Issue | Location | Fix |
|-------|----------|-----|
| JWT timestamp validation disabled | `casino-engine/.../callback-auth.guard.ts:35` | Re-enable after debugging |
| Weak session password (MD5) | `casino-engine/.../game-launch.service.ts:294` | Use HMAC-SHA256 |
| No idempotency keys | Wallet operations | Add `X-Idempotency-Key` header |
| JWT secrets in deployment yaml | `gammatrix-deployment.yaml:74-80` | Move to secrets |

---

## Contacts

- **Team**: Platform Engineering
- **Repository**: `agents/gammatrix-core`
- **Documentation**: `doc/GAMMATRIX_CORE_GAP_ANALYSIS.md`

---

## Changelog

| Date | Version | Changes |
|------|---------|---------|
| 2025-11-27 | 1.0.0 | Initial gap analysis |
| 2025-11-27 | 1.1.0 | Added cross-service integration analysis (casino-engine, compliance-engine, money-matrix) |
| 2025-11-27 | 1.2.0 | Implemented Phase 1 (Wallet), Phase 2 (Player), Phase 3 (Transaction), Phase 5 (Infrastructure) |
| 2025-11-27 | 1.3.0 | Implemented Phase 4 (Kafka Integration) - Event publishing for wallet/transaction operations |
| 2025-11-27 | 2.0.0 | Implemented Phase 6 (Admin & Reporting) - All phases complete, ready for testing |
