# Money Matrix Service - Deployment Documentation

**Date**: November 26, 2025
**Version**: 1.0.0
**Status**: Deployed to Staging

---

## Overview

Money Matrix is the payment processing microservice for NexusGamesPlatform, handling deposits, withdrawals, payment provider integrations, and transaction management.

## Deployment Summary

| Environment | Status | Endpoint |
|-------------|--------|----------|
| Staging | **Deployed** | `https://api.staging.nexusgames.xyz/money/*` |
| Production | Pending | TBD |

---

## Architecture

### Service Details

| Property | Value |
|----------|-------|
| Port | 3005 |
| Kong Route | `/money/*` |
| Namespace | applications |
| Replicas | 2 (HPA: 2-10) |
| Image | `nexusgamesstaging.azurecr.io/money-matrix:staging-latest` |

### Dependencies

| Service | Endpoint | Status |
|---------|----------|--------|
| Gammatrix Core | `http://gammatrix-core.applications:8001` | Connected |
| PostgreSQL | `nexusgames-staging-db.postgres.database.azure.com` | Connected |
| Redis | `redis.gateway:6379` | Connected |
| Kafka | `kafka.messaging:9092` | Connected |

---

## Kubernetes Resources

### Location
All manifests are in `infrastructure/k8s/base/agents/`:

| File | Purpose |
|------|---------|
| `money-deployment.yaml` | Deployment + Service |
| `money-service.yaml` | ClusterIP Service |
| `money-matrix-configmap.yaml` | Non-sensitive configuration |
| `money-matrix-serviceaccount.yaml` | Service account |
| `money-matrix-hpa.yaml` | Horizontal Pod Autoscaler |
| `money-matrix-networkpolicy.yaml` | Network isolation |
| `money-matrix-pdb.yaml` | Pod Disruption Budget |
| `money-matrix-migration-job.yaml` | Database migrations |

### Staging Overlay
`infrastructure/k8s/overlays/staging/money-matrix-secrets.yaml`

---

## Configuration

### ConfigMap (`money-matrix-config`)

```yaml
redis-host: "redis.gateway.svc.cluster.local"
kafka-broker: "kafka.messaging.svc.cluster.local:9092"
gammatrix-core-url: "http://gammatrix-core.applications.svc.cluster.local:8001"
log-level: "info"
```

### Secrets (`money-matrix-secrets`)

| Key | Description |
|-----|-------------|
| `db-host` | PostgreSQL host |
| `db-username` | Database user |
| `db-password` | Database password |
| `jwt-secret` | JWT signing secret (matches Gammatrix Core) |
| `stripe-webhook-secret` | Stripe webhook verification |
| `paypal-webhook-id` | PayPal webhook ID |
| `crypto-webhook-secret` | Crypto provider webhook secret |

---

## Health Endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/health` | Basic liveness |
| `GET /api/v1/health/live` | Kubernetes liveness probe |
| `GET /api/v1/health/ready` | Kubernetes readiness probe |
| `GET /api/v1/health/detailed` | All dependency checks |
| `GET /api/v1/health/circuits` | Circuit breaker status |

### Health Check Response

```json
{
  "status": "healthy",
  "service": "money-matrix",
  "version": "1.0.0",
  "uptime": 45.884,
  "checks": {
    "database": { "status": "up", "responseTime": 3 },
    "gammatrixCore": { "status": "up", "responseTime": 6 },
    "redis": { "status": "up" },
    "kafka": { "status": "up" }
  }
}
```

---

## API Endpoints

### Payments

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/payments/deposit` | Initiate deposit |
| POST | `/api/v1/payments/withdrawal` | Request withdrawal |
| GET | `/api/v1/payments/deposit/preview` | Preview deposit fees |
| GET | `/api/v1/payments/withdrawal/preview` | Preview withdrawal |
| GET | `/api/v1/payments/:id/status` | Get payment status |

### Wallets

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/wallets/player/:playerId` | Get player wallets |
| GET | `/api/v1/wallets/:walletId/balance` | Get wallet balance |
| GET | `/api/v1/wallets/me` | Current user wallets |

### Transactions

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/transactions` | Create transaction |
| GET | `/api/v1/transactions/:id` | Get transaction |
| POST | `/api/v1/transactions/:id/refund` | Refund transaction |
| GET | `/api/v1/transactions/me` | User's transactions |

### Webhooks

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/webhooks/stripe` | Stripe webhook |
| POST | `/api/v1/webhooks/paypal` | PayPal webhook |
| POST | `/api/v1/webhooks/crypto` | Crypto webhook |

