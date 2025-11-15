# NexusGames Platform - Project Instructions

## Table of Contents

1. [Project Overview](#project-overview)
2. [Quick Start Guide](#quick-start-guide)
3. [Architecture Overview](#architecture-overview)
4. [Development Setup](#development-setup)
5. [Microservices (Agents)](#microservices-agents)
6. [Infrastructure & Cloud Setup](#infrastructure--cloud-setup)
7. [Development Workflow](#development-workflow)
8. [Testing](#testing)
9. [CI/CD Pipeline](#cicd-pipeline)
10. [Deployment](#deployment)
11. [Monitoring & Observability](#monitoring--observability)
12. [Security & Compliance](#security--compliance)
13. [Troubleshooting](#troubleshooting)

---

## Project Overview

**NexusGames** is an enterprise-grade iGaming platform designed to support **1M+ concurrent users** with **99.99% uptime SLA**. The platform follows a microservices architecture with 15 specialized agents coordinated through an agent coordination system.

### Key Features

- **Multi-tenant Architecture**: Support for multiple gaming brands
- **30,000+ Games**: Comprehensive casino game aggregation
- **Sports Betting**: Real-time odds and betting markets
- **Payment Processing**: PCI DSS 4.0 compliant payment gateway
- **Bonus Engine**: Advanced promotions and loyalty programs
- **Compliance**: GDPR and regulatory compliance built-in
- **High Availability**: 99.99% uptime with auto-scaling
- **Real-time Analytics**: Business intelligence and player insights

### Technology Stack

**Backend**
- NestJS (Node.js 20+ with TypeScript 5.3+)
- PostgreSQL 15 (High Availability with streaming replication)
- Redis 7 (Sentinel for HA)
- Apache Kafka 7.5 (Event streaming)
- GraphQL (Apollo Federation)

**Frontend**
- React 19 with Vite (Admin Portal)
- Next.js 16 (Operator Dashboard)
- TailwindCSS & Material-UI
- Redux Toolkit & Zustand

**Infrastructure**
- Kubernetes 1.28+
- Istio 1.20+ (Service Mesh)
- HashiCorp Vault 1.15+ (Secrets Management)
- ArgoCD (GitOps)
- Docker

**Monitoring**
- Prometheus + Grafana
- ELK Stack (Elasticsearch, Logstash, Kibana)
- Jaeger (Distributed Tracing)
- OpenTelemetry

---

## Quick Start Guide

### Prerequisites

- **Node.js**: 20.x or higher
- **Docker**: 24.0+ with Docker Compose
- **Git**: Latest version
- **RAM**: 16GB minimum (32GB recommended for full stack)
- **Disk Space**: 50GB minimum

### 1. Clone Repository

```bash
git clone <repository-url> nexusgames
cd nexusgames
```

### 2. Start All Services with Docker Compose

```bash
# Start all development agents and infrastructure
docker-compose -f docker-compose.agents.yml up -d

# View logs
docker-compose -f docker-compose.agents.yml logs -f

# Stop all services
docker-compose -f docker-compose.agents.yml down
```

This starts:
- 10+ microservice agents
- PostgreSQL (multi-database)
- Redis
- Kafka + Zookeeper
- Kafka UI (http://localhost:8080)
- Coordinator Dashboard (http://localhost:9000)

### 3. Access Services

| Service | URL | Purpose |
|---------|-----|---------|
| **API Gateway** | http://localhost:3000 | Unified API entry point |
| **GraphQL Federation** | http://localhost:4000/graphql | Federated GraphQL API |
| **Kong Gateway** | http://localhost:8000 | Infrastructure gateway |
| GamMatrix Core | http://localhost:8001 | Player accounts |
| Casino Engine | http://localhost:8002 | Game aggregation |
| Odds Matrix | http://localhost:8003 | Sports betting |
| Bonus Engine | http://localhost:8004 | Promotions |
| Money Matrix | http://localhost:8005 | Payments |
| Partner Matrix | http://localhost:8006 | Affiliates |
| Data Hub | http://localhost:8007 | Analytics |
| Compliance Engine | http://localhost:8008 | Regulatory |
| Analytics Platform | http://localhost:8009 | BI |
| White Label Engine | http://localhost:8010 | Multi-brand |
| Kafka UI | http://localhost:8080 | Message monitoring |
| Coordinator | http://localhost:9000 | Agent coordination |

---

## Architecture Overview

### System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     CloudFlare CDN                          │
│              (DDoS Protection, WAF, Edge Cache)             │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│              API Gateway (Hybrid Architecture)              │
├─────────────────────────────────────────────────────────────┤
│  Kong (8000)          │  Node.js (3000)  │  GraphQL (4000) │
│  - Infrastructure     │  - Business      │  - Federation   │
│  - Rate Limiting      │  - Orchestration │  - Schema       │
│  - Plugins            │  - Custom Logic  │    Stitching    │
└─────────────────────────────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│  GamMatrix  │    │   Casino    │    │    Odds     │
│    Core     │    │   Engine    │    │   Matrix    │
│  (Player)   │    │   (Games)   │    │  (Sports)   │
│   :8001     │    │   :8002     │    │   :8003     │
└─────────────┘    └─────────────┘    └─────────────┘
        │                   │                   │
        └───────────────────┼───────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────┐
│              Event Bus (Apache Kafka + Zookeeper)           │
│                    (Event-Driven Communication)              │
└─────────────────────────────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│   Bonus     │    │    Money    │    │   Partner   │
│   Engine    │    │   Matrix    │    │   Matrix    │
│ (Promos)    │    │ (Payments)  │    │(Affiliates) │
│   :8004     │    │   :8005     │    │   :8006     │
└─────────────┘    └─────────────┘    └─────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│  Data Hub   │    │ Compliance  │    │ Analytics   │
│   (ETL)     │    │   Engine    │    │  Platform   │
│   :8007     │    │   :8008     │    │   :8009     │
└─────────────┘    └─────────────┘    └─────────────┘
```

**Key Components**:
1. **CloudFlare CDN**: Edge caching, DDoS protection, WAF
2. **API Gateway**: Three-tier gateway (Kong + Node.js + GraphQL)
3. **Core Services**: 10 microservice agents
4. **Event Bus**: Kafka for asynchronous communication
5. **Data Stores**: PostgreSQL, Redis, MinIO (S3)

### Database Architecture

**PostgreSQL High Availability Setup**:
- 1 Primary (read-write)
- 3 Read Replicas
- PgBouncer connection pooling (10,000 connections)
- Streaming replication
- Daily automated backups (S3)

**Databases**:
- `gammatrix`: Player accounts, sessions, KYC
- `casino`: Game catalog, providers, sessions
- `odds`: Sports betting, markets, odds
- `bonus`: Campaigns, rewards, wagering
- `money`: Transactions, wallets, payments
- `partner`: Affiliates, commissions, tracking
- `datahub`: ETL, data warehouse
- `compliance`: Audit logs, GDPR, regulations
- `analytics`: BI, reporting, dashboards
- `whitelabel`: Multi-tenant brands

---

## Development Setup

### Option 1: Docker Compose (Recommended for Full Stack)

```bash
# Start all services
docker-compose -f docker-compose.agents.yml up -d

# View specific service logs
docker-compose logs -f agent-gammatrix

# Rebuild specific service
docker-compose up -d --build agent-gammatrix
```

### Option 2: Local Development (Single Service)

#### GamMatrix Core Example

```bash
cd agents/gammatrix-core

# Install dependencies
npm install

# Setup environment
cp .env.example .env
# Edit .env with your configuration

# Ensure PostgreSQL, Redis, Kafka are running
# (Use docker-compose for infrastructure only)

# Run migrations
npm run migration:run

# Start development server (hot reload)
npm run start:dev

# Run tests
npm run test

# Build for production
npm run build
```

#### Casino Engine Example

```bash
cd agents/casino-engine

# Install all workspace dependencies
npm install

# Start infrastructure
docker-compose up -d postgres redis minio

# Run database migrations
npm run migrate

# Seed sample game data
npm run seed

# Start all microservices in dev mode
npm run dev

# Or start specific service
npm run dev --filter=game-catalog
```

### Environment Variables

Each agent requires environment configuration. See `.env.example` in each agent directory.

**Common Variables**:
```bash
# Application
NODE_ENV=development
AGENT_NAME=gammatrix-core
AGENT_ID=gammatrix
API_PORT=8001

# Database
DATABASE_URL=postgresql://user:pass@localhost:5432/dbname
DATABASE_POOL_MIN=2
DATABASE_POOL_MAX=10

# Redis
REDIS_URL=redis://localhost:6379
REDIS_TTL=300

# Kafka
KAFKA_BROKERS=localhost:9092
KAFKA_CLIENT_ID=gammatrix
KAFKA_GROUP_ID=gammatrix-group

# Authentication
JWT_SECRET=your-secret-key
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# API Gateway
API_GATEWAY_URL=http://localhost:3000
GRAPHQL_FEDERATION_ENDPOINT=http://localhost:4000
```

---

## Microservices (Agents)

### 1. API Gateway (Ports 3000, 4000, 8000)

**Purpose**: Unified API entry point and gateway management layer

**Architecture**: Dual-gateway hybrid approach
- **Node.js Gateway** (Port 3000): Custom business logic, service orchestration
- **GraphQL Federation Gateway** (Port 4000): Apollo Federation for GraphQL services
- **Kong Gateway** (Port 8000): Infrastructure-level routing, plugins, rate limiting

**Features**:
- **Dynamic Routing**: Service discovery, load balancing, failover
- **Authentication/Authorization**: OAuth 2.0, JWT validation, RBAC, multi-tenant isolation
- **Rate Limiting**: Global, per-client, and per-endpoint rate limiting with Redis
- **Request/Response Transformation**: Header manipulation, body transformation, compression
- **GraphQL Federation**: Stitches multiple GraphQL services (Analytics, Casino, Bonus, Money)
- **Protocol Translation**: REST, GraphQL, and gRPC support
- **Distributed Tracing**: Jaeger integration
- **Metrics Collection**: Prometheus metrics
- **API Documentation**: Swagger UI for REST, GraphQL Playground for GraphQL
- **Circuit Breaker**: Automatic failover for downstream services
- **Caching**: Redis-based response caching

**Tech Stack**:
- Express.js (Node.js)
- Apollo Gateway (GraphQL Federation)
- Kong (API Gateway)
- Redis (Rate limiting & caching)
- Jaeger (Distributed tracing)
- Prometheus (Metrics)

**Development**:
```bash
cd agents/api-gateway

# Install dependencies
npm install

# Setup environment
cp .env.example .env

# Start infrastructure (Kong, Redis, Jaeger, Prometheus)
npm run kong:start

# Configure Kong Gateway
npm run kong:configure

# Start Node.js Gateway (Port 3000)
npm run dev

# Start GraphQL Federation Gateway (Port 4000)
npm run graphql:start
```

**Key Endpoints**:
```
# Health & Monitoring
GET    /health                      - Health check
GET    /ready                       - Readiness check
GET    /metrics                     - Prometheus metrics

# API Routes (Protected)
GET    /api/version                 - API version
ALL    /api/proxy/:service/*        - Proxy to downstream service

# Admin Routes (Admin role required)
GET    /api/admin/services          - List Kong services
POST   /api/admin/services          - Create Kong service
GET    /api/admin/routes            - List Kong routes
POST   /api/admin/routes            - Create Kong route
POST   /api/admin/cache/flush       - Flush Redis cache

# GraphQL Federation
POST   http://localhost:4000/graphql - Federated GraphQL endpoint
```

**GraphQL Federated Services**:
- Analytics Service (`/analytics/graphql`)
- Casino Service (`/casino/graphql`)
- Bonus Service (`/bonus/graphql`)
- Money Service (`/money/graphql`)

**Rate Limiting Configuration**:
```env
RATE_LIMIT_WINDOW_MS=60000      # 1 minute window
RATE_LIMIT_MAX_REQUESTS=100     # 100 requests per minute
RATE_LIMIT_BURST_SIZE=120       # Allow bursts up to 120
```

**Security**:
- JWT token validation for all API requests
- API key authentication support
- CORS with configurable origins
- Helmet security headers
- Request/response validation

**Monitoring**:
- Prometheus: http://localhost:9090
- Jaeger UI: http://localhost:16686
- Kong Admin API: http://localhost:8001

---

### 2. GamMatrix Core (Port 8001)

**Purpose**: Player account management and authentication

**Features**:
- Player registration & authentication (JWT + Passport)
- Multi-tenant player accounts
- Multi-currency wallet management
- Session tracking with geo-location
- KYC/AML verification workflow
- Audit logging
- Responsible gambling limits

**Tech Stack**: NestJS, TypeORM, PostgreSQL, GraphQL, Redis

**API Documentation**:
- REST: http://localhost:8001/api/docs (Swagger)
- GraphQL: http://localhost:8001/graphql

**Key Endpoints**:
```
POST   /auth/register      - Register new player
POST   /auth/login         - Login
POST   /auth/refresh       - Refresh token
GET    /players/:id        - Get player details
PUT    /players/:id        - Update player
GET    /wallets/:id        - Get wallet balance
POST   /wallets/:id/reserve - Reserve funds
```

**Database Schema**:
- `players`: Player accounts
- `wallets`: Multi-currency wallets
- `transactions`: Transaction history
- `sessions`: Active sessions
- `audit_logs`: Audit trail
- `kyc_documents`: KYC verification

### 3. Casino Engine (Port 8002)

**Purpose**: Game aggregation platform (30,000+ games)

**Architecture**: Turborepo monorepo with microservices

**Services**:
1. **game-catalog** (Port 3001): Game database, search, recommendations
2. **provider-integration** (Port 3002): Provider adapters, wallet protocols
3. **lobby-service** (Port 3003): Dynamic lobby builder, personalization
4. **session-service** (Port 3004): Game launching, session management
5. **free-rounds** (Port 3005): Free spins allocation, wagering tracking
6. **content-service** (Port 3006): Asset management, CDN delivery
7. **api-gateway** (Port 3000): Unified API endpoint

**Supported Providers**:
- Evolution Gaming
- Pragmatic Play
- NetEnt
- Play'n GO
- Push Gaming
- Hacksaw Gaming
- 100+ more

**Features**:
- AI-powered game recommendations
- Seamless & transfer wallet protocols
- Multi-language support
- Geo-blocking
- Circuit breaker & fallback patterns

### 4. Odds Matrix (Port 8003)

**Purpose**: Sports betting and odds management

**Features**:
- Real-time odds aggregation
- Multiple betting markets
- Live betting support
- Odds comparison
- Market management

### 5. Bonus Engine (Port 8004)

**Purpose**: Promotions and bonus campaigns

**Features**:
- Campaign management
- Welcome bonuses
- Reload bonuses
- Free spins allocation
- Cashback programs
- VIP loyalty programs
- Wagering requirement tracking
- Automatic bonus crediting

### 6. Money Matrix (Port 8005)

**Purpose**: Payment processing and wallet operations

**Features**:
- Multi-currency support
- Payment gateway integrations
- Deposit processing
- Withdrawal management
- Transaction history
- PCI DSS 4.0 compliance
- Fraud detection
- AML transaction monitoring

**Security**:
- AES-256-GCM encryption (Vault Transit)
- Column-level database encryption
- PCI DSS network segmentation

### 7. Partner Matrix (Port 8006)

**Purpose**: Affiliate and partner management

**Features**:
- Partner registration
- Commission tracking
- Multi-tier affiliate programs
- Custom tracking links
- Real-time reporting
- Automated commission payments
- Fraud detection

**Tech Stack**: NestJS, Prisma ORM, PostgreSQL

### 8. Data Hub (Port 8007)

**Purpose**: Data aggregation and ETL pipelines

**Features**:
- Data extraction from all agents
- Transformation and normalization
- Schema management
- Data warehouse integration
- Real-time data streaming
- Batch processing

### 9. Compliance Engine (Port 8008)

**Purpose**: Regulatory compliance and data protection

**Features**:
- GDPR compliance (all 7 data subject rights)
- Audit trail management
- Consent management
- Data retention policies
- Right to erasure
- Data portability
- Regulatory reporting

**Compliance Standards**:
- GDPR (EU)
- PCI DSS 4.0
- Gaming regulations (UK, Malta, Curacao)

### 10. Analytics Platform (Port 8009)

**Purpose**: Business intelligence and reporting

**Features**:
- Real-time KPI tracking
- Player behavior analytics
- Revenue reporting
- Churn prediction
- Cohort analysis
- Custom dashboards
- Data export

### 11. White Label Engine (Port 8010)

**Purpose**: Multi-brand management

**Features**:
- Tenant isolation
- Brand customization
- Custom domains
- Theme management
- Localization
- Brand-specific configurations

### Frontend Applications

#### Admin Portal

**Purpose**: Administrative management interface

**Tech Stack**: React 19, Vite, Material-UI, Redux Toolkit

**Features**:
- User management
- Platform configuration
- Content management
- Reporting tools
- System monitoring

**Development**:
```bash
cd agents/admin-portal
npm install
npm run dev        # http://localhost:5173
npm run build
```

#### Operator Dashboard

**Purpose**: Business operations monitoring

**Tech Stack**: Next.js 16, React 19, TailwindCSS, Tremor Charts

**Features**:
- Real-time metrics (Socket.IO)
- Revenue tracking
- Player analytics
- Transaction monitoring
- Alert management

**Development**:
```bash
cd agents/operator-dashboard
npm install
npm run dev        # http://localhost:3000
npm run build
```

#### Player Portal

**Purpose**: Player-facing web application

**Tech Stack**: Turborepo monorepo

**Features**:
- Game lobby
- Account management
- Deposit/withdrawal
- Bonus overview
- Transaction history

---

## Infrastructure & Cloud Setup

### Kubernetes Deployment

**Namespaces**:
- `prod`: Production workloads
- `staging`: Staging environment
- `dev`: Development environment
- `monitoring`: Prometheus, Grafana
- `logging`: ELK stack
- `security`: Vault, cert-manager
- `data`: Databases
- `messaging`: Kafka

**Storage Classes**:
- `fast-ssd`: AWS gp3 (general purpose)
- `ultra-ssd`: AWS io2 (high IOPS)
- `standard-hdd`: AWS st1 (throughput optimized)

**Key Resources**:
```bash
# Apply all infrastructure
kubectl apply -f infrastructure/kubernetes/

# Check namespace resources
kubectl get all -n prod

# View logs
kubectl logs -f deployment/gammatrix-core -n prod

# Scale deployment
kubectl scale deployment/gammatrix-core --replicas=5 -n prod
```

### Istio Service Mesh

**Features**:
- mTLS between services
- Traffic management
- Circuit breaking
- Request routing
- Load balancing
- Observability

**Installation**:
See `infrastructure/istio/ISTIO_INSTALLATION.md`

### HashiCorp Vault

**Purpose**: Secrets management and encryption

**Features**:
- KV v2 secret storage
- Dynamic database credentials
- Transit encryption engine
- PKI certificate generation
- Automatic secret rotation

**Setup**:
See `infrastructure/vault/VAULT_CSI_SETUP.md`

**Usage Example**:
```bash
# Read secret
vault kv get secret/gammatrix/database

# Write secret
vault kv put secret/gammatrix/database \
  username=gammatrix \
  password=secret123

# Generate dynamic DB credentials
vault read database/creds/gammatrix-role
```

### CloudFlare Integration

**Features**:
- DDoS protection
- WAF (Web Application Firewall)
- CDN edge caching
- SSL/TLS termination
- Rate limiting

**Setup**:
See `infrastructure/cloudflare/CLOUDFLARE_SETUP.md`

### Monitoring Stack

#### Prometheus + Grafana

**Metrics Collection**:
- Application metrics (custom + OpenTelemetry)
- System metrics (node exporter)
- Database metrics (postgres exporter)
- Cache metrics (redis exporter)
- Kafka metrics

**Pre-built Dashboards**:
- System Overview
- Application Performance
- Database Performance
- Kafka Metrics
- Business KPIs

**Access**:
```bash
# Port-forward Grafana
kubectl port-forward -n monitoring svc/grafana 3000:3000

# Access: http://localhost:3000
# Default credentials: admin/admin
```

#### ELK Stack (Logging)

**Components**:
- **Elasticsearch**: 3-node cluster
- **Logstash**: Log aggregation
- **Kibana**: Visualization
- **Filebeat**: Log shipping (DaemonSet)

**Log Lifecycle**:
- Hot tier: 1 day
- Warm tier: 7 days
- Delete: 30 days

**Access**:
```bash
# Port-forward Kibana
kubectl port-forward -n logging svc/kibana 5601:5601

# Access: http://localhost:5601
```

#### Jaeger (Distributed Tracing)

**Features**:
- Request tracing across services
- Performance bottleneck identification
- Dependency analysis
- Adaptive sampling

**Access**:
```bash
# Port-forward Jaeger UI
kubectl port-forward -n monitoring svc/jaeger-query 16686:16686

# Access: http://localhost:16686
```

---

## Development Workflow

### Git Workflow

**Branches**:
- `main`: Production-ready code
- `develop`: Development integration branch
- `feature/*`: Feature branches
- `hotfix/*`: Emergency fixes

**Workflow**:
```bash
# Create feature branch
git checkout -b feature/new-payment-method develop

# Make changes and commit
git add .
git commit -m "feat(money): add Stripe payment integration"

# Push to remote
git push origin feature/new-payment-method

# Create pull request to develop
# After approval and CI passes, merge to develop

# For production release
git checkout main
git merge develop
git tag v1.2.0
git push origin main --tags
```

### Commit Message Convention

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

<body>

<footer>
```

**Types**:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation
- `style`: Code style changes
- `refactor`: Code refactoring
- `perf`: Performance improvement
- `test`: Test changes
- `chore`: Build/tool changes

**Examples**:
```
feat(gammatrix): add multi-factor authentication

fix(casino): resolve game loading timeout issue

docs(readme): update installation instructions

refactor(bonus): improve campaign calculation logic
```

### Code Review Process

1. Create pull request with descriptive title
2. Fill out PR template with:
   - Summary of changes
   - Testing performed
   - Screenshots (if UI changes)
3. Request review from team members
4. Address feedback
5. Ensure CI passes (all tests, linting, security scans)
6. Merge after approval

### Development Best Practices

**TypeScript**:
- Use strict mode
- Define interfaces for all data structures
- Avoid `any` type
- Use TypeScript decorators (NestJS)

**Database**:
- Always use migrations (never modify schema directly)
- Use transactions for multi-step operations
- Index frequently queried columns
- Use prepared statements (TypeORM handles this)

**Security**:
- Never commit secrets (.env files)
- Validate all user inputs
- Sanitize outputs (prevent XSS)
- Use parameterized queries (prevent SQL injection)
- Implement rate limiting
- Use HTTPS in production

**Testing**:
- Write unit tests for business logic (80%+ coverage)
- Write integration tests for APIs
- Test error scenarios
- Mock external dependencies

**Performance**:
- Use Redis caching for frequently accessed data
- Implement pagination for list endpoints
- Use database indexes
- Optimize N+1 query problems
- Use connection pooling

---

## Testing

### Unit Tests

**Framework**: Jest

**Run Tests**:
```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:cov

# Run specific test file
npm test -- player.service.spec.ts
```

**Example Test**:
```typescript
// player.service.spec.ts
describe('PlayerService', () => {
  let service: PlayerService;
  let repository: Repository<Player>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        PlayerService,
        {
          provide: getRepositoryToken(Player),
          useClass: Repository,
        },
      ],
    }).compile();

    service = module.get<PlayerService>(PlayerService);
    repository = module.get<Repository<Player>>(getRepositoryToken(Player));
  });

  it('should create a player', async () => {
    const playerDto = { username: 'test', email: 'test@example.com' };
    jest.spyOn(repository, 'save').mockResolvedValue(playerDto as Player);

    const result = await service.create(playerDto);
    expect(result.username).toBe('test');
  });
});
```

### Integration Tests

**Run E2E Tests**:
```bash
# Run E2E tests
npm run test:e2e

# Run with specific config
npm run test:e2e -- --config=jest-e2e.json
```

**Example E2E Test**:
```typescript
// auth.e2e-spec.ts
describe('AuthController (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/auth/register (POST)', () => {
    return request(app.getHttpServer())
      .post('/auth/register')
      .send({ username: 'test', email: 'test@example.com', password: 'pass123' })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });
});
```

### Load Testing

**Tools**: k6, Apache JMeter

**Example k6 Script**:
```javascript
// load-test.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 100, // 100 virtual users
  duration: '5m',
};

export default function () {
  const res = http.get('http://localhost:8001/players/1');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}
```

**Run**:
```bash
k6 run load-test.js
```

---

## CI/CD Pipeline

### Continuous Integration

**Workflow**: `.github/workflows/ci.yml`

**Triggers**:
- Push to `develop` or `main`
- Pull requests

**Steps**:
1. **Checkout code**
2. **Setup Node.js 20**
3. **Install dependencies**
4. **Linting** (ESLint + Prettier)
5. **Type checking** (TypeScript)
6. **Unit tests** (Jest)
7. **Integration tests** (with PostgreSQL + Redis)
8. **Code coverage** (Codecov)
9. **Security scanning**:
   - npm audit (vulnerabilities)
   - Trivy (container scanning)
   - TruffleHog (secret detection)
10. **Docker build & scan**
11. **SonarQube analysis**
12. **Helm chart validation**

**Run Locally**:
```bash
# Lint code
npm run lint

# Fix linting issues
npm run lint:fix

# Format code
npm run format

# Type check
npm run type-check
```

### Continuous Deployment

**Workflow**: `.github/workflows/cd.yml`

**Triggers**:
- Tag push (`v*`)
- Manual workflow dispatch

**Deployment Environments**:

1. **Development** (Auto-deploy from `develop`)
   - Deployment: Rolling update
   - Health check: 30s
   - Auto-rollback: On failure

2. **Staging** (ArgoCD GitOps)
   - Deployment: Canary (10% → 50% → 100%)
   - Smoke tests: Automated
   - Manual approval: Required for production

3. **Production** (Blue-Green)
   - Deployment: Blue-green switch
   - Health monitoring: 10 minutes
   - Rollback: Automatic on failure
   - Notifications: Slack + Email

**Deployment Steps**:
1. **Build**:
   - Multi-architecture images (amd64, arm64)
   - Semantic versioning
   - Image signing (Cosign)
2. **Push to GHCR** (GitHub Container Registry)
3. **Deploy to environment**
4. **Run smoke tests**
5. **Monitor health checks**
6. **Notify team** (Slack)

**Manual Deployment**:
```bash
# Build Docker image
docker build -t nexusgames/gammatrix:v1.0.0 ./agents/gammatrix-core

# Push to registry
docker push nexusgames/gammatrix:v1.0.0

# Deploy to Kubernetes
kubectl set image deployment/gammatrix-core \
  gammatrix=nexusgames/gammatrix:v1.0.0 -n prod

# Monitor rollout
kubectl rollout status deployment/gammatrix-core -n prod

# Rollback if needed
kubectl rollout undo deployment/gammatrix-core -n prod
```

---

## Deployment

### Deployment Strategies

#### 1. Rolling Update (Development)

**Description**: Gradually replace old pods with new ones

**Configuration**:
```yaml
spec:
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
```

**Deploy**:
```bash
kubectl apply -f deployment.yaml
kubectl rollout status deployment/gammatrix-core
```

#### 2. Canary Deployment (Staging)

**Description**: Route small percentage of traffic to new version

**Using Istio**:
```yaml
apiVersion: networking.istio.io/v1beta1
kind: VirtualService
metadata:
  name: gammatrix-canary
spec:
  hosts:
  - gammatrix-core
  http:
  - match:
    - headers:
        canary:
          exact: "true"
    route:
    - destination:
        host: gammatrix-core
        subset: v2
      weight: 10
  - route:
    - destination:
        host: gammatrix-core
        subset: v1
      weight: 90
```

**Gradual Rollout**:
- 10% traffic → Monitor 1 hour
- 50% traffic → Monitor 2 hours
- 100% traffic → Full deployment

#### 3. Blue-Green Deployment (Production)

**Description**: Run two identical environments, switch traffic instantly

**Steps**:
```bash
# Deploy green version
kubectl apply -f deployment-green.yaml

# Wait for health checks
kubectl wait --for=condition=ready pod -l version=green

# Switch traffic (update service selector)
kubectl patch service gammatrix-core -p '{"spec":{"selector":{"version":"green"}}}'

# Monitor for 10 minutes
# If issues, rollback:
kubectl patch service gammatrix-core -p '{"spec":{"selector":{"version":"blue"}}}'

# Cleanup old blue deployment
kubectl delete deployment gammatrix-core-blue
```

### ArgoCD GitOps Deployment

**Repository Structure**:
```
infrastructure/
├── kubernetes/
│   ├── base/           # Base configurations
│   ├── overlays/
│   │   ├── dev/        # Development overrides
│   │   ├── staging/    # Staging overrides
│   │   └── prod/       # Production overrides
```

**ArgoCD Application**:
```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: nexusgames-prod
spec:
  project: default
  source:
    repoURL: https://github.com/your-org/nexusgames
    targetRevision: main
    path: infrastructure/kubernetes/overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: prod
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
```

**Deploy via Git**:
```bash
# Make changes to Kubernetes manifests
git add infrastructure/kubernetes/overlays/prod/
git commit -m "feat: update gammatrix to v1.2.0"
git push

# ArgoCD automatically detects and applies changes
# Monitor in ArgoCD UI
```

### Helm Deployment

**Install Chart**:
```bash
# Add Helm repo (if using chart repository)
helm repo add nexusgames https://charts.nexusgames.com
helm repo update

# Install/Upgrade release
helm upgrade --install gammatrix-core nexusgames/nexusgames-service \
  --namespace prod \
  --values values-prod.yaml \
  --set image.tag=v1.2.0

# List releases
helm list -n prod

# Rollback
helm rollback gammatrix-core -n prod
```

**Custom Values** (`values-prod.yaml`):
```yaml
replicaCount: 5

image:
  repository: ghcr.io/nexusgames/gammatrix-core
  tag: v1.2.0

resources:
  requests:
    memory: "512Mi"
    cpu: "500m"
  limits:
    memory: "1Gi"
    cpu: "1000m"

autoscaling:
  enabled: true
  minReplicas: 5
  maxReplicas: 50
  targetCPUUtilizationPercentage: 70

env:
  - name: DATABASE_URL
    valueFrom:
      secretKeyRef:
        name: gammatrix-secrets
        key: database-url
```

---

## Monitoring & Observability

### Metrics (Prometheus)

**Custom Application Metrics**:

```typescript
// metrics.service.ts
import { Counter, Histogram, Gauge } from 'prom-client';

export class MetricsService {
  private readonly loginCounter = new Counter({
    name: 'gammatrix_login_total',
    help: 'Total number of login attempts',
    labelNames: ['status'],
  });

  private readonly requestDuration = new Histogram({
    name: 'gammatrix_request_duration_seconds',
    help: 'Request duration in seconds',
    labelNames: ['method', 'route', 'status'],
  });

  private readonly activeUsers = new Gauge({
    name: 'gammatrix_active_users',
    help: 'Number of active users',
  });

  recordLogin(success: boolean) {
    this.loginCounter.inc({ status: success ? 'success' : 'failure' });
  }

  recordRequest(method: string, route: string, status: number, duration: number) {
    this.requestDuration.observe({ method, route, status }, duration);
  }

  setActiveUsers(count: number) {
    this.activeUsers.set(count);
  }
}
```

**Expose Metrics Endpoint**:
```typescript
// main.ts
import { register } from 'prom-client';

app.get('/metrics', (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(register.metrics());
});
```

### Logging Best Practices

**Structured Logging**:
```typescript
import { Logger } from '@nestjs/common';

export class PlayerService {
  private readonly logger = new Logger(PlayerService.name);

  async createPlayer(dto: CreatePlayerDto) {
    this.logger.log({
      message: 'Creating player',
      username: dto.username,
      email: dto.email,
      timestamp: new Date().toISOString(),
    });

    try {
      const player = await this.repository.save(dto);
      this.logger.log({
        message: 'Player created successfully',
        playerId: player.id,
        username: player.username,
      });
      return player;
    } catch (error) {
      this.logger.error({
        message: 'Failed to create player',
        error: error.message,
        stack: error.stack,
        username: dto.username,
      });
      throw error;
    }
  }
}
```

**Log Levels**:
- `error`: Errors and exceptions
- `warn`: Warning conditions
- `log`: General information
- `debug`: Debug information
- `verbose`: Detailed information

### Alerting Rules

**Prometheus AlertManager Rules**:
```yaml
groups:
  - name: gammatrix_alerts
    rules:
      - alert: HighErrorRate
        expr: rate(gammatrix_request_total{status="500"}[5m]) > 0.05
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "High error rate detected"
          description: "Error rate is {{ $value }}% over the last 5 minutes"

      - alert: HighMemoryUsage
        expr: container_memory_usage_bytes{pod=~"gammatrix-.*"} / container_spec_memory_limit_bytes > 0.9
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "High memory usage"
          description: "Memory usage is {{ $value }}%"

      - alert: DatabaseConnectionPoolExhausted
        expr: gammatrix_db_pool_active_connections / gammatrix_db_pool_max_connections > 0.9
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: "Database connection pool nearly exhausted"
```

**Notification Channels**:
- Slack: `#alerts-prod`
- Email: `ops-team@nexusgames.com`
- PagerDuty: Critical alerts only

### Distributed Tracing

**Instrument Code with OpenTelemetry**:
```typescript
import { trace } from '@opentelemetry/api';

export class GameService {
  async launchGame(playerId: string, gameId: string) {
    const tracer = trace.getTracer('casino-engine');
    const span = tracer.startSpan('launchGame');

    try {
      span.setAttribute('player.id', playerId);
      span.setAttribute('game.id', gameId);

      // Validate player
      const player = await this.validatePlayer(playerId);
      span.addEvent('player_validated');

      // Get game URL
      const gameUrl = await this.providerService.getGameUrl(gameId);
      span.addEvent('game_url_generated');

      return gameUrl;
    } catch (error) {
      span.recordException(error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  }
}
```

---

## Security & Compliance

### Security Best Practices

**1. Authentication**:
- JWT tokens with short expiry (15 minutes)
- Refresh tokens with rotation
- Multi-factor authentication (MFA) support
- Password strength requirements (bcrypt with salt rounds ≥ 10)

**2. Authorization**:
- Role-based access control (RBAC)
- Tenant isolation (multi-tenancy)
- Permission-based endpoints
- API key authentication for service-to-service

**3. Network Security**:
- TLS 1.3 for external traffic
- mTLS (mutual TLS) for internal service communication (Istio)
- Network policies (default deny-all, explicit allow)
- WAF (ModSecurity + CloudFlare)

**4. Data Protection**:
- Encryption at rest (AES-256-GCM via Vault Transit)
- Encryption in transit (TLS/mTLS)
- Column-level encryption for PII
- Backup encryption (S3 SSE-KMS)

**5. Secrets Management**:
- HashiCorp Vault for all secrets
- No hardcoded secrets in code
- Dynamic database credentials (short TTL)
- Automatic secret rotation

**6. Container Security**:
- Non-root users
- Read-only root filesystem
- No privileged containers
- Image scanning (Trivy)
- Image signing (Cosign)
- Minimal base images (Alpine)

### GDPR Compliance

**Implementation**: See `infrastructure/compliance/gdpr/GDPR_IMPLEMENTATION.md`

**Data Subject Rights**:

1. **Right to Access**: Export player data
```bash
GET /api/compliance/data-subject/:playerId/export
```

2. **Right to Rectification**: Update player information
```bash
PUT /api/players/:id
```

3. **Right to Erasure** (Right to be Forgotten):
```bash
DELETE /api/compliance/data-subject/:playerId/erase
```

4. **Right to Data Portability**: Export in JSON/CSV format
```bash
GET /api/compliance/data-subject/:playerId/export?format=json
```

5. **Right to Restrict Processing**: Suspend account
```bash
PUT /api/players/:id/suspend
```

6. **Right to Object**: Opt-out of marketing
```bash
PUT /api/players/:id/marketing-consent?consent=false
```

7. **Automated Decision-Making**: Manual review for fraud detection

**Consent Management**:
- Explicit consent for data processing
- Granular consent (marketing, analytics, profiling)
- Consent audit trail
- Easy withdrawal of consent

### PCI DSS Compliance

**Implementation**: See `infrastructure/compliance/pci-dss/PCI_DSS_IMPLEMENTATION.md`

**Requirements Implemented**:

1. **Network Segmentation**: Cardholder Data Environment (CDE) isolation
2. **Encryption**: AES-256 for cardholder data
3. **Access Control**: Least privilege, MFA for admin access
4. **Monitoring**: Real-time transaction monitoring, audit logs
5. **Vulnerability Management**: Regular scanning, patching
6. **Secure Development**: SAST/DAST, code review
7. **Physical Security**: Cloud provider compliance
8. **Incident Response**: 24/7 monitoring, incident playbooks
9. **Regular Testing**: Penetration testing, vulnerability assessments
10. **Compliance Program**: Policies, training, risk assessments

**Payment Data Handling**:
- Never store CVV/CVC
- Tokenization for card numbers
- Encrypted storage (Vault Transit)
- PCI DSS certified payment gateways

### Audit Logging

**What to Log**:
- Authentication events (login, logout, failed attempts)
- Authorization failures
- Admin actions
- Financial transactions
- Data access (PII, sensitive data)
- Configuration changes
- Security events

**Log Retention**:
- Audit logs: 3 years (compliance requirement)
- Transaction logs: 2 years
- Access logs: 1 year
- Debug logs: 30 days

**Example Audit Log**:
```typescript
{
  "timestamp": "2025-11-15T10:30:45.123Z",
  "event": "player.login",
  "actor": {
    "id": "player-12345",
    "username": "john.doe",
    "ip": "192.168.1.100",
    "userAgent": "Mozilla/5.0..."
  },
  "action": "LOGIN_SUCCESS",
  "resource": {
    "type": "player_account",
    "id": "player-12345"
  },
  "metadata": {
    "location": "US",
    "device": "mobile"
  }
}
```

---

## Troubleshooting

### Common Issues

#### 1. Database Connection Issues

**Symptom**: `Error: connect ECONNREFUSED`

**Solutions**:
```bash
# Check if PostgreSQL is running
docker ps | grep postgres

# Check connection from app
psql -h localhost -U postgres -d gammatrix

# Verify DATABASE_URL in .env
echo $DATABASE_URL

# Check PgBouncer pool
kubectl exec -it pgbouncer-0 -- psql -h localhost -p 6432 -U postgres -c "SHOW POOLS;"
```

#### 2. Redis Connection Timeout

**Symptom**: `Error: Redis connection timeout`

**Solutions**:
```bash
# Check Redis is running
docker ps | grep redis

# Test connection
redis-cli -h localhost ping

# Check Sentinel status (production)
kubectl exec -it redis-sentinel-0 -- redis-cli SENTINEL masters

# Clear cache if corrupted
redis-cli FLUSHALL
```

#### 3. Kafka Message Not Consumed

**Symptom**: Events published but not consumed

**Solutions**:
```bash
# Check Kafka topics
kubectl exec -it kafka-0 -- kafka-topics --list --bootstrap-server localhost:9092

# Check consumer groups
kubectl exec -it kafka-0 -- kafka-consumer-groups --bootstrap-server localhost:9092 --list

# Check consumer lag
kubectl exec -it kafka-0 -- kafka-consumer-groups \
  --bootstrap-server localhost:9092 \
  --group gammatrix-group \
  --describe

# Consume messages manually (debug)
kubectl exec -it kafka-0 -- kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic game.events \
  --from-beginning
```

#### 4. High Memory Usage

**Symptom**: Pods restarting due to OOM

**Solutions**:
```bash
# Check memory usage
kubectl top pods -n prod

# Increase memory limits
kubectl set resources deployment/gammatrix-core \
  --limits=memory=2Gi \
  --requests=memory=1Gi

# Check for memory leaks
# Enable heap snapshot
node --inspect --max-old-space-size=2048 dist/main.js

# Analyze heap dump
node --inspect-brk dist/main.js
# Use Chrome DevTools: chrome://inspect
```

#### 5. GraphQL Federation Errors

**Symptom**: `Cannot query field on type`

**Solutions**:
```bash
# Regenerate federated schema
npm run generate:schema

# Check subgraph health
curl http://localhost:8001/graphql -d '{"query": "{_service{sdl}}"}'

# Restart API Gateway
kubectl rollout restart deployment/api-gateway

# Validate schema compatibility
rover subgraph check nexusgames@prod --schema=./schema.graphql
```

#### 6. Build Failures in Docker

**Symptom**: Docker build fails with dependency errors

**Solutions**:
```bash
# Clear Docker build cache
docker builder prune -a

# Build with no cache
docker build --no-cache -t nexusgames/gammatrix:test .

# Check Node.js version
node --version  # Should be 20.x

# Clear npm cache
npm cache clean --force
rm -rf node_modules package-lock.json
npm install
```

#### 7. Kubernetes Pods Not Starting

**Symptom**: Pods in `CrashLoopBackOff`

**Solutions**:
```bash
# Check pod logs
kubectl logs -f pod-name -n prod

# Check previous logs (if restarted)
kubectl logs -f pod-name -n prod --previous

# Describe pod for events
kubectl describe pod pod-name -n prod

# Check resource limits
kubectl describe node

# Check for ImagePullBackOff
kubectl get pods -n prod | grep ImagePullBackOff
kubectl describe pod pod-name -n prod  # Check image registry access
```

### Performance Optimization

**Slow API Responses**:

1. **Enable Query Logging**:
```typescript
// ormconfig.ts
{
  logging: ['query', 'error', 'slow'],
  maxQueryExecutionTime: 1000, // Log queries > 1s
}
```

2. **Add Database Indexes**:
```typescript
// migration: add-player-email-index.ts
await queryRunner.createIndex('players',
  new TableIndex({
    name: 'IDX_PLAYER_EMAIL',
    columnNames: ['email'],
  })
);
```

3. **Implement Caching**:
```typescript
@Injectable()
export class PlayerService {
  constructor(
    @InjectRepository(Player) private repo: Repository<Player>,
    private cacheManager: Cache,
  ) {}

  async findById(id: string): Promise<Player> {
    const cacheKey = `player:${id}`;
    const cached = await this.cacheManager.get<Player>(cacheKey);
    if (cached) return cached;

    const player = await this.repo.findOne({ where: { id } });
    await this.cacheManager.set(cacheKey, player, 300); // 5 min TTL
    return player;
  }
}
```

4. **Use DataLoader** (prevent N+1 queries):
```typescript
import DataLoader from 'dataloader';

const walletLoader = new DataLoader(async (playerIds: string[]) => {
  const wallets = await walletRepository.find({
    where: { playerId: In(playerIds) },
  });
  const walletMap = groupBy(wallets, 'playerId');
  return playerIds.map(id => walletMap[id] || []);
});
```

### Debug Mode

**Enable Verbose Logging**:
```bash
# .env
LOG_LEVEL=debug
DEBUG=*

# Or via environment variable
NODE_ENV=development DEBUG=* npm run start:dev
```

**Remote Debugging**:
```bash
# Start with inspector
node --inspect=0.0.0.0:9229 dist/main.js

# Port-forward (Kubernetes)
kubectl port-forward pod-name 9229:9229

# Connect with Chrome DevTools: chrome://inspect
```

---

## Additional Resources

### Documentation

- [GamMatrix Core Architecture](agents/gammatrix-core/docs/ARCHITECTURE.md)
- [GamMatrix Core API](agents/gammatrix-core/docs/API.md)
- [Casino Engine README](agents/casino-engine/README.md)
- [Vault CSI Setup](infrastructure/vault/VAULT_CSI_SETUP.md)
- [Istio Installation](infrastructure/istio/ISTIO_INSTALLATION.md)
- [CloudFlare Setup](infrastructure/cloudflare/CLOUDFLARE_SETUP.md)
- [GDPR Implementation](infrastructure/compliance/gdpr/GDPR_IMPLEMENTATION.md)
- [PCI DSS Implementation](infrastructure/compliance/pci-dss/PCI_DSS_IMPLEMENTATION.md)

### Useful Commands Cheat Sheet

**Docker Compose**:
```bash
# Start all services
docker-compose -f docker-compose.agents.yml up -d

# View logs
docker-compose logs -f agent-gammatrix

# Stop all
docker-compose down

# Rebuild specific service
docker-compose up -d --build agent-gammatrix
```

**Kubernetes**:
```bash
# Get all resources
kubectl get all -n prod

# Describe pod
kubectl describe pod <pod-name> -n prod

# View logs
kubectl logs -f <pod-name> -n prod

# Execute command in pod
kubectl exec -it <pod-name> -n prod -- /bin/sh

# Port forward
kubectl port-forward svc/<service-name> 8001:8001 -n prod

# Scale deployment
kubectl scale deployment/<name> --replicas=5 -n prod

# Rollout restart
kubectl rollout restart deployment/<name> -n prod
```

**Database**:
```bash
# Connect to PostgreSQL
psql -h localhost -U postgres -d gammatrix

# Run migration
npm run migration:run

# Create migration
npm run migration:generate -- -n MigrationName

# Revert migration
npm run migration:revert

# Backup database
pg_dump -h localhost -U postgres gammatrix > backup.sql

# Restore database
psql -h localhost -U postgres gammatrix < backup.sql
```

**Redis**:
```bash
# Connect to Redis
redis-cli -h localhost

# Monitor commands
redis-cli MONITOR

# Get all keys
redis-cli KEYS "*"

# Clear cache
redis-cli FLUSHALL
```

### Support & Contact

**Issues & Bug Reports**:
- GitHub Issues: `https://github.com/your-org/nexusgames/issues`

**Development Team**:
- Slack: `#nexusgames-dev`
- Email: `dev-team@nexusgames.com`

**Operations Team**:
- Slack: `#nexusgames-ops`
- Email: `ops-team@nexusgames.com`
- PagerDuty: Critical production issues

---

## License

MIT License - See [LICENSE](LICENSE) file for details.

---

**Last Updated**: 2025-11-15
**Version**: 1.0.0
