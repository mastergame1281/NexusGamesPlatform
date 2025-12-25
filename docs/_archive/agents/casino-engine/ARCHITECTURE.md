# Casino Engine Architecture

## System Overview

```
┌─────────────┐
│ API Gateway │ :3000
└──────┬──────┘
       │
       ├────────────────────┬──────────────────┬─────────────┬────────────┐
       │                    │                  │             │            │
┌──────▼─────────┐  ┌──────▼──────┐  ┌───────▼──────┐ ┌────▼─────┐ ┌───▼────┐
│ Game Catalog   │  │   Lobby     │  │   Session    │ │ Free     │ │Content │
│ :3001          │  │   :3003     │  │   :3004      │ │ Rounds   │ │ :3006  │
└────────┬───────┘  └─────────────┘  └──────┬───────┘ │ :3005    │ └────────┘
         │                                   │         └────┬─────┘
         │                                   │              │
         │                              ┌────▼──────────────▼────┐
         │                              │ Provider Integration   │
         │                              │ :3002                  │
         │                              └────────┬───────────────┘
         │                                       │
    ┌────▼────────┐                         ┌───▼────────┐
    │ PostgreSQL  │                         │ Providers  │
    │ :5432       │                         │ - Pragmatic│
    └─────────────┘                         │ - Evolution│
                                            │ - NetEnt   │
    ┌─────────────┐                         └────────────┘
    │   Redis     │
    │   :6379     │
    └─────────────┘

    ┌─────────────┐
    │   MinIO     │
    │   :9000     │
    └─────────────┘
```

## Service Responsibilities

### API Gateway
- Unified entry point
- Rate limiting
- Request routing
- Authentication (future)

### Game Catalog Service
- Game database management
- Search & filtering
- Category taxonomy
- AI recommendations
- Game metadata

### Provider Integration Service
- Provider adapters (Pragmatic, Evolution, etc.)
- Seamless/transfer wallet protocols
- Circuit breaker pattern
- Health monitoring
- Wallet callbacks

### Lobby Service
- Dynamic lobby builder
- Personalization engine
- A/B testing framework
- Tournament displays
- Jackpot feeds

### Session Service
- Game launch orchestration
- Session management
- Reality checks
- Demo play support
- Device detection

### Free Rounds Service
- Campaign management
- Allocation tracking
- Wagering calculation
- Expiry handling
- Scheduled cleanup

### Content Service
- Asset storage (S3/MinIO)
- CDN integration
- Thumbnail generation
- Video previews
- Multi-language assets

## Data Flow

### Game Launch Flow

```
1. Player → API Gateway → Session Service
2. Session Service → Provider Integration → Provider Adapter
3. Provider Adapter → External Provider API
4. Provider returns launch URL
5. Session created in DB
6. Launch URL returned to player
```

### Wallet Callback Flow

```
1. Provider → Provider Integration → Wallet Callback
2. Validate provider signature
3. Call gammatrix-core wallet service
4. Process transaction (bet/win/refund)
5. Return balance to provider
```

## Technology Stack

- **Runtime**: Node.js 20
- **Framework**: NestJS (Fastify)
- **Language**: TypeScript
- **Database**: PostgreSQL 16
- **Cache**: Redis 7
- **Storage**: MinIO (S3-compatible)
- **Monorepo**: Turborepo
- **API**: REST + GraphQL (future)

## Design Patterns

### Circuit Breaker
Protects against provider failures
- Tracks failure count
- Opens circuit after threshold
- Half-open state for recovery

### Adapter Pattern
Uniform interface for different providers
- Base adapter class
- Provider-specific implementations
- Seamless provider switching

### Repository Pattern
Data access abstraction
- TypeORM repositories
- Entity-based models
- Transaction support

### Gateway Pattern
Single entry point for all services
- Request proxying
- Load balancing
- Centralized auth

## Database Schema

See `scripts/init-db.sql` for complete schema.

Key tables:
- `games` - Game catalog
- `providers` - Provider configurations
- `game_sessions` - Active sessions
- `free_rounds_allocations` - Free spins
- `lobbies` - Lobby configurations

## Scalability

### Horizontal Scaling
- All services stateless
- Redis for shared state
- Database read replicas

### Caching Strategy
- Game catalog → Redis (1 hour TTL)
- Provider health → Redis (5 min TTL)
- Session data → Redis (session duration)

### Performance
- Database indexes on common queries
- Connection pooling
- Async operations
- Query optimization

## Security

- Provider signature validation
- Rate limiting
- Input validation
- SQL injection prevention
- XSS protection
