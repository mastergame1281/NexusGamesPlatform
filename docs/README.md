# NexusGamesPlatform - Comprehensive Documentation

## Project Overview

**NexusGamesPlatform** is a production-grade, microservices-based online gaming platform serving enterprise clients with 30,000+ games. Built on modern cloud-native architecture, it delivers high-performance gaming experiences with regulatory compliance, real-time analytics (8B events/month), and multi-tenant white-label capabilities.

### Key Capabilities
- Multi-tenant SaaS with white-label provisioning
- PCI DSS Level 1 payment processing (Money Matrix)
- 12+ autonomous microservices handling authentication, gaming, payments, bonuses, compliance, and analytics
- Event-driven architecture via Kafka (10K+ events/sec)
- Enterprise-grade security with JWT, OAuth/SSO, RBAC, and audit trails

---

## Architecture Overview

NexusGamesPlatform uses a **distributed microservices architecture** with:
- **Kong API Gateway** for intelligent request routing
- **Kubernetes (K8s 1.33)** for orchestration and auto-scaling
- **PostgreSQL** for primary data storage
- **Redis** for caching and session management
- **Kafka** for event streaming and inter-service communication
- **MinIO** for data lake and asset storage

For detailed architecture diagrams and component relationships, see: **[System Architecture Documentation](./architecture/SYSTEM-ARCHITECTURE.md)**

---

## Services Ecosystem

The platform comprises 12 core microservices plus supporting libraries:

| Service | Purpose | Port |
|---------|---------|------|
| **Auth Service** | Centralized JWT-based authentication with OAuth/SSO | 3000 |
| **GamMatrix Core** | Player account & multi-currency wallet management | 3000 |
| **Money Matrix** | PCI DSS payment processing with Stripe integration | 3005 |
| **Casino Engine** | Game aggregation orchestrator (30,000+ titles) | 3001-3006 |
| **Bonus Engine** | Bonuses, gamification, and loyalty programs | 8004 |
| **Data Hub** | Real-time Kafka streaming (8B events/month) | 3000 |
| **Analytics Platform** | Real-time reporting and player segmentation | 8009 |
| **Partner Matrix** | Affiliate and agent management with commission engine | 3008 |
| **White Label Engine** | Multi-tenant provisioning and customization | 3000 |
| **Compliance Engine** | Regulatory monitoring and audit trails | 3007 |
| **Notification Gateway** | WebSocket real-time notifications | 3010 |
| **Odds Matrix** | Odds calculations and market management | 3009 |

For detailed service specifications, APIs, and integration points, see: **[Services Overview](./services/SERVICES-OVERVIEW.md)**

---

## Quick Start Guide

### Prerequisites
- **Node.js 18+** - NestJS services runtime
- **Docker 20.10+** - Container runtime
- **Kubernetes 1.33+** - Orchestration platform
- **kubectl** - K8s CLI tool
- **Helm 3.10+** - Package manager for K8s

### Local Development Setup

1. **Clone and install dependencies:**
   ```bash
   git clone <repository-url>
   cd NexusGamesPlatform
   npm install  # Root workspace dependencies
   ```

2. **Configure environment variables:**
   ```bash
   # Copy template
   cp .env.example .env.local

   # Update required variables:
   DATABASE_URL=postgresql://user:pass@localhost:5432/nexus
   REDIS_URL=redis://localhost:6379
   KAFKA_BROKERS=localhost:9092
   JWT_SECRET=your-secret-key
   ```

3. **Start infrastructure (Docker Compose):**
   ```bash
   docker-compose -f infrastructure/docker-compose.yml up -d
   # Starts: PostgreSQL, Redis, Kafka, MinIO
   ```

4. **Run services in development:**
   ```bash
   npm run dev  # Watch mode with hot reload
   npm run build
   npm run start
   ```

5. **Verify deployment:**
   ```bash
   curl http://localhost:8000/health  # Kong health check
   curl http://localhost:3000/api/docs  # Auth service Swagger
   ```

### Environment Variables

**Core Database & Cache:**
- `DATABASE_URL` - PostgreSQL connection string
- `REDIS_URL` - Redis cache connection
- `KAFKA_BROKERS` - Kafka bootstrap servers (comma-separated)

