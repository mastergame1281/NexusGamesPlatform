# NexusGamesPlatform Technical Documentation

**Version**: 1.0.0
**Last Updated**: 2025-11-25
**Target Audience**: Experienced Engineers
**Status**: Production

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [System Architecture](#2-system-architecture)
3. [Microservices Documentation](#3-microservices-documentation)
4. [API Reference](#4-api-reference)
5. [Data Architecture](#5-data-architecture)
6. [Security & Compliance](#6-security--compliance)
7. [Deployment & Operations](#7-deployment--operations)
8. [Development Guide](#8-development-guide)
9. [Troubleshooting & Operations](#9-troubleshooting--operations)
10. [Appendices](#10-appendices)

---

## 1. Executive Summary

### 1.1 Project Purpose

NexusGamesPlatform is an enterprise-grade, cloud-native online gaming platform built on microservices architecture. It provides a comprehensive gaming ecosystem supporting:

- **30,000+ casino games** from 100+ providers via GSC aggregation
- **Sports betting** and odds management
- **Player account management** with multi-currency wallets
- **Bonus and gamification** engines
- **White-label capabilities** for multi-tenant operations
- **Real-time analytics** and business intelligence
- **Regulatory compliance** and responsible gaming features

### 1.2 Business Context

The platform serves as a B2B gaming infrastructure solution targeting:
- Online casino operators
- Sports betting platforms
- White-label gaming providers
- Multi-jurisdiction operators requiring compliance frameworks

### 1.3 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      Client Applications                          │
│          (Admin Portal, Player Portal, Mobile Apps)               │
└───────────────────────────┬─────────────────────────────────────┘
                            │
┌───────────────────────────┴─────────────────────────────────────┐
│                    Kong API Gateway (8000)                        │
│          + GraphQL Federation (4000) + JWT Auth                   │
└───────────────────────────┬─────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        │                   │                   │
┌───────▼────────┐  ┌──────▼──────┐  ┌────────▼────────┐
│  Gammatrix-Core│  │Casino-Engine│  │  Money-Matrix   │
│  Player/Wallet │  │  30k+ Games │  │   Payments      │
└────────────────┘  └─────────────┘  └─────────────────┘
        │                   │                   │
        └───────────────────┼───────────────────┘
                            │
                ┌───────────┴──────────┐
                │                      │
        ┌───────▼────────┐    ┌───────▼────────┐
        │  PostgreSQL     │    │   Redis Cache  │
        │  (Multi-DB)     │    │   + Kafka      │
        └─────────────────┘    └────────────────┘
```

### 1.4 Key Technologies

| Layer | Technologies |
|-------|-------------|
| **Backend** | Node.js 20, TypeScript 5.2, NestJS 10 |
| **Frontend** | React 19, Next.js (planned), Angular (casino-engine) |
| **API Gateway** | Kong 3.4, Apollo GraphQL Federation |
| **Databases** | PostgreSQL 14, TypeORM |
| **Caching/Messaging** | Redis 7, Kafka 3.x, Zookeeper |
| **Container Orchestration** | Kubernetes (AKS), Docker |
| **Cloud Provider** | Microsoft Azure (Staging/Production) |
| **CI/CD** | Azure DevOps Pipelines |
| **Service Mesh** | Istio (configured, not active) |
| **GitOps** | ArgoCD (configured) |
| **Monitoring** | Prometheus, Jaeger (distributed tracing) |
| **Secrets Management** | Vault (configured) |

### 1.5 Current Status

**Production Readiness**: Staging environment operational on Azure AKS

**Deployment Capabilities**:
- Automated CI/CD via Azure Pipelines
- Kubernetes-based orchestration
- Multi-namespace isolation (gateway, applications, messaging, data)
- LoadBalancer-based external access

**Recent Milestones**:
- GSC aggregator integration with seamless wallet callbacks (Nov 2024)
- GamMatrix service integration (Nov 2024)
- HTTPS ingress with cert-manager for callbacks (Nov 2024)
- Player portal API routes implementation (Nov 2024)

### 1.6 Roadmap Highlights

- Production deployment to Azure AKS
- Full ArgoCD GitOps workflow activation
- Istio service mesh enablement
- Enhanced monitoring and observability
- Performance optimization and load testing
- Multi-region deployment capability

---

## 2. System Architecture

### 2.1 Architecture Principles

**Microservices Architecture**: Each service owns its domain logic and data
**API Gateway Pattern**: Single entry point (Kong) for all external requests
**Event-Driven Communication**: Kafka for async inter-service communication
**Database Per Service**: Isolated PostgreSQL databases prevent coupling
**Multi-Tenancy**: Tenant isolation at application and data layers

### 2.2 Service Inventory

#### 2.2.1 Gateway Layer

**API Gateway** (`agents/api-gateway`)
- **Port**: 3000 (Node.js), 8000 (Kong proxy), 8001 (Kong admin)
- **Purpose**: Unified API entry point, routing, rate limiting, authentication
- **Tech Stack**: Node.js, Kong Gateway, Apollo GraphQL Federation
- **Key Features**:
  - Dynamic service routing
  - JWT-based authentication
  - Rate limiting (Redis-backed)
  - Request/response transformation
  - Distributed tracing (Jaeger)
  - Prometheus metrics
  - OpenAPI documentation

**Key Files**:
- `agents/api-gateway/README.md`: Comprehensive gateway documentation
- `agents/api-gateway/src/index.ts`: Main entry point
- `agents/api-gateway/scripts/configure-kong.ts`: Kong configuration automation

#### 2.2.2 Core Services

**Gammatrix Core** (`agents/gammatrix-core`)
- **Port**: 8001
- **Purpose**: Player management, wallet operations, authentication
- **Tech Stack**: NestJS, TypeORM, PostgreSQL
- **Modules**:
  - `auth`: Player/admin authentication (JWT)
  - `player`: Player account management
  - `wallet`: Multi-currency wallet system
  - `transaction`: Financial transaction processing
  - `session`: Player session management
  - `bonus`: Bonus campaigns and wagering
  - `kyc`: Know Your Customer verification
  - `audit`: Audit logging and compliance

**Database Schema**:
- Players table with multi-tenant support (tenant_id)
- Wallets (REAL_MONEY, BONUS, PENDING_WITHDRAWAL, TOURNAMENT)
- Transactions with double-entry bookkeeping
- Sessions with IP tracking
- KYC documents and verification status

**Key Entities**:
- `Player`: agents/gammatrix-core/src/modules/player/entities/player.entity.ts:23
- `Wallet`: agents/gammatrix-core/src/modules/wallet/entities/wallet.entity.ts:19
- `Transaction`: agents/gammatrix-core/src/modules/transaction/entities/transaction.entity.ts

**Casino Engine** (`agents/casino-engine`)
- **Port**: 3002 (aggregator), 3001 (catalog), 3003 (lobby), 3004 (sessions), 3005 (free-rounds), 3006 (content)
- **Purpose**: Casino game aggregation and content management (30,000+ games)
- **Tech Stack**: NestJS (services), Angular (future frontend), Turbo monorepo
- **Workspaces**:
  - `game-catalog`: Game metadata and search
  - `provider-integration`: Direct provider integrations
  - `lobby-service`: Game lobby and recommendations
  - `session-service`: Game session management
  - `free-rounds`: Free round campaign management
  - `content-service`: CMS for game content
  - `aggregator-integration`: GSC aggregator integration

**GSC Integration Details**:
- **Seamless Wallet**: Real-time balance callbacks
- **API Version**: GSC+ API v2.0.5
- **Endpoints**: agents/casino-engine/services/aggregator-integration/src/aggregator/gsc/gsc.config.ts:16
- **Callback URL**: `https://callback.staging.nexusgames.xyz/v1/api/seamless`
- **Signature Verification**: HMAC-SHA256
- **Currency Ratios**: 1:1000 for IDR2, VND2, KRW2, MMK2
- **Provider Count**: 100+ providers mapped (Evolution, Pragmatic, PG Soft, etc.)

**Bonus Engine** (`agents/bonus-engine`)
- **Port**: 8004
- **Purpose**: Bonus campaign management, wagering requirements, free spins
- **Tech Stack**: NestJS, TypeORM, PostgreSQL
- **Features**:
  - Campaign creation and scheduling
  - Wagering requirement tracking
  - Free spin allocation
  - Bonus wallet management
  - Game contribution rates

**Money Matrix** (`agents/money-matrix`)
- **Port**: 3005
- **Purpose**: Payment processing, deposit/withdrawal operations
- **Tech Stack**: NestJS, TypeORM, PostgreSQL
- **Features**:
  - Multi-payment provider integration
  - Transaction reconciliation
  - Withdrawal approval workflows
  - Payment method management
  - Fraud detection hooks

**Odds Matrix** (`agents/odds-matrix`)
- **Port**: 8003
- **Purpose**: Sports betting odds management
- **Tech Stack**: NestJS, TypeORM, PostgreSQL
- **Features**:
  - Real-time odds updates
  - Bet placement and settlement
  - Risk management
  - Multi-market support

**Partner Matrix** (`agents/partner-matrix`)
- **Port**: 8006
- **Purpose**: Affiliate and partner management
- **Tech Stack**: NestJS, TypeORM, PostgreSQL
- **Features**:
  - Partner registration and KYC
  - Commission tracking
  - Referral link management
  - Reporting and analytics

**Data Hub** (`agents/data-hub`)
- **Port**: 8007
- **Purpose**: Data aggregation and ETL pipelines
- **Tech Stack**: NestJS, TypeORM, PostgreSQL
- **Features**:
  - Data ingestion from all services
  - ETL job scheduling
  - Data warehouse integration
  - Real-time data streaming

**Compliance Engine** (`agents/compliance-engine`)
- **Port**: 8008
- **Purpose**: Regulatory compliance, responsible gaming, AML
- **Tech Stack**: NestJS, TypeORM, PostgreSQL
- **Features**:
  - Responsible gaming limits
  - Self-exclusion management
  - AML transaction monitoring
  - Regulatory reporting
  - Geo-blocking

**Analytics Platform** (`agents/analytics-platform`)
- **Port**: 8009
- **Purpose**: Real-time analytics and business intelligence
- **Tech Stack**: Node.js, TypeScript
- **Features**:
  - Real-time dashboards
  - Player behavior analytics
  - Revenue reporting
  - Game performance metrics

**White Label Engine** (`agents/white-label-engine`)
- **Port**: 3000
- **Purpose**: Multi-tenant white-label management
- **Tech Stack**: NestJS, TypeORM, PostgreSQL
- **Features**:
  - Tenant provisioning
  - Brand customization
  - Domain management
  - Tenant-specific configurations

#### 2.2.3 Frontend Applications

**Admin Portal** (`agents/admin-portal`)
- **Purpose**: Administrative interface for operators
- **Tech Stack**: React (planned), TypeScript
- **Features** (planned):
  - Player management
  - Bonus campaign creation
  - Financial reporting
  - System monitoring
  - Configuration management

**Player Portal** (`agents/player-portal`)
- **Purpose**: Player-facing gaming interface
- **Tech Stack**: React/Next.js (planned)
- **Features** (planned):
  - Game lobby
  - Account management
  - Wallet operations
  - Bonus tracking
  - Responsible gaming controls

### 2.3 Service Communication Patterns

#### 2.3.1 Synchronous Communication (REST/GraphQL)

**Kong Gateway Routing**: agents/api-gateway/README.md:140

```
/casino/*       → casino-engine:3002
/gammatrix/*    → gammatrix-core:8001
/bonus/*        → bonus-engine:8004
/money/*        → money-matrix:3005
/odds/*         → odds-matrix:8003
/partner/*      → partner-matrix:8006
/datahub/*      → data-hub:8007
/compliance/*   → compliance-engine:8008
/analytics/*    → analytics-platform:8009
/whitelabel/*   → white-label-engine:3000
```

**Internal Service Communication**:
- Casino Engine → Gammatrix Core: Player validation, wallet operations
- Casino Engine → Money Matrix: Balance checks, transaction processing
- Bonus Engine → Gammatrix Core: Wallet crediting, player queries
- All Services → Data Hub: Event publishing for analytics

#### 2.3.2 Asynchronous Communication (Kafka)

**Kafka Topics** (inferred):
- `player.events`: Player registration, profile updates
- `wallet.transactions`: Deposit, withdrawal, bet, win events
- `game.sessions`: Game launch, gameplay, session end
- `bonus.awards`: Bonus grants, wagering updates, completions
- `compliance.alerts`: Risk events, limit breaches

**Message Flow Example** (Game Round):
1. Player launches game via Casino Engine
2. Casino Engine publishes `game.sessions.started` to Kafka
3. Session Service receives event, creates session record
4. Player places bet via GSC callback
5. Casino Engine validates with Gammatrix Core (sync)
6. Gammatrix Core publishes `wallet.transactions.bet` to Kafka
7. Bonus Engine consumes event, updates wagering progress
8. Analytics Platform consumes event, updates real-time metrics

### 2.4 Data Flow Diagrams

#### 2.4.1 Player Registration Flow

```
Player Portal → Kong Gateway → Gammatrix Core
                                     │
                                     ├─> Insert Player (PostgreSQL)
                                     ├─> Create Wallets (Real Money + Bonus)
                                     ├─> Publish player.registered (Kafka)
                                     │
                  ┌──────────────────┴────────────────┐
                  │                                   │
           Bonus Engine                      Analytics Platform
           (Welcome Bonus)                   (Track Registration)
```

#### 2.4.2 Game Launch Flow (GSC Integration)

```
Player Portal → Kong Gateway → Casino Engine (aggregator-integration)
                                     │
                                     ├─> Get Player from Gammatrix Core
                                     ├─> Create session token
                                     ├─> Call GSC API /launch-game
                                     │   (with signature)
                                     ├─> Return game URL to player
                                     │
              [Player plays in iframe]
                                     │
              GSC Callback → HTTPS Ingress → Kong Gateway → Casino Engine
                    (Balance/Bet/Win)              │
                                                   ├─> Verify signature
                                                   ├─> Map GSC player → internal player
                                                   ├─> Call Money Matrix (balance/transact)
                                                   ├─> Return response to GSC
                                                   ├─> Publish events to Kafka
```

#### 2.4.3 Deposit Flow

```
Player Portal → Kong Gateway → Money Matrix
                                     │
                                     ├─> Create payment transaction
                                     ├─> Call payment provider API
                                     ├─> Await webhook callback
                                     │
          Payment Provider Webhook → Kong → Money Matrix
                                                │
                                                ├─> Verify signature
                                                ├─> Update transaction status
                                                ├─> Call Gammatrix Core (credit wallet)
                                                ├─> Publish wallet.deposit (Kafka)
                                                │
                                    ┌───────────┴────────────┐
                                    │                        │
                              Bonus Engine            Analytics Platform
                              (Deposit Match)         (Track Revenue)
```

### 2.5 Infrastructure Architecture

#### 2.5.1 Kubernetes Namespaces

- **gateway**: Kong Gateway, Redis, Kong PostgreSQL
- **applications**: All microservices (gammatrix-core, casino-engine, etc.)
- **messaging**: Kafka, Zookeeper
- **data**: PostgreSQL instances, backup services
- **monitoring**: Prometheus, Grafana, Jaeger (planned)

#### 2.5.2 Azure Resources (Staging)

**Resource Group**: `nexusgames-staging-rg`
**AKS Cluster**: `nexusgames-staging-aks`
**Container Registry**: `nexusgamesstaging.azurecr.io`

**CI/CD Pipeline**: azure-pipelines.yml:1
- Triggers on `staging` branch
- Stages: Build & Test → Build Images → Deploy to AKS → Smoke Tests
- Sequential image builds to prevent Azure corruption
- Automatic Kong configuration and health checks

#### 2.5.3 Ingress Configuration

**Kong Ingress Controller**: Production traffic routing
**HTTPS Ingress**: infrastructure/k8s/base/gateway/callback-ingress.yaml:1
- Domain: `callback.staging.nexusgames.xyz`
- Path: `/v1/api/seamless` (GSC callbacks)
- TLS: Let's Encrypt via cert-manager

### 2.6 Network Topology

```
Internet
   │
   ├─> Azure Load Balancer
   │      │
   │      ├─> Kong Proxy Service (LoadBalancer) :80, :443
   │      │      └─> Kong Pods (gateway namespace)
   │      │
   │      └─> Callback Ingress (HTTPS)
   │             └─> Kong Proxy (internal routing)
   │
   └─> Internal Cluster Network
          │
          ├─> Service Mesh (Istio - inactive)
          │
          ├─> Application Services (applications namespace)
          │   └─> ClusterIP services
          │
          ├─> Messaging (messaging namespace)
          │   └─> Kafka, Zookeeper (ClusterIP)
          │
          └─> Data Layer (data namespace)
              └─> PostgreSQL, Redis (ClusterIP)
```

### 2.7 Security Boundaries

**External → Gateway**: TLS termination, rate limiting, DDoS protection
**Gateway → Services**: JWT validation, service-to-service auth (planned)
**Services → Data**: Connection pooling, secret-based auth
**Egress**: Provider API calls (GSC, GamMatrix, payment gateways)

---

## 3. Microservices Documentation

### 3.1 API Gateway Service

**Location**: `agents/api-gateway`
**README**: agents/api-gateway/README.md:1

#### 3.1.1 Purpose
Unified API entry point providing routing, authentication, rate limiting, and observability for all downstream services.

#### 3.1.2 Technology Stack
- **Runtime**: Node.js 20
- **Framework**: Express.js
- **Gateway**: Kong 3.4
- **GraphQL**: Apollo Federation
- **Caching**: Redis (ioredis)
- **Tracing**: Jaeger (jaeger-client)
- **Metrics**: Prometheus (prom-client)

#### 3.1.3 Key Responsibilities
- Route incoming requests to appropriate microservices
- JWT token validation and authorization
- Rate limiting (global, per-client, per-endpoint)
- Request/response transformation
- API versioning and deprecation management
- Distributed tracing correlation
- Metrics collection and exposure

#### 3.1.4 Configuration

**Environment Variables**:
```bash
PORT=3000
KONG_ADMIN_URL=http://kong:8001
REDIS_HOST=redis
REDIS_PORT=6379
JWT_SECRET=<secret>
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
CORS_ALLOWED_ORIGINS=http://localhost:3000
```

#### 3.1.5 Kong Service Configuration

**Services Created**: azure-pipelines.yml:276
```javascript
const services = [
  {name: "casino-service", url: "http://casino-engine.applications:3002", route: "/casino"},
  {name: "gammatrix-service", url: "http://gammatrix-core.applications:8001", route: "/gammatrix"},
  {name: "bonus-service", url: "http://bonus-engine.applications:8004", route: "/bonus"},
  {name: "money-service", url: "http://money-matrix.applications:3005", route: "/money"},
  {name: "odds-service", url: "http://odds-matrix.applications:8003", route: "/odds"},
  {name: "partner-service", url: "http://partner-matrix.applications:8006", route: "/partner"},
  {name: "datahub-service", url: "http://data-hub.applications:8007", route: "/datahub"},
  {name: "compliance-service", url: "http://compliance-engine.applications:8008", route: "/compliance"},
  {name: "analytics-service", url: "http://analytics-platform.applications:8009", route: "/analytics"},
  {name: "whitelabel-service", url: "http://white-label-engine.applications:3000", route: "/whitelabel"}
]
```

**Plugins Enabled**: infrastructure/k8s/base/gateway/kong-deployment.yaml:81
- `rate-limiting`: Request throttling
- `jwt`: JWT validation
- `cors`: Cross-origin resource sharing
- `request-transformer`: Header/body transformation
- `response-transformer`: Response modification

#### 3.1.6 Health Endpoints

- `GET /health`: Liveness probe
- `GET /ready`: Readiness probe (checks downstream dependencies)
- `GET /metrics`: Prometheus metrics

#### 3.1.7 API Documentation

**Swagger UI**: `http://localhost:3000/api/docs`
**GraphQL Playground**: `http://localhost:4000/graphql`

---

### 3.2 Gammatrix Core Service

**Location**: `agents/gammatrix-core`
**Port**: 8001

#### 3.2.1 Purpose
Core player management service handling authentication, wallet operations, transactions, KYC, and compliance.

#### 3.2.2 Technology Stack
- **Framework**: NestJS 10
- **ORM**: TypeORM
- **Database**: PostgreSQL 14
- **Cache**: Redis
- **Messaging**: Kafka (kafka.service.ts)
- **Authentication**: Passport JWT

#### 3.2.3 Module Architecture

```
gammatrix-core/
├── auth/              # Authentication & authorization
├── player/            # Player account management
├── wallet/            # Multi-currency wallets
├── transaction/       # Financial transactions
├── session/           # Player sessions
├── bonus/             # Bonus campaigns & wagering
├── kyc/               # KYC verification
├── audit/             # Audit logging
└── admin/             # Admin operations
```

#### 3.2.4 Data Models

**Player Entity**: agents/gammatrix-core/src/modules/player/entities/player.entity.ts:23

```typescript
@Entity('players')
class Player {
  id: string (UUID)
  tenantId: string                   // Multi-tenant support
  email: string (unique)
  username: string (unique)
  password: string (hashed)
  firstName, lastName: string
  dateOfBirth: Date
  country, city, address: string
  phone: string
  phoneVerified, emailVerified: boolean
  status: PlayerStatus              // ACTIVE, SUSPENDED, SELF_EXCLUDED, CLOSED, PENDING_VERIFICATION
  vipTier: VipTier                  // BRONZE, SILVER, GOLD, PLATINUM, DIAMOND, VIP
  kycVerified: boolean
  kycData: jsonb
  currency: string (default: USD)
  locale, timezone: string
  responsibleGamingLimits: jsonb   // Daily/weekly/monthly deposit limits, session time
  metadata: jsonb
  marketingPreferences: jsonb
  registrationIp, lastLoginIp: inet
  lastLoginAt: timestamp
  loginCount: number
  createdAt, updatedAt: timestamp
  deletedAt: timestamp (soft delete)

  // Relationships
  wallets: Wallet[]
  sessions: Session[]
  kycDocuments: KycDocument[]
}
```

**Wallet Entity**: agents/gammatrix-core/src/modules/wallet/entities/wallet.entity.ts:19

```typescript
@Entity('wallets')
class Wallet {
  id: string (UUID)
  playerId: string
  walletType: WalletType           // REAL_MONEY, BONUS, PENDING_WITHDRAWAL, TOURNAMENT
  currency: string (3 chars)
  balance: decimal(18,2)
  reservedBalance: decimal(18,2)   // Pending bets
  availableBalance: decimal(18,2)  // balance - reservedBalance
  status: WalletStatus             // ACTIVE, SUSPENDED, LOCKED, CLOSED
  metadata: jsonb
  lastTransactionAt: timestamp
  createdAt, updatedAt: timestamp

  // Relationships
  player: Player
  transactions: Transaction[]
}

// Unique constraint: (playerId, walletType, currency)
```

**Transaction Entity** (inferred):
```typescript
@Entity('transactions')
class Transaction {
  id: string (UUID)
  walletId: string
  type: TransactionType           // DEPOSIT, WITHDRAWAL, BET, WIN, BONUS_CREDIT, REFUND
  amount: decimal(18,2)
  balanceBefore: decimal(18,2)
  balanceAfter: decimal(18,2)
  currency: string
  status: TransactionStatus       // PENDING, COMPLETED, FAILED, CANCELLED
  referenceId: string             // External reference (GSC wager_code, payment txn_id)
  metadata: jsonb
  createdAt: timestamp

  // Relationships
  wallet: Wallet
}
```

#### 3.2.5 Key APIs

**Authentication**:
- `POST /api/auth/register`: Player registration
- `POST /api/auth/login`: Player login (returns JWT)
- `POST /api/auth/admin/register`: Admin registration
- `POST /api/auth/admin/login`: Admin login

**Player Management**:
- `GET /api/players/:id`: Get player profile
- `PUT /api/players/:id`: Update player profile
- `GET /api/players/:id/wallets`: Get player wallets
- `PUT /api/players/:id/responsible-gaming`: Update RG limits

**Wallet Operations**:
- `GET /api/wallets/:id`: Get wallet details
- `GET /api/wallets/:id/balance`: Get current balance
- `POST /api/wallets/:id/transactions`: List transactions
- `POST /api/wallets/transfer`: Transfer between wallets

**KYC**:
- `POST /api/kyc/upload`: Upload KYC document
- `GET /api/kyc/status`: Get verification status
- `POST /api/kyc/admin/verify`: Admin verification action

#### 3.2.6 Business Logic

**Responsible Gaming Enforcement**:
- Daily/weekly/monthly deposit limits
- Session time limits with automatic logout
- Cooling-off periods
- Self-exclusion (temporary or permanent)
- Reality checks

**Multi-Tenancy**:
- All queries filtered by `tenantId`
- Tenant isolation at database level
- Separate configurations per tenant

**Wallet Operations**:
- Atomic balance updates using database transactions
- Double-entry bookkeeping for auditability
- Reserved balance for pending bets
- Multi-currency support with configurable precision

---

### 3.3 Casino Engine Service

**Location**: `agents/casino-engine`
**Ports**: 3002 (aggregator), 3001 (catalog), 3003 (lobby), 3004 (sessions), 3005 (free-rounds), 3006 (content)

#### 3.3.1 Purpose
Aggregates 30,000+ casino games from 100+ providers via GSC integration. Manages game catalog, lobby, sessions, and seamless wallet integration.

#### 3.3.2 Architecture

**Monorepo Structure** (Turbo):
```
casino-engine/
├── services/
│   ├── game-catalog/           # Game metadata, search, recommendations
│   ├── provider-integration/   # Direct provider APIs (future)
│   ├── lobby-service/          # Game lobby, filtering, sorting
│   ├── session-service/        # Game session tracking
│   ├── free-rounds/            # Free spin campaigns
│   ├── content-service/        # CMS for banners, promotions
│   └── aggregator-integration/ # GSC integration (primary)
└── shared/                     # Shared types, utilities
```

#### 3.3.3 GSC Aggregator Integration

**Location**: `services/aggregator-integration`
**Configuration**: agents/casino-engine/services/aggregator-integration/src/aggregator/gsc/gsc.config.ts:1

**GSC Endpoints**:
- **Staging**: `https://staging.gsimw.com`
- **Production**: `https://api.gsimw.com`

**API Operations**:
- `POST /api/operators/launch-game`: Launch game for player
- `POST /api/operators/create-free-round`: Create free spin campaign
- `POST /api/operators/cancel-free-round`: Cancel free spins
- `GET /api/operators/wagers`: List player wagers
- `GET /api/operators/provider-games`: Sync game catalog
- `GET /api/operators/wallet-balance`: Get player balance

**Seamless Wallet Callbacks**: agents/casino-engine/services/aggregator-integration/src/callback/seamless-wallet.controller.ts

GSC makes HTTPS callbacks to:
```
POST https://callback.staging.nexusgames.xyz/v1/api/seamless/getbalance
POST https://callback.staging.nexusgames.xyz/v1/api/seamless/withdraw
POST https://callback.staging.nexusgames.xyz/v1/api/seamless/deposit
POST https://callback.staging.nexusgames.xyz/v1/api/seamless/pushbetdata
```

**Callback Flow**:
1. Verify HMAC signature (agents/casino-engine/services/aggregator-integration/src/aggregator/gsc/gsc-signature.util.ts)
2. Map GSC player code → internal player ID
3. Extract currency (handle GSC currency codes like IDR2 → IDR)
4. Apply currency ratio (1:1000 for certain currencies)
5. Call Money Matrix for balance/transaction
6. Return response in GSC format
7. Publish event to Kafka

**Signature Generation**: HMAC-SHA256
```
signature = HMAC-SHA256(secretKey, timestamp + action + params_sorted)
```

**Currency Mapping**: agents/casino-engine/services/aggregator-integration/src/aggregator/gsc/gsc.config.ts:89
```javascript
GSC_CURRENCY_RATIOS = {
  'IDR2': 1000,  // 1 internal IDR = 1000 GSC IDR2
  'VND2': 1000,
  'KRW2': 1000,
  'MMK2': 1000
}
```

**Provider Mapping** (100+ providers): agents/casino-engine/services/aggregator-integration/src/aggregator/gsc/gsc.config.ts:118
- Evolution Gaming, Pragmatic Play, PG Soft, NetEnt, Red Tiger
- Live Casino: Sexy Gaming, WM Casino, SA Gaming, Dream Gaming
- Sports: SBO, SABA, 1XBET, FB Sports
- Slots: Habanero, CQ9, JDB, JILI, Hacksaw, Booongo, etc.

#### 3.3.4 Game Catalog Service

**Responsibilities**:
- Store game metadata (name, provider, type, RTP, volatility)
- Full-text search and filtering
- Game recommendations based on player history
- Provider-specific game mapping

**Data Model** (inferred):
```typescript
@Entity('games')
class Game {
  id: string (UUID)
  externalId: string              // GSC game code
  providerId: string
  providerCode: string            // PRAGMATIC, EVOLUTION, etc.
  name: string
  slug: string
  type: GameType                  // SLOT, LIVE_CASINO, TABLE, SPORTS, FISHING, etc.
  category: string
  rtp: decimal(5,2)               // Return to player %
  volatility: string              // LOW, MEDIUM, HIGH
  lines: number                   // Paylines
  minBet: decimal(10,2)
  maxBet: decimal(10,2)
  maxWin: decimal(10,2)
  features: jsonb                 // Free spins, multipliers, etc.
  thumbnail: string
  banner: string
  isActive: boolean
  isNew: boolean
  isFeatured: boolean
  popularity: number
  metadata: jsonb
  createdAt, updatedAt: timestamp
}
```

**APIs**:
- `GET /api/games`: List games (with filters)
- `GET /api/games/:id`: Get game details
- `GET /api/games/search`: Full-text search
- `GET /api/games/recommended`: Personalized recommendations
- `POST /api/admin/games/sync`: Sync from GSC

#### 3.3.5 Game Launch Flow

```
1. Player clicks game in lobby
2. Frontend → POST /casino/launch
   {
     gameId: "uuid",
     playerId: "uuid",
     currency: "USD",
     locale: "en-US",
     returnUrl: "https://lobby.example.com"
   }

3. Aggregator Service:
   - Validate player session (call Gammatrix Core)
   - Get game external ID from catalog
   - Create session token
   - Build GSC launch request:
     {
       operator_code: "NEXUS",
       player_code: "PLAYER_123",
       product_code: 1006,  // Pragmatic Play
       game_code: "vs20olympgate",
       currency: "USD",
       lang: 0,  // English
       return_url: "https://lobby.example.com",
       timestamp: 1700000000,
       signature: "abcd1234..."
     }
   - POST to GSC /api/operators/launch-game

4. GSC returns:
   {
     game_url: "https://game.provider.com/?token=xyz",
     session_id: "GSC_SESSION_123"
   }

5. Return game URL to frontend
6. Frontend loads game in iframe
7. Game makes balance/bet/win callbacks → Kong → Aggregator Service
8. Aggregator Service processes callbacks, updates wallets
```

#### 3.3.6 Free Rounds Service

**Purpose**: Manage free spin/bet campaigns

**Features**:
- Create campaigns (specific games, player segments)
- Allocate free rounds to players
- Track usage and expiry
- Wagering requirements for winnings

**APIs**:
- `POST /api/free-rounds/campaigns`: Create campaign
- `POST /api/free-rounds/allocate`: Allocate to players
- `GET /api/free-rounds/player/:id`: Get player's free rounds
- `POST /api/free-rounds/use`: Use free round

---

### 3.4 Bonus Engine Service

**Location**: `agents/bonus-engine`
**Port**: 8004

#### 3.4.1 Purpose
Manages bonus campaigns, wagering requirements, gamification, and loyalty programs.

#### 3.4.2 Features
- Welcome bonuses
- Deposit match bonuses
- Reload bonuses
- Cashback campaigns
- Wagering requirement tracking
- Game contribution rates
- Leaderboards and tournaments
- Loyalty tiers and points

#### 3.4.3 Key Concepts

**Wagering Requirements**:
- Player must wager bonus amount × multiplier before withdrawal
- Different game types contribute differently (slots: 100%, live casino: 10%)
- Time limits for wagering completion

**Campaign Types**:
- Deposit match: Percentage of deposit (e.g., 100% up to $100)
- Free bet: Fixed bonus amount
- Cashback: Percentage of losses returned
- Reload: Recurring bonus for existing players

#### 3.4.4 APIs (inferred)
- `GET /api/bonuses/available`: Get available bonuses for player
- `POST /api/bonuses/claim`: Claim bonus
- `GET /api/bonuses/active`: Get active bonuses
- `GET /api/bonuses/wagering`: Get wagering progress
- `POST /api/admin/bonuses/campaigns`: Create campaign

---

### 3.5 Money Matrix Service

**Location**: `agents/money-matrix`
**Port**: 3005

#### 3.5.1 Purpose
Payment processing for deposits and withdrawals. Integrates with payment gateways and manages transaction workflows.

#### 3.5.2 Features
- Multi-payment provider support
- Deposit processing (instant)
- Withdrawal processing (approval workflow)
- Transaction reconciliation
- Payment method management
- Currency conversion
- Fee calculation

#### 3.5.3 APIs (inferred)
- `POST /api/payments/deposit`: Initiate deposit
- `POST /api/payments/withdraw`: Request withdrawal
- `GET /api/payments/methods`: Get available payment methods
- `GET /api/payments/transactions`: List transactions
- `POST /api/payments/webhooks/:provider`: Payment provider webhooks

---

### 3.6 Odds Matrix Service

**Location**: `agents/odds-matrix`
**Port**: 8003

#### 3.6.1 Purpose
Sports betting odds management, bet placement, and settlement.

#### 3.6.2 Features
- Real-time odds feed integration
- Bet placement and validation
- In-play betting
- Multi-market support (1X2, Over/Under, Handicap, etc.)
- Bet settlement
- Risk management and limits

---

### 3.7 Partner Matrix Service

**Location**: `agents/partner-matrix`
**Port**: 8006

#### 3.7.1 Purpose
Affiliate and partner program management.

#### 3.7.2 Features
- Partner registration and KYC
- Commission structures (CPA, RevShare, Hybrid)
- Tracking links and sub-IDs
- Real-time reporting
- Payment processing
- Fraud detection

---

### 3.8 Data Hub Service

**Location**: `agents/data-hub`
**Port**: 8007

#### 3.8.1 Purpose
Centralized data aggregation for analytics and reporting.

#### 3.8.2 Features
- Data ingestion from Kafka topics
- ETL pipelines
- Data warehouse integration
- Historical data storage
- Batch reporting

---

### 3.9 Compliance Engine Service

**Location**: `agents/compliance-engine`
**Port**: 8008

#### 3.9.1 Purpose
Regulatory compliance, responsible gaming, AML/KYC workflows.

#### 3.9.2 Features
- Responsible gaming limit enforcement
- Self-exclusion management
- AML transaction monitoring (large transactions, suspicious patterns)
- Regulatory reporting (varies by jurisdiction)
- Geo-blocking and IP verification

---

### 3.10 Analytics Platform Service

**Location**: `agents/analytics-platform`
**Port**: 8009

#### 3.10.1 Purpose
Real-time analytics and business intelligence dashboards.

#### 3.10.2 Features
- Player behavior analytics
- Revenue metrics (GGR, NGR, deposits, withdrawals)
- Game performance (RTP, popularity, revenue)
- Retention cohorts
- Real-time KPIs

---

### 3.11 White Label Engine Service

**Location**: `agents/white-label-engine`
**Port**: 3000

#### 3.11.1 Purpose
Multi-tenant white-label management for brand customization.

#### 3.11.2 Features
- Tenant provisioning
- Brand assets (logo, colors, themes)
- Domain management
- Tenant-specific game catalogs
- Configuration overrides
- Billing and licensing

---

## 4. API Reference

### 4.1 Kong Gateway Routes

**Base URL**: `http://kong-proxy.gateway.svc.cluster.local:8000` (internal)
**External**: LoadBalancer IP (Azure AKS)

All routes configured via Kong Admin API: azure-pipelines.yml:276

| Route | Service | Target | Auth Required | Rate Limit |
|-------|---------|--------|---------------|------------|
| `/casino/*` | casino-engine | `http://casino-engine.applications:3002` | JWT | 100/min |
| `/gammatrix/*` | gammatrix-core | `http://gammatrix-core.applications:8001` | JWT | 100/min |
| `/bonus/*` | bonus-engine | `http://bonus-engine.applications:8004` | JWT | 100/min |
| `/money/*` | money-matrix | `http://money-matrix.applications:3005` | JWT | 100/min |
| `/odds/*` | odds-matrix | `http://odds-matrix.applications:8003` | JWT | 100/min |
| `/partner/*` | partner-matrix | `http://partner-matrix.applications:8006` | JWT | 100/min |
| `/datahub/*` | data-hub | `http://data-hub.applications:8007` | JWT (admin) | 50/min |
| `/compliance/*` | compliance-engine | `http://compliance-engine.applications:8008` | JWT | 100/min |
| `/analytics/*` | analytics-platform | `http://analytics-platform.applications:8009` | JWT | 100/min |
| `/whitelabel/*` | white-label-engine | `http://white-label-engine.applications:3000` | JWT (admin) | 50/min |

**Health Check Exception**: `/*/health` endpoints do NOT require authentication

### 4.2 Authentication

**JWT Token Format**:
```json
{
  "sub": "player_uuid",
  "email": "player@example.com",
  "tenantId": "tenant_uuid",
  "role": "player",
  "iat": 1700000000,
  "exp": 1700086400
}
```

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
X-Tenant-ID: <tenant_uuid> (optional, extracted from JWT)
```

**Token Acquisition**:
```bash
POST /gammatrix/api/auth/login
Content-Type: application/json

{
  "email": "player@example.com",
  "password": "password123"
}

# Response:
{
  "accessToken": "eyJhbGc...",
  "refreshToken": "refresh_token_here",
  "expiresIn": 86400,
  "player": {
    "id": "uuid",
    "email": "player@example.com",
    "username": "player123",
    "vipTier": "GOLD"
  }
}
```

### 4.3 Common Response Formats

**Success Response**:
```json
{
  "success": true,
  "data": { ... },
  "message": "Operation successful"
}
```

**Error Response**:
```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_BALANCE",
    "message": "Player does not have sufficient balance",
    "details": {
      "available": 10.00,
      "required": 50.00
    }
  },
  "timestamp": "2025-11-25T12:00:00Z"
}
```

**Paginated Response**:
```json
{
  "success": true,
  "data": [ ... ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 156,
    "totalPages": 8
  }
}
```

### 4.4 GraphQL Federation

**Endpoint**: `http://localhost:4000/graphql` (development)

**Federated Services** (planned):
- Analytics Service
- Casino Service
- Bonus Service
- Money Service

**Example Query**:
```graphql
query PlayerDashboard($playerId: ID!) {
  player(id: $playerId) {
    id
    email
    vipTier
    wallets {
      currency
      balance
      walletType
    }
    activeBonuses {
      id
      type
      amount
      wageringProgress
    }
    recentGames {
      gameId
      gameName
      betAmount
      winAmount
      timestamp
    }
  }
}
```

---

## 5. Data Architecture

### 5.1 Database Strategy

**Approach**: Database-per-service pattern
- Each microservice owns its PostgreSQL database
- No direct cross-database queries
- Inter-service data access via APIs or events

**PostgreSQL Instances**:
- `kong-postgres`: Kong Gateway configuration (namespace: gateway)
- `gammatrix-db`: Gammatrix Core data (namespace: data)
- `casino-db`: Casino Engine data (namespace: data)
- `bonus-db`: Bonus Engine data (namespace: data)
- `money-db`: Money Matrix data (namespace: data)
- Additional databases for other services

### 5.2 Core Entity Relationships

**Gammatrix Core Domain**:
```
Tenant
  ├─> Player (1:N)
  │     ├─> Wallet (1:N) [REAL_MONEY, BONUS, PENDING_WITHDRAWAL, TOURNAMENT]
  │     │     └─> Transaction (1:N)
  │     ├─> Session (1:N)
  │     ├─> KycDocument (1:N)
  │     └─> PlayerBonus (1:N)
  └─> BonusTemplate (1:N)
```

**Casino Engine Domain**:
```
Provider
  └─> Game (1:N)
        └─> GameSession (1:N)
              ├─> Player (reference to Gammatrix)
              └─> Transactions (events to Kafka)

FreeRoundCampaign
  └─> FreeRoundAllocation (1:N)
        └─> Player (reference)
```

**Money Matrix Domain**:
```
PaymentProvider
  └─> PaymentMethod (1:N)

PaymentTransaction
  ├─> Player (reference)
  ├─> Wallet (reference)
  └─> PaymentMethod
```

### 5.3 Data Consistency Patterns

**Eventual Consistency**:
- Kafka events propagate state changes across services
- Consumers update local read models
- Retry mechanisms for failed processing

**Strong Consistency**:
- Wallet operations use database transactions
- Double-entry bookkeeping for auditability
- Pessimistic locking for concurrent balance updates

**Idempotency**:
- All mutating operations accept idempotency keys
- Duplicate requests return cached responses
- Prevents double-processing of payments, bets, etc.

### 5.4 Caching Strategy

**Redis Use Cases**:
- Session storage (JWT token blacklist)
- Rate limiting counters
- Game catalog cache (30k games)
- Player balance cache (with TTL)
- Leaderboard rankings

**Cache Invalidation**:
- Event-driven: Kafka events trigger cache updates
- TTL-based: Short TTL for frequently changing data (balances)
- Manual: Admin API for cache flushing

---

## 6. Security & Compliance

### 6.1 Authentication & Authorization

**Player Authentication**:
- JWT-based tokens (HS256 or RS256)
- Token expiry: 24 hours
- Refresh tokens: 30 days
- Multi-factor authentication (planned)

**Admin Authentication**:
- Separate admin JWT with elevated claims
- Role-based permissions (RBAC)
- Audit logging for all admin actions

**Service-to-Service Authentication** (planned):
- mTLS via Istio service mesh
- API keys for internal service calls
- Service accounts with scoped permissions

### 6.2 API Security

**Rate Limiting**: agents/api-gateway/README.md:318
- Global: 100 requests/minute per IP
- Per-endpoint overrides for sensitive operations
- Redis-backed counters for distributed rate limiting

**Input Validation**:
- DTO validation via class-validator (NestJS)
- SQL injection prevention (parameterized queries via TypeORM)
- XSS prevention (input sanitization)

**CORS Configuration**: agents/api-gateway/README.md:328
```env
CORS_ALLOWED_ORIGINS=https://player.nexusgames.com,https://admin.nexusgames.com
```

**Security Headers** (Helmet):
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Strict-Transport-Security: max-age=31536000`
- `Content-Security-Policy`

### 6.3 Data Protection

**Encryption at Rest**:
- Azure disk encryption for AKS nodes
- PostgreSQL transparent data encryption
- Encrypted backups

**Encryption in Transit**:
- TLS 1.3 for all external connections
- Let's Encrypt certificates via cert-manager
- Internal service mesh encryption (Istio, planned)

**PII Protection**:
- Password hashing: bcrypt (cost factor 12)
- Sensitive fields excluded from logs
- GDPR compliance features:
  - Right to access (data export)
  - Right to erasure (soft delete with anonymization)
  - Data portability

### 6.4 Secrets Management

**Current Approach** (Kubernetes Secrets):
```bash
kubectl create secret generic kong-postgres-secret \
  --from-literal=password='...' \
  --namespace=gateway
```

**Vault Integration** (configured, not active):
- HashiCorp Vault deployed in `vault` namespace
- Dynamic secret generation for databases
- Secret rotation policies
- Audit logging

### 6.5 Regulatory Compliance

**Responsible Gaming**:
- Deposit limits (daily, weekly, monthly)
- Session time limits with warnings
- Cooling-off periods (24 hours, 7 days, 30 days)
- Self-exclusion (6 months, 1 year, permanent)
- Reality checks (time/spend notifications)

**KYC/AML**:
- Identity verification (document upload + review)
- Address verification
- Source of funds checks
- PEP (Politically Exposed Person) screening
- Transaction monitoring for suspicious patterns
- Large transaction reporting (configurable thresholds)

**Licensing**:
- Multi-jurisdiction support
- License validation per tenant
- Geo-blocking based on player IP
- Game restrictions by jurisdiction

**Audit Trail**:
- All critical operations logged to audit table
- Immutable audit logs (append-only)
- Retention: 7 years (configurable)
- Fields: actor, action, entity, before/after state, timestamp, IP

---

## 7. Deployment & Operations

### 7.1 Local Development Setup

**Prerequisites**:
- Node.js 20+
- Docker & Docker Compose
- kubectl
- Minikube or Docker Desktop with Kubernetes

**Quick Start**:
```bash
# Clone repository
git clone <repo-url>
cd NexusGamesPlatform

# Install dependencies for a service
cd agents/api-gateway
npm install

# Start local infrastructure (Kong, Redis, PostgreSQL)
npm run kong:start

# Configure Kong
npm run kong:configure

# Start service in development mode
npm run dev
```

**Local Kubernetes** (Minikube):
```bash
# Start Minikube
minikube start --cpus=4 --memory=8192

# Build images locally
docker build -t gammatrix-core:local agents/gammatrix-core
docker build -t casino-engine:local agents/casino-engine

# Load images into Minikube
minikube image load gammatrix-core:local
minikube image load casino-engine:local

# Deploy to local cluster
kubectl apply -k infrastructure/k8s/overlays/local

# Access services via port-forward
kubectl port-forward -n gateway svc/kong-proxy 8000:8000
```

### 7.2 CI/CD Pipeline

**Pipeline File**: azure-pipelines.yml:1

**Trigger**: Commits to `staging` branch

**Stages**:

**1. Build & Test** (optional via parameter)
- Install Node.js 20
- Run `npm install` for all services
- Execute `npm test` for each service
- Error handling: Continue on failure (non-blocking)

**2. Build Docker Images**
- Login to Azure Container Registry: `nexusgamesstaging.azurecr.io`
- Sequential build strategy (maxParallel: 1) to prevent Azure corruption
- Images built:
  - kong-gateway
  - gammatrix-core
  - casino-engine
  - odds-matrix
  - bonus-engine
  - money-matrix
  - partner-matrix
  - data-hub
  - compliance-engine
  - analytics-platform
  - white-label-engine
- Tags: `staging-{BUILD_ID}`, `staging-latest`
- Push to ACR

**3. Deploy to AKS** (staging branch only)
- Get AKS credentials: `az aks get-credentials`
- Create namespaces: gateway, data, applications, messaging
- Create secrets (Kong DB, app DB)
- Deploy in sequence:
  1. Kong PostgreSQL
  2. Run Kong migrations (job)
  3. Kong Gateway
  4. Redis
  5. Kafka + Zookeeper
  6. Configure Kong routes (via port-forward + REST API)
  7. Deploy microservices (Kustomize)
- Wait for rollout completion
- Output Kong LoadBalancer IP

**4. Smoke Tests**
- Health check all services via Kong Gateway
- Example: `GET http://{KONG_IP}/casino/health`
- Fail pipeline if any health check fails

**Variables**:
```yaml
acrName: nexusgamesstaging
aksCluster: nexusgames-staging-aks
resourceGroup: nexusgames-staging-rg
imageTag: staging-{BUILD_ID}
```

### 7.3 Deployment Procedures

**Manual Deployment** (staging):
```bash
# Login to Azure
az login
az account set --subscription <subscription-id>

# Get AKS credentials
az aks get-credentials --resource-group nexusgames-staging-rg --name nexusgames-staging-aks

# Verify connection
kubectl get nodes

# Deploy infrastructure
kubectl apply -f infrastructure/k8s/base/gateway/
kubectl apply -f infrastructure/k8s/base/messaging/

# Deploy applications
kubectl apply -k infrastructure/k8s/overlays/staging

# Check status
kubectl get pods -A
kubectl get svc -n gateway kong-proxy
```

**Rolling Update**:
```bash
# Update image tag in deployment
kubectl set image deployment/gammatrix-core gammatrix-core=nexusgamesstaging.azurecr.io/gammatrix-core:staging-1234 -n applications

# Watch rollout
kubectl rollout status deployment/gammatrix-core -n applications

# Rollback if needed
kubectl rollout undo deployment/gammatrix-core -n applications
```

**Blue-Green Deployment** (planned):
- Duplicate deployment with new version
- Test blue environment
- Switch traffic via service selector
- Delete old green deployment

### 7.4 Infrastructure Configuration

**Kubernetes Manifests**: infrastructure/k8s/

```
k8s/
├── base/                       # Base configurations
│   ├── gateway/                # Kong, Redis, Kong DB
│   │   ├── kong-deployment.yaml
│   │   ├── kong-service.yaml
│   │   ├── kong-postgres-*.yaml
│   │   ├── redis-*.yaml
│   │   └── callback-ingress.yaml
│   ├── agents/                 # Microservice deployments
│   │   ├── gammatrix-*.yaml
│   │   ├── casino-*.yaml
│   │   └── ...
│   └── messaging/              # Kafka, Zookeeper
│       ├── kafka-*.yaml
│       └── zookeeper-*.yaml
└── overlays/
    ├── local/                  # Local dev overrides
    ├── staging/                # Staging environment
    └── production/             # Production (future)
```

**Kustomize Structure**:
```yaml
# overlays/staging/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: applications
resources:
  - ../../base/agents/
images:
  - name: gammatrix-core
    newName: nexusgamesstaging.azurecr.io/gammatrix-core
    newTag: staging-latest
# ... repeat for all services
```

### 7.5 Monitoring & Observability

**Prometheus Metrics**:
- Endpoint: `/metrics` on each service
- Metrics collected:
  - HTTP request duration
  - Request count by status code
  - Active connections
  - Database query duration
  - Cache hit/miss rates

**Distributed Tracing**:
- Jaeger integration: agents/api-gateway/package.json:40
- Trace correlation via `X-Request-ID` header
- Span propagation across services
- UI: `http://localhost:16686`

**Logging**:
- Structured JSON logs (Winston)
- Log levels: ERROR, WARN, INFO, DEBUG
- Correlation IDs for request tracking
- Kubernetes logs: `kubectl logs -f <pod> -n applications`

**Health Checks**:
- Liveness: `GET /health` (returns 200 if service running)
- Readiness: `GET /ready` (returns 200 if dependencies reachable)
- Kubernetes probes configured in deployments

**Dashboards** (planned):
- Grafana dashboards for metrics visualization
- ELK stack for log aggregation
- Custom business metrics (GGR, active players, etc.)

### 7.6 Scaling Strategies

**Horizontal Pod Autoscaling**:
```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: gammatrix-core
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: gammatrix-core
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
```

**Database Scaling**:
- Read replicas for read-heavy workloads
- Connection pooling (TypeORM)
- Query optimization and indexing
- Caching layer (Redis) for frequently accessed data

**Cache Scaling**:
- Redis Cluster for high availability
- Sentinel for automatic failover

**Message Queue Scaling**:
- Kafka partition scaling
- Consumer group scaling (multiple instances)

### 7.7 Backup & Disaster Recovery

**Database Backups**:
- Automated daily backups (Azure PostgreSQL)
- Point-in-time recovery (PITR) up to 7 days
- Long-term retention: Monthly snapshots (12 months)

**Configuration Backups**:
- GitOps approach: All configs in Git
- Kubernetes manifests versioned
- Kong configuration exportable via Admin API

**Disaster Recovery Plan**:
1. Detect outage (monitoring alerts)
2. Assess impact (service health checks)
3. Execute recovery:
   - Restore database from backup
   - Redeploy services from last known good image
   - Restore Kong configuration
   - Validate data integrity
4. Post-mortem and prevention

**RTO/RPO Targets** (planned):
- RTO (Recovery Time Objective): < 1 hour
- RPO (Recovery Point Objective): < 15 minutes

---

## 8. Development Guide

### 8.1 Project Structure

```
NexusGamesPlatform/
├── agents/                     # Microservices
│   ├── api-gateway/            # Kong + Node.js gateway
│   ├── gammatrix-core/         # Player/wallet service (NestJS)
│   ├── casino-engine/          # Game aggregation (Turbo monorepo)
│   ├── bonus-engine/           # Bonus management (NestJS)
│   ├── money-matrix/           # Payment processing (NestJS)
│   ├── odds-matrix/            # Sports betting (NestJS)
│   ├── partner-matrix/         # Affiliate management (NestJS)
│   ├── data-hub/               # Data aggregation (NestJS)
│   ├── compliance-engine/      # Compliance & RG (NestJS)
│   ├── analytics-platform/     # Analytics (Node.js)
│   ├── white-label-engine/     # Multi-tenancy (NestJS)
│   ├── admin-portal/           # Admin UI (React, planned)
│   └── player-portal/          # Player UI (React, planned)
├── infrastructure/             # Kubernetes manifests, Helm charts
│   ├── k8s/                    # Raw Kubernetes YAML
│   ├── helm/                   # Helm charts
│   ├── argocd/                 # ArgoCD applications
│   ├── istio/                  # Istio configurations
│   ├── monitoring/             # Prometheus, Grafana
│   ├── vault/                  # Vault configuration
│   └── local/                  # Local dev (docker-compose)
├── shared/                     # Shared libraries
├── scripts/                    # Deployment scripts
├── postman/                    # API collections
├── doc/                        # Documentation
├── azure-pipelines.yml         # CI/CD pipeline
└── .gitignore
```

### 8.2 Coding Standards

**TypeScript Style**:
- ESLint configuration per service
- Prettier for code formatting
- Strict TypeScript mode enabled
- No `any` types except for migrations

**NestJS Conventions**:
- Controllers: Handle HTTP requests
- Services: Business logic
- Repositories: Data access (TypeORM)
- DTOs: Input validation and transformation
- Entities: Database models
- Guards: Authentication/authorization
- Interceptors: Logging, transformation
- Pipes: Validation, transformation

**File Naming**:
- `*.controller.ts`: Controllers
- `*.service.ts`: Services
- `*.entity.ts`: Database entities
- `*.dto.ts`: Data transfer objects
- `*.module.ts`: NestJS modules
- `*.spec.ts`: Unit tests
- `*.e2e-spec.ts`: End-to-end tests

**Git Workflow**:
- Main branch: `dev` (development)
- Feature branches: `feature/description`
- Bugfix branches: `fix/description`
- Release branches: `staging`, `production`
- Commit messages: Conventional Commits format
  ```
  feat(casino): add game search by provider
  fix(wallet): prevent negative balance
  docs(readme): update deployment instructions
  ```

### 8.3 Testing Strategies

**Unit Tests** (Jest):
```bash
# Run tests for a service
cd agents/gammatrix-core
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:cov
```

**Integration Tests**:
- Test database interactions with test containers
- Mock external APIs (GSC, payment providers)
- Use in-memory Redis for caching tests

**End-to-End Tests**:
- Test complete flows (registration → deposit → game play → withdrawal)
- Use dedicated test environment
- Automated via CI/CD pipeline

**Load Testing**:
- Apache JMeter or k6 for load testing
- Simulate concurrent users
- Identify bottlenecks

### 8.4 Debugging Techniques

**Local Debugging**:
- VS Code debug configurations
- Attach debugger to running Node.js process
- Breakpoints in TypeScript code

**Kubernetes Debugging**:
```bash
# View pod logs
kubectl logs -f <pod-name> -n applications

# Stream logs from all pods of a deployment
kubectl logs -f deployment/gammatrix-core -n applications

# Execute commands in pod
kubectl exec -it <pod-name> -n applications -- /bin/sh

# Port forward for local access
kubectl port-forward -n applications svc/gammatrix-core 8001:8001

# Check pod events
kubectl describe pod <pod-name> -n applications

# Get all resources in namespace
kubectl get all -n applications
```

**Database Debugging**:
```bash
# Connect to PostgreSQL pod
kubectl exec -it kong-postgres-0 -n gateway -- psql -U kong

# Query TypeORM migrations
SELECT * FROM migrations;

# Check connection pool status
SELECT count(*) FROM pg_stat_activity WHERE datname = 'nexus_gammatrix';
```

**Redis Debugging**:
```bash
# Connect to Redis
kubectl exec -it redis-0 -n gateway -- redis-cli

# Check keys
KEYS *

# Monitor commands
MONITOR

# Get cache hit rate
INFO stats
```

### 8.5 Common Development Tasks

**Adding a New Microservice**:
1. Create service directory: `agents/new-service`
2. Initialize NestJS project: `nest new new-service`
3. Create Dockerfile
4. Create Kubernetes manifests:
   - `infrastructure/k8s/base/agents/new-service-deployment.yaml`
   - `infrastructure/k8s/base/agents/new-service-service.yaml`
5. Add to Kustomize overlays
6. Add to Azure pipeline matrix
7. Configure Kong route

**Adding a New API Endpoint**:
1. Create DTO for request validation
2. Add controller method with decorators
3. Implement service logic
4. Add database queries (if needed)
5. Write unit tests
6. Update OpenAPI documentation
7. Add to Postman collection

**Database Migration**:
```bash
# Generate migration from entity changes
npm run typeorm migration:generate -- -n MigrationName

# Run migrations
npm run typeorm migration:run

# Revert migration
npm run typeorm migration:revert
```

---

## 9. Troubleshooting & Operations

### 9.1 Common Issues

**Issue: Kong Gateway not starting**
- **Symptoms**: Kong pod in CrashLoopBackOff
- **Diagnosis**:
  ```bash
  kubectl logs -n gateway <kong-pod>
  kubectl describe pod -n gateway <kong-pod>
  ```
- **Common Causes**:
  - PostgreSQL not ready (check init container logs)
  - Database migration not completed
  - Invalid environment variables
- **Solution**:
  ```bash
  # Check PostgreSQL
  kubectl get pods -n gateway | grep postgres

  # Re-run migrations
  kubectl delete job kong-migration -n gateway
  kubectl apply -f infrastructure/k8s/base/gateway/kong-migration-job.yaml
  kubectl wait --for=condition=complete job/kong-migration -n gateway --timeout=300s

  # Restart Kong
  kubectl rollout restart deployment/kong-gateway -n gateway
  ```

**Issue: Service health check failing**
- **Symptoms**: Readiness probe failures, service unavailable
- **Diagnosis**:
  ```bash
  kubectl describe pod <pod-name> -n applications
  kubectl logs <pod-name> -n applications
  ```
- **Common Causes**:
  - Database connection failure
  - Redis unreachable
  - Missing environment variables
- **Solution**:
  ```bash
  # Check database connectivity
  kubectl exec -it <pod-name> -n applications -- nc -zv postgres-service 5432

  # Check environment variables
  kubectl exec -it <pod-name> -n applications -- env | grep DATABASE

  # Recreate secrets
  kubectl delete secret app-db-secret -n applications
  kubectl create secret generic app-db-secret --from-literal=connection-string='...' -n applications
  kubectl rollout restart deployment/<service> -n applications
  ```

**Issue: GSC callback signature verification failing**
- **Symptoms**: "Invalid signature" errors in aggregator-integration logs
- **Diagnosis**:
  ```bash
  kubectl logs -n applications deployment/casino-engine | grep signature
  ```
- **Common Causes**:
  - Incorrect secret key
  - Timestamp mismatch (clock skew)
  - Incorrect parameter sorting
- **Solution**:
  - Verify secret key matches GSC configuration
  - Check server time: `date` (ensure NTP is synchronized)
  - Review signature generation logic: agents/casino-engine/services/aggregator-integration/src/aggregator/gsc/gsc-signature.util.ts

**Issue: Database deadlocks**
- **Symptoms**: "deadlock detected" errors, slow transactions
- **Diagnosis**:
  ```sql
  -- Check for locks
  SELECT * FROM pg_locks WHERE NOT granted;

  -- Check running queries
  SELECT pid, usename, state, query, query_start
  FROM pg_stat_activity
  WHERE state != 'idle'
  ORDER BY query_start;
  ```
- **Solution**:
  - Review transaction isolation levels
  - Optimize query order (always lock in same order)
  - Add indexes to reduce lock duration
  - Implement retry logic with exponential backoff

**Issue: High memory usage**
- **Symptoms**: Pods being OOMKilled, slow performance
- **Diagnosis**:
  ```bash
  kubectl top pods -n applications
  kubectl describe node <node-name>
  ```
- **Solution**:
  - Identify memory leaks (use Node.js heap snapshots)
  - Increase resource limits in deployment
  - Optimize database query result sizes (pagination)
  - Implement cache TTL to prevent unbounded growth

### 9.2 Log Analysis

**Centralized Logging** (planned: ELK stack)

**Current Approach**: kubectl logs
```bash
# Tail logs from deployment
kubectl logs -f deployment/gammatrix-core -n applications --tail=100

# Filter logs by level
kubectl logs deployment/gammatrix-core -n applications | grep ERROR

# Search for request ID
kubectl logs deployment/gammatrix-core -n applications | grep "req-id-12345"

# Export logs to file
kubectl logs deployment/gammatrix-core -n applications > logs.txt
```

**Log Correlation**:
- All logs include `requestId` field
- Frontend sends `X-Request-ID` header
- Gateway propagates header to downstream services
- Search all services for same request ID to trace flow

### 9.3 Performance Tuning

**Database Optimization**:
```sql
-- Identify slow queries
SELECT query, mean_exec_time, calls
FROM pg_stat_statements
ORDER BY mean_exec_time DESC
LIMIT 10;

-- Check index usage
SELECT schemaname, tablename, indexname, idx_scan
FROM pg_stat_user_indexes
WHERE idx_scan = 0;

-- Analyze table
ANALYZE players;
```

**Redis Performance**:
```bash
# Check slow log
SLOWLOG GET 10

# Monitor commands
MONITOR

# Check memory usage
INFO memory

# Eviction policy
CONFIG GET maxmemory-policy
```

**Node.js Performance**:
- Enable clustering for multi-core utilization
- Use connection pooling (TypeORM default: 10)
- Implement caching for expensive operations
- Profile with Node.js inspector

### 9.4 Incident Response Procedures

**Severity Levels**:
- **SEV1**: Complete outage, money at risk
- **SEV2**: Major feature down, degraded performance
- **SEV3**: Minor issue, workaround available
- **SEV4**: Cosmetic issue, low impact

**Incident Response Steps**:
1. **Detection**: Monitoring alerts, user reports
2. **Assessment**: Determine severity and impact
3. **Communication**: Notify stakeholders
4. **Mitigation**: Apply quick fix or workaround
5. **Resolution**: Implement permanent fix
6. **Post-Mortem**: Document incident, root cause, prevention

**Escalation Path**:
1. On-call engineer
2. Team lead
3. Engineering manager
4. CTO

**Communication Channels**:
- Slack: #incidents channel
- Status page: status.nexusgames.com (planned)
- Email: incidents@nexusgames.com

### 9.5 Operational Runbooks

**Daily Operations**:
- Check monitoring dashboards
- Review error logs
- Verify backup completion
- Check disk space and resource utilization

**Weekly Operations**:
- Review performance metrics
- Analyze security logs
- Test backup restoration
- Update dependencies (security patches)

**Monthly Operations**:
- Disaster recovery drill
- Capacity planning review
- Security audit
- Cost optimization review

---

## 10. Appendices

### 10.1 Glossary

| Term | Definition |
|------|------------|
| **GSC** | Game Services Cloud - casino game aggregator providing 30k+ games from 100+ providers |
| **GamMatrix** | External gaming platform integration (player/wallet management) |
| **Seamless Wallet** | Real-time wallet integration where player balance is managed by operator, not game provider |
| **Wagering** | The act of placing bets; also refers to bonus wagering requirements |
| **RTP** | Return to Player - percentage of wagered money returned to players over time |
| **GGR** | Gross Gaming Revenue - total bets minus total wins |
| **NGR** | Net Gaming Revenue - GGR minus bonuses and fees |
| **KYC** | Know Your Customer - identity verification process |
| **AML** | Anti-Money Laundering - detecting and preventing financial crimes |
| **RG** | Responsible Gaming - features to prevent problem gambling |
| **VIP Tier** | Player loyalty level (Bronze, Silver, Gold, Platinum, Diamond, VIP) |
| **Turbo** | Monorepo build system for managing multiple packages |
| **Kustomize** | Kubernetes configuration management tool |
| **ArgoCD** | GitOps continuous delivery tool for Kubernetes |

### 10.2 Environment Variables Catalog

**API Gateway**:
```env
PORT=3000
KONG_ADMIN_URL=http://kong:8001
REDIS_HOST=redis
REDIS_PORT=6379
JWT_SECRET=<secret>
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
CORS_ALLOWED_ORIGINS=http://localhost:3000
JAEGER_AGENT_HOST=jaeger
JAEGER_AGENT_PORT=6831
```

**Gammatrix Core**:
```env
PORT=8001
DATABASE_URL=postgresql://user:pass@host:5432/nexus_gammatrix
JWT_SECRET=<secret>
JWT_EXPIRATION=86400
REDIS_URL=redis://redis:6379
KAFKA_BROKERS=kafka:9092
TENANT_ID=default
```

**Casino Engine (Aggregator)**:
```env
PORT=3002
GSC_OPERATOR_CODE=<operator_code>
GSC_SECRET_KEY=<secret>
GSC_ENVIRONMENT=staging
GSC_CALLBACK_URL=https://callback.staging.nexusgames.xyz/v1/api/seamless
GAMMATRIX_API_URL=http://gammatrix-core:8001
MONEY_MATRIX_API_URL=http://money-matrix:3005
```

### 10.3 Dependency Versions

**Backend**:
- Node.js: 20.x
- TypeScript: 5.2.2
- NestJS: 10.2.1
- TypeORM: 0.3.x
- Express: 4.18.2

**Frontend** (planned):
- React: 19.x
- Next.js: 15.x
- TypeScript: 5.x

**Infrastructure**:
- Kong: 3.4
- PostgreSQL: 14-alpine
- Redis: 7-alpine
- Kafka: 3.x
- Kubernetes: 1.27+
- Docker: 24.x

**Cloud**:
- Azure Kubernetes Service (AKS): 1.27
- Azure Container Registry (ACR)
- Azure DevOps Pipelines

### 10.4 API Error Codes

| Code | Description | HTTP Status |
|------|-------------|-------------|
| `AUTHENTICATION_FAILED` | Invalid credentials | 401 |
| `TOKEN_EXPIRED` | JWT token expired | 401 |
| `INSUFFICIENT_PERMISSIONS` | User lacks required role | 403 |
| `PLAYER_NOT_FOUND` | Player ID does not exist | 404 |
| `GAME_NOT_FOUND` | Game ID does not exist | 404 |
| `INSUFFICIENT_BALANCE` | Wallet balance too low | 400 |
| `WALLET_LOCKED` | Wallet is locked or suspended | 400 |
| `INVALID_AMOUNT` | Amount is negative or exceeds limits | 400 |
| `DUPLICATE_TRANSACTION` | Transaction with same idempotency key exists | 409 |
| `RATE_LIMIT_EXCEEDED` | Too many requests | 429 |
| `SERVICE_UNAVAILABLE` | Downstream service unreachable | 503 |
| `SIGNATURE_INVALID` | GSC callback signature verification failed | 400 |
| `WAGERING_INCOMPLETE` | Bonus wagering not complete | 400 |
| `SELF_EXCLUDED` | Player is self-excluded | 403 |
| `DEPOSIT_LIMIT_EXCEEDED` | Deposit exceeds responsible gaming limit | 400 |

### 10.5 External Integration References

**GSC API**:
- Documentation: Contact GSC support
- Base URL (Staging): https://staging.gsimw.com
- Base URL (Production): https://api.gsimw.com
- API Version: v2.0.5
- Configuration: agents/casino-engine/services/aggregator-integration/src/aggregator/gsc/gsc.config.ts

**GamMatrix API** (future):
- Purpose: Alternative player/wallet management backend
- Integration Status: Routes configured, implementation pending
- Endpoint: `/gammatrix/*`

**Payment Providers** (configured, not active):
- Stripe
- PayPal
- Crypto payment gateways

### 10.6 Monitoring Metrics

**Business Metrics**:
- Active players (daily, weekly, monthly)
- New registrations
- GGR (Gross Gaming Revenue)
- NGR (Net Gaming Revenue)
- Deposits and withdrawals
- Average session duration
- Game popularity (top games by revenue, plays)

**Technical Metrics**:
- Request rate (requests per second)
- Response time (p50, p95, p99)
- Error rate (5xx errors per minute)
- Database connection pool usage
- Cache hit rate
- Kafka consumer lag
- Pod CPU and memory usage
- Disk usage

**Alerts** (planned):
- Error rate > 1% for 5 minutes
- Response time p99 > 2 seconds
- Pod restart count > 3 in 10 minutes
- Database connection pool exhaustion
- Kafka consumer lag > 1000 messages

### 10.7 Architecture Decision Records (ADR) Summary

**ADR-0001: Remove Casino Internal Gateway**
- **Status**: Accepted
- **Decision**: Route `/casino/*` directly to casino-engine via Kong, eliminating internal gateway
- **Rationale**: Reduce latency, simplify architecture, remove unnecessary hop
- **Consequences**: Casino-engine handles internal routing to sub-services
- **Reference**: docs/adr/0001-remove-casino-internal-gateway.md (deleted during cleanup)

**ADR-0002: Adopt GSC as Primary Game Aggregator** (inferred)
- **Status**: Accepted
- **Decision**: Integrate GSC for 30,000+ games instead of individual provider integrations
- **Rationale**: Faster time-to-market, reduced integration complexity, single contract
- **Consequences**: Dependency on GSC availability, seamless wallet callback implementation required

**ADR-0003: Kubernetes Over VM-Based Deployment** (inferred)
- **Status**: Accepted
- **Decision**: Deploy on Azure AKS (Kubernetes) rather than traditional VMs
- **Rationale**: Container orchestration, auto-scaling, rolling updates, resource efficiency
- **Consequences**: Learning curve, operational complexity, monitoring requirements

**ADR-0004: Database-Per-Service Pattern** (inferred)
- **Status**: Accepted
- **Decision**: Each microservice owns its database
- **Rationale**: Service autonomy, independent scaling, technology choice freedom
- **Consequences**: No joins across services, eventual consistency, data duplication

---

## Document Maintenance

**Review Schedule**: Quarterly
**Owners**: Engineering Team
**Last Reviewed**: 2025-11-25
**Next Review**: 2026-02-25

**Update Process**:
1. Submit changes via pull request
2. Technical review by senior engineer
3. Approval by engineering manager
4. Merge to `dev` branch
5. Announce updates in team channel

**Feedback**: Submit issues or suggestions via GitHub Issues or email engineering@nexusgames.xyz

---

**END OF DOCUMENTATION**
