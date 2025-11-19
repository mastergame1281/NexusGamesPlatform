# API Gateway - Quick Reference Guide

## Overview

The NexusGames platform uses a **sophisticated hybrid API Gateway architecture** with three complementary layers:

1. **Kong Gateway** (Port 8000) - Infrastructure layer
2. **Node.js Gateway** (Port 3000) - Business logic layer
3. **GraphQL Federation Gateway** (Port 4000) - GraphQL schema federation

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                  Client Applications                │
│         (Browser, Mobile App, 3rd Party)            │
└─────────────────────────────────────────────────────┘
                       │
       ┌───────────────┼───────────────┐
       │               │               │
       ▼               ▼               ▼
┌────────────┐  ┌────────────┐  ┌────────────┐
│   Kong     │  │  Node.js   │  │  GraphQL   │
│  Gateway   │  │  Gateway   │  │ Federation │
│  :8000     │  │  :3000     │  │  :4000     │
└────────────┘  └────────────┘  └────────────┘
       │               │               │
       └───────────────┴───────────────┘
                       │
       ┌───────────────┼───────────────┐
       ▼               ▼               ▼
┌────────────┐  ┌────────────┐  ┌────────────┐
│ GamMatrix  │  │   Casino   │  │    Odds    │
│   :8001    │  │   :8002    │  │   :8003    │
└────────────┘  └────────────┘  └────────────┘
```

## When to Use Which Gateway

### Kong Gateway (Port 8000)
**Use for**: Infrastructure-level concerns

**Features**:
- High-performance routing
- Plugin ecosystem (rate limiting, authentication, logging)
- Request/response transformation
- Service mesh integration
- Load balancing

**Example Use Cases**:
- Public API endpoints
- Mobile app traffic
- Third-party integrations
- High-throughput scenarios

**Example**:
```bash
# Access player API via Kong
curl http://localhost:8000/gammatrix/players/123
```

### Node.js Gateway (Port 3000)
**Use for**: Custom business logic and orchestration

**Features**:
- Service discovery and registry
- Custom authentication/authorization logic
- Request aggregation from multiple services
- Response transformation
- Circuit breaker pattern
- Redis-based caching
- Distributed tracing (Jaeger)

**Example Use Cases**:
- Internal admin operations
- Complex multi-service orchestration
- Custom caching strategies
- Service health monitoring

**Example**:
```bash
# Proxy request through Node.js gateway
curl -H "Authorization: Bearer TOKEN" \
  http://localhost:3000/api/proxy/casino/games

# Admin operations
curl -H "Authorization: Bearer ADMIN_TOKEN" \
  http://localhost:3000/api/admin/services
```

### GraphQL Federation Gateway (Port 4000)
**Use for**: Unified GraphQL API across microservices

**Features**:
- Apollo Federation
- Schema stitching from multiple services
- Single GraphQL endpoint
- Strongly-typed queries
- Real-time subscriptions (planned)

**Example Use Cases**:
- Web applications with GraphQL clients
- Mobile apps using GraphQL
- Complex data fetching across services
- Strongly-typed API contracts

**Example**:
```bash
# Query multiple services in one request
curl -X POST http://localhost:4000/graphql \
  -H "Content-Type: application/json" \
  -d '{
    "query": "{
      player(id: \"123\") {
        username
        wallet { balance }
        casino { recentGames { name } }
      }
    }"
  }'
```

## Quick Start

### Start All Gateway Components

```bash
# Option 1: Using Docker Compose (Recommended)
docker-compose -f docker-compose.agents.yml up -d

# Option 2: Start API Gateway separately
cd agents/api-gateway

# Install dependencies
npm install

# Start infrastructure (Kong, Redis, Jaeger, Prometheus)
npm run kong:start

# Configure Kong
npm run kong:configure

# Start Node.js Gateway
npm run dev

# Start GraphQL Federation Gateway (in another terminal)
npm run graphql:start
```

### Verify Setup

```bash
# Check Kong Gateway
curl http://localhost:8000