---

## Production-Ready Features

### Resilience

- **Circuit Breaker**: Protects external calls (Gammatrix Core, payment providers)
  - Failure threshold: 5
  - Timeout: 30s
  - States: CLOSED → OPEN → HALF_OPEN

- **Idempotency**: Prevents duplicate transactions
  - SHA256 hash of (userId, amount, currency, method, type, timestamp)
  - 5-minute time window check

- **Retry Logic**: Exponential backoff for transient failures

### Security

- **JWT Authentication**: All endpoints except health/webhooks
- **Webhook Signature Verification**: HMAC validation for provider callbacks
- **Network Policy**: Restricts ingress/egress traffic
- **Non-root Container**: Runs as user 1000
- **Read-only Filesystem**: Enhanced security posture

### Observability

- **Prometheus Metrics**: `/metrics` endpoint
- **Health Probes**: Liveness and readiness
- **Structured Logging**: JSON format with correlation IDs

### Scaling

- **HPA**: 2-10 replicas based on CPU (70%) and memory (80%)
- **PDB**: Minimum 1 available during disruptions
- **Anti-affinity**: Spreads pods across nodes/zones

---

## Deployment Commands

### Build and Push Image

```bash
az acr build --registry nexusgamesstaging \
  --image money-matrix:staging-latest \
  --file agents/money-matrix/Dockerfile .
```

### Apply Manifests

```bash
# Apply all resources
kubectl apply -f infrastructure/k8s/base/agents/money-deployment.yaml
kubectl apply -f infrastructure/k8s/base/agents/money-matrix-configmap.yaml
kubectl apply -f infrastructure/k8s/base/agents/money-matrix-serviceaccount.yaml
kubectl apply -f infrastructure/k8s/base/agents/money-matrix-hpa.yaml
kubectl apply -f infrastructure/k8s/base/agents/money-matrix-pdb.yaml

# Restart deployment
kubectl rollout restart deployment/money-matrix -n applications

# Check status
kubectl rollout status deployment/money-matrix -n applications
```

### Create Secrets

```bash
kubectl create secret generic money-matrix-secrets -n applications \
  --from-literal=db-host=<DB_HOST> \
  --from-literal=db-username=<DB_USER> \
  --from-literal=db-password=<DB_PASSWORD> \
  --from-literal=jwt-secret=<JWT_SECRET> \
  --from-literal=stripe-webhook-secret=<STRIPE_SECRET> \
  --from-literal=paypal-webhook-id=<PAYPAL_ID> \
  --from-literal=crypto-webhook-secret=<CRYPTO_SECRET>
```

### Run Migrations

```bash
kubectl apply -f infrastructure/k8s/base/agents/money-matrix-migration-job.yaml
kubectl wait --for=condition=complete job/money-matrix-migration -n applications
```

---

## Troubleshooting

### Check Pod Status

```bash
kubectl get pods -n applications -l app=money-matrix
kubectl describe pod -n applications -l app=money-matrix
```

### View Logs

```bash
kubectl logs -n applications -l app=money-matrix --tail=100 -f
```

### Test Health

```bash
curl https://api.staging.nexusgames.xyz/money/api/v1/health/detailed
```

### Common Issues

| Issue | Solution |
|-------|----------|
| Database connection failed | Verify `money-matrix-secrets` has correct credentials |
| Kafka not connected | Check `kafka.messaging:9092` is accessible |
| Health probe failing | Check `/api/v1/health/ready` endpoint response |
| Circuit breaker OPEN | Gammatrix Core may be down, wait for recovery |

---

## Rollback

```bash
# Rollback to previous version
kubectl rollout undo deployment/money-matrix -n applications

# Check rollout history
kubectl rollout history deployment/money-matrix -n applications
```

---

## Integration Points

### Kafka Topics

| Topic | Direction | Purpose |
|-------|-----------|---------|
| `wallet.transactions.deposit` | Producer | Deposit completed |
| `wallet.transactions.withdrawal` | Producer | Withdrawal initiated |
| `player.events` | Consumer | Player updates |

### Gammatrix Core API Calls

| Endpoint | Purpose |
|----------|---------|
| `POST /wallets/credit` | Credit wallet after deposit |
| `POST /wallets/debit` | Debit wallet for withdrawal |
| `GET /players/:id/wallets` | Get player wallets |

