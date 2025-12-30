# NexusGamesPlatform - Services Overview

Complete microservices architecture documentation for the NexusGames gaming platform.

## Services Summary

| Service | Port | Status | Tech Stack | Purpose |
|---------|------|--------|-----------|---------|
| Auth Service | 3000 | Production | NestJS, JWT, PostgreSQL, Redis | Centralized authentication & authorization |
| GamMatrix Core | 3000 | Production | NestJS, GraphQL, PostgreSQL, Kafka | Player account management & wallet |
| Money Matrix | 3005 | Production | NestJS, PostgreSQL, Redis, Stripe | PCI DSS payment processing |
| Partner Matrix | 3008 | Production | NestJS, Prisma, PostgreSQL, Redis | Affiliate & agent management |
| White Label Engine | 3000 | Production | NestJS, PostgreSQL, TypeORM | Multi-tenant platform provisioning |
| Casino Engine | 3001-3006 | Production | NestJS, PostgreSQL, Turbo | Game aggregation (30k+ games) |
| Bonus Engine | 8004 | Production | NestJS, GraphQL, PostgreSQL, Redis | Bonuses, gamification, loyalty |
| Data Hub | 3000 | Production | Node.js, Kafka, Parquet, gRPC | Real-time streaming (8B events/month) |
| Analytics Platform | 8009 | Production | NestJS, PostgreSQL, Decimal.js | Real-time analytics & reporting |
| Compliance Engine | 3007 | Production | Express, TypeScript | Regulatory compliance & audit |
| Notification Gateway | 3010 | Production | Node.js, Socket.io, Kafka | WebSocket notifications & persistence |
| Odds Matrix | 3009 | Production | Express, TypeScript | Odds calculation & management |

---

## Core Services

### 1. Auth Service
**Purpose:** Centralized authentication and authorization

**Tech Stack:** NestJS 10, JWT, PostgreSQL 15, Redis 7, Passport
- Multi-factor authentication (TOTP, recovery codes)
- OAuth/SSO (Google, Facebook, SAML)
- Session management with Redis backend
- Provider authentication (GSC, Stripe, custom)
- RBAC with tenant isolation
- Audit logging for security events

**Key Modules:**
- `identity` - User registration & login
- `token` - JWT token operations
- `session` - Redis-backed sessions
- `rbac` - Permission engine
- `oauth` - Social & enterprise SSO
- `mfa` - Multi-factor authentication
- `audit` - Security event logging

**API Documentation:** Swagger at `/api/docs`

---

### 2. GamMatrix Core
**Purpose:** Enterprise-grade player account management

**Tech Stack:** NestJS 10, GraphQL, PostgreSQL, Redis, Kafka
- Multi-tenancy with player isolation
- KYC/AML verification workflows
- Multi-currency wallet system
- Real-money & bonus wallet tracking
- Transaction history & balance management
- Complete audit trail for compliance
- GDPR-compliant data handling

**Key Modules:**
- `player` - Player management & segmentation
- `wallet` - Multi-currency wallet operations
- `transaction` - Transaction processing
- `session` - JWT authentication & tracking
- `kyc` - KYC verification workflow
- `audit` - Audit logging

**APIs:** REST, GraphQL, gRPC for inter-service communication

---

### 3. Money Matrix
**Purpose:** PCI DSS compliant payment processing

**Tech Stack:** NestJS 10, PostgreSQL, Redis, Bull, Stripe, Helmet
- PCI DSS Level 1 compliance
- Multiple payment method support
- Fraud detection & rate limiting
- Event-driven architecture with Bull queues
- Real-time settlement tracking
- Webhook verification for security
- Decimal.js for financial precision

**Key Features:**
- Payment gateway integration
- Webhook verification (HMAC signatures)
- Rate limiting & IP restrictions
- Audit trail for transactions
- Cryptographic data encryption

**Key Modules:**
- Payment processing
- Settlement & reconciliation
- Risk management
- Compliance reporting

---

### 4. Partner Matrix
**Purpose:** Affiliate and agent management system

**Tech Stack:** NestJS 10, Prisma ORM, PostgreSQL, Redis, Bull
- Self-service affiliate registration
- Multi-tier hierarchy support
- Commission engine (Revenue Share, CPA, Hybrid, Turnover)
- Tracking system (clicks, impressions, attributions)
- Marketing material library with generation
- Real-time dashboards & reporting
- Fraud detection algorithms

**Commission Models:**
- Revenue Share with tiered rates
- CPA (Cost Per Acquisition)
- Hybrid models (CPA + RevShare)
- Turnover-based commissions

**Key Modules:**
- Affiliate management
- Agent credit management
- Commission calculation
- Marketing tools
- Fraud prevention
- Payment processing

---

### 5. White Label Engine
**Purpose:** Multi-tenant platform provisioning and customization

**Tech Stack:** NestJS 10, PostgreSQL, Sharp, TypeORM
- Tenant provisioning with subdomains
- Custom domain management with SSL automation
- Brand customization (logos, colors, typography)
- Theme builder with Tailwind integration
- Feature flags & jurisdiction settings
- API key management with rate limiting
- Resource quotas by subscription tier

**Tier System:**
- FREE: 100 players, 1K API calls/day
- STARTER: 1K players, 10K API calls/day
- PROFESSIONAL: 10K players, 100K API calls/day
- ENTERPRISE: Unlimited

**Key Endpoints:**
- Tenant provisioning & management
- API key generation & revocation
- Theme customization
- Usage analytics

---

## Gaming Services