# Check Node.js Gateway
curl http://localhost:3000/health

# Check GraphQL Gateway
curl http://localhost:4000/graphql
```

## API Endpoints

### Kong Gateway (Port 8000)

Kong routes are configured to proxy to downstream services:

```bash
# Player Management
GET    /gammatrix/players/:id
POST   /gammatrix/players
PUT    /gammatrix/players/:id

# Casino Games
GET    /casino/games
GET    /casino/games/:id
POST   /casino/sessions

# Sports Betting
GET    /odds/markets
GET    /odds/events/:id
POST   /odds/bets

# Payments
POST   /money/deposits
POST   /money/withdrawals
GET    /money/transactions
```

### Node.js Gateway (Port 3000)

#### Public Endpoints
```bash
GET    /health              # Health check
GET    /ready               # Readiness probe
GET    /metrics             # Prometheus metrics
GET    /docs                # API documentation
```

#### Protected Endpoints (Requires JWT)
```bash
GET    /api/version                     # API version info
ALL    /api/proxy/:serviceName/*        # Proxy to any service

# Examples:
GET    /api/proxy/gammatrix/players/123
POST   /api/proxy/casino/games/launch
GET    /api/proxy/bonus/campaigns
```

#### Admin Endpoints (Requires Admin Role)
```bash
# Kong Management
GET    /api/admin/services              # List Kong services
POST   /api/admin/services              # Create Kong service
GET    /api/admin/routes                # List Kong routes
POST   /api/admin/routes                # Create Kong route
GET    /api/admin/plugins               # List Kong plugins
POST   /api/admin/plugins               # Enable plugin

# Cache Management
POST   /api/admin/cache/flush           # Flush Redis cache
GET    /api/admin/cache/stats           # Cache statistics

# Service Registry
GET    /api/admin/registry/services     # List registered services
POST   /api/admin/registry/register     # Register new service
DELETE /api/admin/registry/:id          # Deregister service
```

### GraphQL Federation Gateway (Port 4000)

#### GraphQL Endpoint
```bash
POST   /graphql             # GraphQL queries/mutations
GET    /graphql             # GraphQL Playground (dev mode)
```

#### Federated Services
- `analytics` - Analytics and reporting
- `casino` - Game catalog and sessions
- `bonus` - Promotions and campaigns
- `money` - Transactions and payments
- `player` - Player accounts (via GamMatrix)

#### Example Queries
```graphql
# Get player with wallet and recent games
query GetPlayerDetails {
  player(id: "123") {
    id
    username
    email
    wallet {
      balance
      currency
    }
    recentGames {
      id
      name
      provider
      playedAt
    }
  }
}

# Get casino games with bonuses
query GetGamesWithBonuses {
  casino {
    games(limit: 10) {
      id
      name
      thumbnail
      bonuses {
        id
        type
        amount
      }
    }
  }
}

# Get player analytics and transactions
query GetPlayerAnalytics($playerId: ID!) {
  player(id: $playerId) {
    username
    analytics {
      totalBets
      totalWins
      favoriteGames
    }
    transactions(limit: 20) {
      id
      amount
      type
      createdAt
    }
  }
}
```

## Authentication

### JWT Token Authentication

All protected endpoints require a valid JWT token:

```bash
# Get token (login via GamMatrix Core)
TOKEN=$(curl -X POST http://localhost:8001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"player1","password":"password123"}' \
  | jq -r '.accessToken')

# Use token
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/version
```

### API Key Authentication

For service-to-service communication:

```bash
curl -H "X-API-Key: your-api-key" \
  http://localhost:3000/api/proxy/analytics/stats
```

## Rate Limiting

### Default Limits

**Kong Gateway**:
- 1000 requests/minute per IP
- 5000 requests/minute per authenticated user

**Node.js Gateway**:
- 100 requests/minute (global)
- 1000 requests/minute per API key
- Burst: 120 requests

### Configuration

Edit `.env` in `agents/api-gateway/`:

```env
# Rate Limiting
RATE_LIMIT_WINDOW_MS=60000      # 1 minute
RATE_LIMIT_MAX_REQUESTS=100     # Max requests
RATE_LIMIT_BURST_SIZE=120       # Burst size

# Redis (for distributed rate limiting)
REDIS_HOST=localhost
REDIS_PORT=6379
```

### Override for Specific Routes

```typescript
// In Kong configuration
{
  "name": "rate-limiting",
  "config": {
    "minute": 5000,
    "policy": "redis",
    "redis_host": "redis",
    "redis_port": 6379
  }
}
```

## Monitoring & Observability

### Prometheus Metrics

**Available at**: `http://localhost:3000/metrics`

**Key Metrics**:
```
# HTTP requests
http_requests_total{method,route,status}
http_request_duration_seconds{method,route}

# Gateway metrics
gateway_upstream_requests_total{service}
gateway_upstream_errors_total{service}

# Cache metrics
cache_hits_total
cache_misses_total
```

**Prometheus UI**: `http://localhost:9090`

### Distributed Tracing (Jaeger)

**Jaeger UI**: `http://localhost:16686`

**Trace a request**:
```bash
curl -H "X-Request-ID: unique-trace-id" \
     -H "Authorization: Bearer TOKEN" \
     http://localhost:3000/api/proxy/casino/games
```

Then search for `unique-trace-id` in Jaeger UI.

### Logs

**Location**:
- Console (stdout/stderr)
- `logs/error.log` (errors only)
- `logs/combined.log` (all logs)

**Log Format** (JSON):
```json
{
  "timestamp": "2025-11-15T10:30:45.123Z",
  "level": "info",
  "message": "Request completed",
  "requestId": "abc-123",
  "method": "GET",
  "path": "/api/proxy/casino/games",
  "statusCode": 200,
  "duration": 45
}
```

## Caching

### Redis Cache

**Cache Keys**:
```
gateway:service:casino:games:*
gateway:player:123:*
gateway:config:*
```

**TTL Configuration**:
```env
CACHE_TTL_SHORT=60          # 1 minute
CACHE_TTL_MEDIUM=300        # 5 minutes
CACHE_TTL_LONG=3600         # 1 hour
```

**Manual Cache Operations**:
```bash
# Flush all cache (requires admin token)
curl -X POST http://localhost:3000/api/admin/cache/flush \
  -H "Authorization: Bearer ADMIN_TOKEN"

# Get cache stats
curl http://localhost:3000/api/admin/cache/stats \
  -H "Authorization: Bearer ADMIN_TOKEN"
```

## Circuit Breaker

Automatic failover for downstream services:

**Configuration**:
```env
CIRCUIT_BREAKER_THRESHOLD=5         # Failures before opening
CIRCUIT_BREAKER_TIMEOUT=30000       # 30s timeout
CIRCUIT_BREAKER_RESET_TIMEOUT=60000 # 1m before retry
```

**Behavior**:
1. **Closed** (normal): Requests pass through
2. **Open** (failed): Fast-fail without calling service
3. **Half-Open** (testing): Try one request after timeout

**Metrics**:
```
circuit_breaker_state{service}  # 0=closed, 1=open, 2=half-open
circuit_breaker_failures{service}
```

## Service Discovery

### Consul Integration (Optional)

Register services with Consul for dynamic discovery:

```bash
# Check registered services
curl http://localhost:8500/v1/catalog/services

# Register new service
curl -X PUT http://localhost:8500/v1/agent/service/register \
  -d '{
    "name": "new-service",
    "address": "localhost",
    "port": 9000,
    "checks": [{
      "http": "http://localhost:9000/health",
      "interval": "10s"
    }]
  }'
```

### Static Configuration

In `config/services.json`:
```json
{
  "services": [
    {
      "name": "gammatrix",
      "url": "http://localhost:8001",
      "healthCheck": "/health"
    },
    {
      "name": "casino",
      "url": "http://localhost:8002",
      "healthCheck": "/health"
    }
  ]
}
```

## Deployment

### Docker

```bash
# Build image
docker build -t nexusgames/api-gateway:latest ./agents/api-gateway

# Run container
docker run -d \
  --name api-gateway \
  -p 3000:3000 \
  -p 4000:4000 \
  -e NODE_ENV=production \
  -e KONG_ADMIN_URL=http://kong:8001 \
  -e REDIS_HOST=redis \
  nexusgames/api-gateway:latest
```

### Kubernetes

```bash
# Deploy API Gateway
kubectl apply -f infrastructure/kubernetes/api-gateway/

# Check status
kubectl get pods -l app=api-gateway

# View logs
kubectl logs -f deployment/api-gateway

# Port forward for testing
kubectl port-forward svc/api-gateway 3000:3000
```

### Environment Variables

**Required**:
```env
NODE_ENV=production
PORT=3000
GRAPHQL_PORT=4000
KONG_ADMIN_URL=http://kong:8001
KONG_PROXY_URL=http://kong:8000
REDIS_HOST=redis
REDIS_PORT=6379
JWT_SECRET=your-secret-key
```

**Optional**:
```env
JAEGER_AGENT_HOST=jaeger
JAEGER_AGENT_PORT=6831
PROMETHEUS_PORT=9090
LOG_LEVEL=info
CORS_ALLOWED_ORIGINS=http://localhost:3000,https://nexusgames.com
```

## Troubleshooting

### Kong Gateway Issues

```bash
# Check Kong status
docker-compose logs kong

# Restart Kong
docker-compose restart kong

# Check Kong configuration
curl http://localhost:8001/services
curl http://localhost:8001/routes
```

### Redis Connection Errors

```bash
# Test Redis connection
redis-cli -h localhost -p 6379 ping

# Check Redis logs
docker-compose logs redis

# Clear Redis cache
redis-cli FLUSHALL
```

### Service Discovery Issues

```bash
# Check registered services
curl http://localhost:3000/api/admin/registry/services \
  -H "Authorization: Bearer ADMIN_TOKEN"

# Re-register service
npm run kong:configure
```

### GraphQL Federation Errors

```bash
# Check subgraph health
curl http://localhost:8001/graphql -d '{"query":"{_service{sdl}}"}'
curl http://localhost:8002/graphql -d '{"query":"{_service{sdl}}"}'

# Restart GraphQL gateway
npm run graphql:start
```

## Performance Tips

1. **Enable Redis Caching**: Cache frequently accessed endpoints
2. **Use Connection Pooling**: Configure HTTP client pools
3. **Enable Compression**: Use gzip/brotli for responses
4. **Optimize Rate Limits**: Adjust based on traffic patterns
5. **Monitor Metrics**: Watch for bottlenecks in Grafana
6. **Use Circuit Breakers**: Prevent cascading failures
7. **Load Balance**: Use multiple gateway instances

## Security Best Practices

1. **Always use HTTPS** in production
2. **Validate JWT tokens** on every request
3. **Implement rate limiting** to prevent abuse
4. **Use API keys** for service-to-service auth
5. **Enable CORS** only for trusted origins
6. **Sanitize inputs** to prevent injection attacks
7. **Log security events** for audit trails
8. **Rotate secrets** regularly (JWT keys, API keys)
9. **Use network policies** in Kubernetes
10. **Enable request validation** for all endpoints

## Additional Resources

- [API Gateway README](agents/api-gateway/README.md)
- [Kong Documentation](https://docs.konghq.com/)
- [Apollo Federation](https://www.apollographql.com/docs/federation/)
- [Jaeger Tracing](https://www.jaegertracing.io/docs/)
- [Prometheus Monitoring](https://prometheus.io/docs/)

## Support

For issues or questions:
- GitHub Issues: [Create an issue](https://github.com/your-org/nexusgames/issues)
- Slack: `#api-gateway-support`
- Email: `devops@nexusgames.com`

---

**Last Updated**: 2025-11-15
**Version**: 1.0.0