---

## TODO: Gammatrix Core API Endpoints Required

The following endpoints need to be implemented in **Gammatrix Core** for full Money Matrix integration:

### Wallet Management (Priority: HIGH)

- [ ] `POST /api/v1/wallets` - **Create Wallet**
  - Create a new wallet for a player
  - Request body: `{ playerId, currency, walletType }`
  - Required for: Player onboarding, first deposit flow

- [ ] `POST /api/v1/wallets/:id/credit` - **Credit Wallet**
  - Add funds to a wallet (deposits)
  - Request body: `{ amount, transactionId, metadata }`
  - Required for: Deposit completion

- [ ] `POST /api/v1/wallets/:id/debit` - **Debit Wallet**
  - Remove funds from a wallet (withdrawals)
  - Request body: `{ amount, transactionId, metadata }`
  - Required for: Withdrawal processing

- [ ] `GET /api/v1/wallets/player/:playerId/currency/:currency` - **Get Wallet by Currency**
  - Find player's wallet for specific currency
  - Query params: `walletType` (optional)
  - Required for: Balance checks before transactions

### Player Management (Priority: MEDIUM)

- [ ] `GET /api/v1/players/:id` - **Get Player Details**
  - Retrieve player info including KYC status
  - Required for: Withdrawal eligibility checks

- [ ] `GET /api/v1/players/:id/limits` - **Get Player Limits**
  - Daily/weekly/monthly deposit/withdrawal limits
  - Required for: Responsible gambling compliance

- [ ] `PUT /api/v1/players/:id/limits` - **Update Player Limits**
  - Set custom limits for a player
  - Required for: Self-exclusion, limit management

### Transaction History (Priority: MEDIUM)

- [ ] `GET /api/v1/transactions/player/:playerId` - **Get Player Transactions**
  - Full transaction history with filters
  - Query params: `type`, `status`, `from`, `to`, `limit`, `offset`
  - Required for: Transaction history display

### Admin Endpoints (Priority: LOW)

- [ ] `GET /api/v1/admin/wallets` - **List All Wallets**
  - Admin view of all wallets with filters
  - Required for: Back-office operations

- [ ] `POST /api/v1/admin/wallets/:id/adjust` - **Manual Adjustment**
  - Manual wallet balance adjustment with audit trail
  - Required for: Customer support corrections

### Service-to-Service Auth (COMPLETED)

- [x] `ServiceAuthGuard` - Internal API key authentication
  - Accepts `X-Internal-Api-Key` header
  - Falls back to JWT for user requests
  - Secret: `internal-service-secrets.internal-api-key`

### Implementation Notes

1. **Wallet Creation**: Currently `createWallet()` exists in `WalletService` but no HTTP endpoint
2. **Credit/Debit**: `credit()` and `debit()` methods exist but not exposed via API
3. **Authentication**: All endpoints should use `ServiceAuthGuard` for service-to-service calls
4. **Transactions**: Each wallet operation should create a transaction record

### Testing with Player10

Once wallet creation endpoint is available:
```bash
# Create USD wallet for player10
curl -X POST https://api.staging.nexusgames.xyz/api/v1/wallets \
  -H "Authorization: Bearer <JWT>" \
  -H "Content-Type: application/json" \
  -d '{
    "playerId": "f5492566-952a-4118-80fc-a15fbe15fdbf",
    "currency": "USD",
    "walletType": "REAL_MONEY"
  }'

# Credit wallet (simulate deposit)
curl -X POST https://api.staging.nexusgames.xyz/api/v1/wallets/<walletId>/credit \
  -H "X-Internal-Api-Key: nexusgames-internal-service-key-2024-secure" \
  -H "Content-Type: application/json" \
  -d '{ "amount": 100.00, "transactionId": "test-deposit-001" }'

# Test Money Matrix endpoint
curl https://api.staging.nexusgames.xyz/money/api/v1/wallets/me \
  -H "Authorization: Bearer <JWT>"
```

---

## Changelog

| Date | Version | Changes |
|------|---------|---------|
| 2025-11-26 | 1.0.0 | Initial staging deployment |

---

## Contacts

- **Team**: Platform Engineering
- **Repository**: `agents/money-matrix`
- **Documentation**: `doc/MONEY_MATRIX_DEPLOYMENT.md`