### 6. Casino Engine (SlotMatrix)
**Purpose:** Game aggregation platform with 30,000+ games

**Tech Stack:** NestJS, Turbo Monorepo, PostgreSQL, Redis, MinIO
- Game catalog (30,000+ titles)
- Multi-provider integration (6+ providers)
- Dynamic lobby personalization
- Game session management
- Free rounds engine
- Content delivery & asset management
- A/B testing framework

**Microservices:**
- **game-catalog** (3001) - Game database & search
- **provider-integration** (3002) - Seamless/transfer wallets
- **lobby-service** (3003) - Dynamic lobbies
- **session-service** (3004) - Game launching
- **free-rounds** (3005) - Free spins allocation
- **content-service** (3006) - Asset management

**Supported Providers:** Evolution Gaming, Pragmatic Play, NetEnt, Play'n GO, Push Gaming, Hacksaw Gaming

---

### 7. Bonus Engine
**Purpose:** Comprehensive bonus, gamification, and loyalty system

**Tech Stack:** NestJS 10, GraphQL, PostgreSQL, Redis, Bull, EventEmitter2
- Multiple bonus types (welcome, deposit, free spins, etc.)
- Wagering tracking with abuse detection
- Gamification (achievements, levels, leaderboards)
- Loyalty program with tier system
- Campaign management & A/B testing
- Multi-channel notifications
- ROI calculation & optimization

**Performance:** 10,000+ bonus operations/sec

**Key Modules:**
- Bonus management & allocation
- Campaign & A/B testing
- Wagering engine
- Gamification system
- Loyalty program
- Notification engine

**GraphQL Playground:** `/graphql`

---

## Data & Analytics Services

### 8. Data Hub
**Purpose:** Real-time data streaming platform (8B events/month)

**Tech Stack:** Node.js, Kafka 3-node cluster, Schema Registry, Parquet, MinIO, gRPC
- Multi-broker Kafka infrastructure
- Schema Registry with Avro
- CQRS architecture
- Stream processing with exactly-once semantics
- Real-time analytics with Redis
- Data lake in MinIO/S3 (Parquet format)
- WebSocket & GraphQL subscriptions

**Performance:**
- Throughput: 10K+ events/sec per broker
- Latency: <10ms p99
- Retention: 7 days in Kafka, indefinite in data lake

**APIs:** REST, WebSocket, GraphQL subscriptions

**Data Lake Structure:**
```
datahub-lake/
├── game-events/year=2024/month=01/day=15/
└── transactions/year=2024/month=01/day=15/
```

---

### 9. Analytics Platform
**Purpose:** Real-time analytics and reporting

**Tech Stack:** NestJS 10, PostgreSQL, Decimal.js, Axios
- Player analytics & segmentation
- Revenue tracking & dashboards
- Game performance metrics
- Behavioral analysis
- Custom report generation
- Real-time metric aggregation

**Key Features:**
- Player segmentation
- Revenue reports
- Game performance tracking
- KPI dashboards

---

## Supporting Services

### 10. Compliance Engine
**Purpose:** Regulatory compliance and audit logging

**Tech Stack:** Express, TypeScript, CORS
- Compliance monitoring & reporting
- Audit trail management
- Regulatory requirement tracking
- Report generation

---

### 11. Notification Gateway
**Purpose:** Real-time WebSocket notifications with persistence

**Tech Stack:** Node.js, Socket.io, Kafka, PostgreSQL
- WebSocket connections for real-time updates
- Kafka-based event streaming
- Message persistence
- Multi-channel delivery (email, SMS, push)
- Connection management

**Key Features:**
- Real-time notifications
- Event-driven architecture
- Database persistence
- Scalable WebSocket handling

---

### 12. Odds Matrix
**Purpose:** Odds calculation and management

**Tech Stack:** Express, TypeScript, CORS
- Odds calculation engine
- Dynamic odds updates
- Market management
- Historical tracking

---

## Shared Libraries

### auth-common
**Description:** Shared authentication utilities for microservices

**Purpose:**
- JWT validation helpers
- Auth middleware
- Type definitions for auth tokens
- Common authentication patterns

**Usage:** Imported by all services requiring JWT validation

---

### security-audit
**Description:** Shared security audit service

**Purpose:**
- Security event logging
- Audit trail management
- Compliance helpers
- Security middleware

**Dependencies:** NestJS 10+

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────┐
│         Kong API Gateway (Port 8000)                │
├─────────────────────────────────────────────────────┤
│  Auth  │ GamMatrix │ Casino │ Data Hub │ Analytics  │
├─────────────────────────────────────────────────────┤
│ Money  │  Bonus   │ Partner│Compliance│Notification│
├─────────────────────────────────────────────────────┤
│  White Label │ Odds Matrix │ Compliance Engine      │
└─────────────────────────────────────────────────────┘
         │           │           │           │
         ▼           ▼           ▼           ▼
    PostgreSQL    Redis       Kafka      MinIO
    (Primary DB) (Cache)     (Streaming) (Storage)
```

## Integration Points

- **Auth Service:** Central token validation for all services
- **Data Hub:** Event streaming from all user-facing services
- **Kafka:** Inter-service messaging and event sourcing
- **PostgreSQL:** Shared data persistence
- **Redis:** Caching and session management

## Deployment

All services deployed on Kubernetes with:
- Resource limits and requests
- Health checks and readiness probes
- Rolling updates with zero downtime
- Auto-scaling policies
- Multi-environment overlays (staging/production)

See `infrastructure/k8s/` for deployment configurations.
