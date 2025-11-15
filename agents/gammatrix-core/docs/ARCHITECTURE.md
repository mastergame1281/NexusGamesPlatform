# GamMatrix Core Architecture

## System Overview

GamMatrix Core is built as a microservice-ready monolith using NestJS, designed for:
- Multi-tenancy
- High availability
- Horizontal scalability
- Event-driven architecture

## Architecture Layers

### 1. API Layer
- **REST APIs**: Standard CRUD operations
- **GraphQL**: Flexible querying with Federation support
- **WebSocket**: Real-time updates
- **gRPC**: Internal service communication

### 2. Business Logic Layer
Modular design with bounded contexts:
- Player Management
- Wallet Operations
- Transaction Processing
- Session Handling
- KYC Verification
- Audit Logging

### 3. Data Layer
- **PostgreSQL**: Transactional data with ACID guarantees
- **Redis**: Session storage, caching
- **Kafka**: Event streaming

## Database Schema

### Multi-Tenancy
All tables include `tenant_id` for data isolation.

### Key Entities
- **players**: User accounts with KYC data
- **wallets**: Multi-currency wallet per player
- **transactions**: Immutable transaction log
- **sessions**: Active user sessions
- **audit_logs**: Complete audit trail
- **kyc_documents**: Verification documents

## Scalability Patterns

### Horizontal Scaling
- Stateless application servers
- Session stored in Redis
- Database connection pooling

### Caching Strategy
- Player data: 5 min TTL
- Wallet balances: Real-time (no cache)
- Session data: Redis with TTL

### Event-Driven
Kafka topics:
- `player.created`
- `wallet.credited`
- `wallet.debited`
- `transaction.completed`
- `kyc.verified`

## Security

### Authentication
- JWT with short-lived access tokens (15min)
- Long-lived refresh tokens (7 days)
- Token rotation on refresh

### Authorization
- Role-based access control
- Tenant isolation
- Rate limiting

### Data Protection
- Password hashing (bcrypt)
- Sensitive data encryption
- PII handling compliance

## High Availability

### Database
- Master-replica setup
- Automatic failover
- Regular backups

### Application
- Multiple instances behind load balancer
- Health checks
- Graceful shutdown

### Monitoring
- Prometheus metrics
- ELK stack logging
- Sentry error tracking