**Authentication:**
- `JWT_SECRET` - HMAC secret for JWT signing
- `JWT_EXPIRY` - Token expiration (default: 24h)
- `OAUTH_CLIENT_ID` - Social login client ID
- `OAUTH_CLIENT_SECRET` - Social login secret

**Payment Processing:**
- `STRIPE_API_KEY` - Stripe secret key (PCI DSS)
- `STRIPE_WEBHOOK_SECRET` - Webhook signing key

**Multi-Tenancy:**
- `WHITE_LABEL_DOMAIN` - Base domain for tenants
- `TENANT_ISOLATION` - Enable tenant data isolation (true/false)

See `.env.example` for complete reference.

---

## API Documentation & Integration

- **Auth Service Swagger:** `http://localhost:3000/api/docs`
- **Bonus Engine GraphQL:** `http://localhost:8004/graphql`
- **Data Hub GraphQL Subscriptions:** `http://localhost:3000/graphql`
- **Kong Admin API:** `http://localhost:8001`

All services implement OpenAPI 3.0 specs. API requests require `Authorization: Bearer <jwt-token>` header.

---

## Infrastructure Overview

### Kong API Gateway
- Central entry point routing to all microservices
- Rate limiting, request transformation, load balancing
- Plugin ecosystem: auth, CORS, logging, metrics

### Kubernetes Deployment
- Helm charts in `infrastructure/helm/` for templating
- Resource limits and health probes per service
- Horizontal Pod Autoscaling (HPA) for dynamic scaling
- Pod Disruption Budgets (PDB) ensuring availability

### Terraform Infrastructure
- `infrastructure/terraform/` manages cloud resources
- Multi-environment setup (dev/staging/production)
- VPC, security groups, load balancers, managed databases

### Monitoring & Logging
- **Prometheus** - Metrics collection
- **Grafana** - Dashboards and alerting
- **ELK Stack** - Log aggregation and analysis
- ArgoCD for GitOps declarative deployments

---

## Contributing Guidelines

1. **Branch Strategy:** Work on feature branches off `dev` (main development branch)
   - Naming: `feature/issue-description` or `fix/bug-description`

2. **Code Quality:**
   - TypeScript strict mode enforced
   - ESLint + Prettier for code formatting
   - Unit tests required for all business logic (Jest)
   - Integration tests for API endpoints

3. **Commit & PR Process:**
   - Semantic commit messages: `feat:`, `fix:`, `docs:`, `test:`
   - All PRs require code review before merge
   - CI/CD pipeline validates tests, linting, security scans

4. **Service Development:**
   - Use NestJS CLI: `nest generate service <name>`
   - Follow module structure: `controllers/services/repositories`
   - Add health checks and graceful shutdown handlers
   - Document API endpoints with OpenAPI decorators

5. **Documentation:**
   - Update README when adding features
   - Include API documentation in Swagger
   - Add ADR (Architecture Decision Record) for major changes
   - Document database schema changes in migrations

For detailed contribution guidelines, see: `CONTRIBUTING.md` (in root)

---

## Documentation Index

| Category | Description | Location |
|----------|-------------|----------|
| **Architecture** | System design, diagrams, data flow | [architecture/](./architecture/) |
| **API Reference** | Endpoint documentation per service | [api/](./api/) |
| **Services** | Service overview and specifications | [services/](./services/) |
| **Infrastructure** | Terraform, Helm, Kong, Kubernetes | [infrastructure/](./infrastructure/) |
| **Deployment** | Deploy guides, environments | [deployment/](./deployment/) |
| **Compliance** | GDPR, PCI DSS, KYC/AML | [compliance/](./compliance/) |
| **Integrations** | Game & payment providers | [integrations/](./integrations/) |
| **Guides** | How-to guides, migrations | [guides/](./guides/) |
| **Troubleshooting** | Debug guides, known issues | [troubleshooting/](./troubleshooting/) |
| **Plans** | Implementation plans | [plans/](./plans/) |
| **Production Readiness** | Go-live checklists, runbooks | [production-readiness/](./production-readiness/) |

---

## Support & Resources

- **Troubleshooting:** See [docs/troubleshooting/](./troubleshooting/)
- **Security Policies:** See `SECURITY.md`
- **License:** Enterprise proprietary - See `LICENSE`

---

**Last Updated:** December 2024 | **Platform Version:** 2.0+
