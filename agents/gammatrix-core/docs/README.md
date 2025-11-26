# Gammatrix Core Documentation

## Overview

**Gammatrix Core** is the central player and wallet management microservice for the Nexus Games platform. It serves as the source of truth for:

- Player accounts and profiles
- Wallet balances and transactions
- Session management
- Responsible gaming controls
- Admin operations and reporting

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              External Services                               │
│  ┌─────────────┐  ┌───────────────┐  ┌───────────────┐  ┌────────────────┐  │
│  │ Player      │  │ Money-Matrix  │  │ Casino-Engine │  │ Bonus-Engine   │  │
│  │ Portal      │  │ (Payments)    │  │ (Games)       │  │ (Promotions)   │  │
│  └──────┬──────┘  └───────┬───────┘  └───────┬───────┘  └───────┬────────┘  │
│         │                 │                  │                  │           │
└─────────┼─────────────────┼──────────────────┼──────────────────┼───────────┘
          │                 │                  │                  │
          │   REST API      │   REST API       │   REST API       │ Kafka
          │                 │                  │                  │
          ▼                 ▼                  ▼                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                            GAMMATRIX CORE                                    │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                         REST API Layer                                │   │
│  │  /auth  │  /players  │  /wallets  │  /transactions  │  /admin        │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                    │                                         │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                         Service Layer                                 │   │
│  │  AuthService │ PlayerService │ WalletService │ TransactionService    │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                    │                                         │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                         Data Layer                                    │   │
│  │  PostgreSQL (TypeORM)                          Redis (Sessions)       │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                    │                                         │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                         Event Layer                                   │   │
│  │  KafkaService (Producer/Consumer)                                     │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Documentation Index

| Document | Description |
|----------|-------------|
| [API Reference](./API-REFERENCE.md) | Complete REST API endpoint documentation |
| [Authentication](./AUTHENTICATION.md) | Auth flows, guards, JWT handling |
| [Kafka Events](./KAFKA-EVENTS.md) | Event publishing and consumption |
| [Data Models](./DATA-MODELS.md) | Entity schemas and DTOs |
| [Integration Guide](./INTEGRATION-GUIDE.md) | How to integrate from other services |

## Quick Reference

### Base URLs

| Environment | URL |
|-------------|-----|
| Kubernetes (internal) | `http://gammatrix-core.applications.svc.cluster.local:3000` |
| Staging (external) | `https://staging-api.nexusgames.xyz/gammatrix` |

### Key Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/auth/register` | POST | Player registration |
| `/auth/login` | POST | Player login |
| `/wallets/:id/credit` | POST | Credit wallet |
| `/wallets/:id/debit` | POST | Debit wallet |
| `/players/:id/wallets` | GET | Get player wallets |
| `/admin/dashboard` | GET | Dashboard stats |

### Authentication Headers

**Player requests:**
```http
Authorization: Bearer <jwt-token>
```

**Service-to-service:**
```http
X-Internal-Api-Key: <api-key>
X-Service-Name: <service-name>
```

## Key Features

### Wallet Management
- Multi-currency support (USD, EUR, GBP, etc.)
- Multiple wallet types (REAL_MONEY, BONUS, TOURNAMENT)
- Balance reservation for pending operations
- Idempotent credit/debit operations
- Wallet locking for fraud prevention

### Player Management
- Complete player lifecycle management
- VIP tier tracking (Bronze to VIP)
- KYC integration ready
- Session tracking and limits

### Responsible Gaming
- Daily/weekly/monthly deposit limits
- Session time limits
- Self-exclusion support
- Cooling-off periods

### Admin & Reporting
- Dashboard statistics
- Player search and filtering
- Manual wallet adjustments
- Daily settlement reports

### Event-Driven Architecture
- Kafka event publishing for wallet/transaction events
- Event consumption for bonus triggers
- Real-time event propagation

## Tech Stack

| Component | Technology |
|-----------|------------|
| Framework | NestJS 10.x |
| Language | TypeScript 5.x |
| Database | PostgreSQL 15 |
| ORM | TypeORM |
| Message Broker | Apache Kafka |
| Authentication | JWT (Passport) |
| Documentation | Swagger/OpenAPI |
| Container | Docker |
| Orchestration | Kubernetes |

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `JWT_SECRET` | JWT signing secret | Yes |
| `JWT_EXPIRES_IN` | Access token expiry | No (default: 15m) |
| `INTERNAL_API_KEY` | Service-to-service auth key | Yes |
| `KAFKA_ENABLED` | Enable Kafka events | No (default: false) |
| `KAFKA_BROKERS` | Kafka broker list | If KAFKA_ENABLED |
| `REDIS_URL` | Redis connection for sessions | No |

## Local Development

```bash
# Install dependencies
npm install

# Run database migrations
npm run migration:run

# Start in development mode
npm run start:dev

# Run tests
npm run test
npm run test:e2e
```

## Deployment

```bash
# Build Docker image
docker build -t gammatrix-core:latest .

# Push to registry
docker tag gammatrix-core:latest nexusgamesstaging.azurecr.io/gammatrix-core:staging-latest
docker push nexusgamesstaging.azurecr.io/gammatrix-core:staging-latest

# Deploy to Kubernetes
kubectl apply -f k8s/gammatrix-deployment.yaml
```

## Health Check

```bash
curl http://gammatrix-core:3000/health
```

**Response:**
```json
{
  "status": "ok",
  "info": {
    "database": { "status": "up" },
    "kafka": { "status": "up" }
  }
}
```

## Support

For issues or questions, contact the Platform team or create an issue in the repository.

---

**Last Updated:** November 2024
**Version:** 1.0.0
