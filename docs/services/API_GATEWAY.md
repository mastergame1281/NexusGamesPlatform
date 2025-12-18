# API GATEWAY

## Purpose

Unified API Gateway providing single entry point for all platform services with Kong integration, request routing, load balancing, authentication, rate limiting, caching, circuit breaking, distributed tracing, and comprehensive API management for the NexusGames platform.

## Architecture

- **Framework**: Express (TypeScript)
- **Port**: Configurable (default varies)
- **Proxy**: Kong API Gateway
- **Cache**: Redis
- **Service Discovery**: Automatic service registry
- **Monitoring**: Prometheus metrics + Distributed tracing
- **Documentation**: OpenAPI/Swagger aggregation

## Key Features

### API Gateway Core
- Single entry point for all microservices
- Request routing and forwarding
- Load balancing across service instances
- Protocol translation (REST, GraphQL, WebSocket)
- Request/response transformation
- API versioning support
- Backward compatibility handling

### Kong Integration
- Kong Admin API management
- Route configuration
- Plugin management
- Consumer management
- Upstream service configuration

### Authentication & Authorization
- JWT token validation
- API key authentication
- OAuth 2.0 support
- Multi-tenant authentication
- Role-based access control (RBAC)
- Internal service authentication

### Rate Limiting & Throttling
- Per-user rate limits
- Per-IP rate limits
- Per-API-key rate limits
- Burst allowance
- Quota management
- Rate limit headers (X-RateLimit-*)

### Caching
- Response caching (Redis)
- Cache invalidation
- Cache-Control header support
- ETags
- Conditional requests (If-None-Match)
- Cache bypass for authenticated requests

### Circuit Breaking & Resilience
- Circuit breaker pattern per service
- Health checks
- Automatic failover
- Retry logic with exponential backoff
- Timeout management
- Graceful degradation

### Monitoring & Observability
- Request/response logging
- Access logs
- Error tracking
- Performance metrics (Prometheus)
- Distributed tracing (Jaeger/Zipkin)
- Service health dashboard

### Request Handling
- Request validation
- Schema validation
- Content-Type negotiation
- Compression (gzip, brotli)
- CORS handling
- Security headers (Helmet)

### Service Registry
- Automatic service discovery
- Service health monitoring
- Dynamic route updates
- Load balancing strategies
- Service versioning

## Environment Variables

### Core Configuration
```bash
# Server
PORT=8080
HOST=0.0.0.0
NODE_ENV=production

# Kong Configuration
KONG_ADMIN_URL=http://kong:8001
KONG_PROXY_URL=http://kong:8000

# Redis (Cache)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=<redis_password>
REDIS_DB=0

# Service URLs
AUTH_SERVICE_URL=http://auth-service:3000
GAMMATRIX_URL=http://gammatrix-core:3000
BONUS_ENGINE_URL=http://bonus-engine:8004
MONEY_MATRIX_URL=http://money-matrix:3005
CASINO_ENGINE_URL=http://aggregator-integration:3006
PARTNER_MATRIX_URL=http://partner-matrix:3008
WHITE_LABEL_URL=http://white-label-engine:3000
DATA_HUB_URL=http://data-hub:3009
NOTIFICATION_GATEWAY_URL=http://notification-gateway:3007

# Authentication
JWT_SECRET=<shared_jwt_secret>
INTERNAL_API_KEY=<internal_service_key>

# Rate Limiting
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
RATE_LIMIT_SKIP_SUCCESS_STATUS=true

# Caching
CACHE_ENABLED=true
CACHE_TTL=300
CACHE_MAX_SIZE=100mb

# Circuit Breaker
CIRCUIT_BREAKER_THRESHOLD=5
CIRCUIT_BREAKER_TIMEOUT=30000
CIRCUIT_BREAKER_RESET_TIMEOUT=60000

# Monitoring
METRICS_ENABLED=true
TRACING_ENABLED=true
JAEGER_ENDPOINT=http://jaeger:14268/api/traces

# CORS
CORS_ALLOWED_ORIGINS=https://yourdomain.com,https://app.yourdomain.com
CORS_ALLOWED_METHODS=GET,POST,PUT,DELETE,PATCH,OPTIONS
CORS_ALLOWED_HEADERS=Content-Type,Authorization,X-API-Key,X-Tenant-Id,X-Request-ID

# Logging
LOG_LEVEL=info
LOG_FORMAT=json
```

## Dependencies

### Internal Services
All platform microservices:
- Auth Service
- GamMatrix Core
- Bonus Engine
- Money Matrix
- Casino Engine
- Partner Matrix
- White Label Engine
- Data Hub
- Notification Gateway

### External Dependencies
- **Kong**: API Gateway proxy
- **Redis**: Caching and rate limiting
- **Prometheus**: Metrics collection
- **Jaeger/Zipkin**: Distributed tracing

## API Routes

### Health & Monitoring
- `GET /health` - Gateway health check
- `GET /ready` - Readiness probe (checks all dependencies)
- `GET /metrics` - Prometheus metrics
- `GET /api-docs` - Aggregated API documentation

### Service Routing (Examples)

#### Authentication
- `POST /api/auth/login` → Auth Service
- `POST /api/auth/register` → Auth Service
- `POST /api/auth/refresh` → Auth Service

#### Player Management
- `GET /api/players/:id` → GamMatrix Core
- `PUT /api/players/:id` → GamMatrix Core
- `GET /api/wallet/:playerId` → GamMatrix Core

#### Bonus Management
- `GET /api/bonuses` → Bonus Engine
- `POST /api/bonuses/:id/claim` → Bonus Engine

#### Payment Processing
- `POST /api/payments/deposit` → Money Matrix
- `POST /api/payments/withdraw` → Money Matrix

#### Casino Games
- `POST /api/casino/launch` → Casino Engine
- `GET /api/casino/games` → Casino Engine

#### Affiliate Management
- `GET /api/affiliates/stats` → Partner Matrix
- `POST /api/affiliates/register` → Partner Matrix

## Request Flow

```
1. Client Request → API Gateway
2. Gateway validates request (auth, rate limit, schema)
3. Check cache (if applicable)
4. Route to appropriate microservice via Kong
5. Apply circuit breaker logic
6. Forward request with enriched headers
7. Receive response from service
8. Transform response (if needed)
9. Cache response (if applicable)
10. Return to client with proper headers
```

## Header Injection

Gateway automatically injects:
- `X-Request-ID`: Unique request identifier for tracing
- `X-Forwarded-For`: Original client IP
- `X-Tenant-Id`: Extracted from domain or header
- `X-User-Id`: Extracted from JWT
- `X-Internal-Api-Key`: For service-to-service auth

## Authentication Middleware

```typescript
1. Extract token from Authorization header
2. Validate JWT signature
3. Check token expiration
4. Extract user claims (userId, roles, tenantId)
5. Inject into request context
6. Allow/deny based on route permissions
```

## Rate Limiting Strategy

### Tiered Rate Limits
```
Anonymous users: 20 req/min
Authenticated users: 100 req/min
Premium users: 500 req/min
API key (partner): 1000 req/min
Internal services: Unlimited
```

### Rate Limit Headers
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640000000
Retry-After: 60
```

## Caching Strategy

### Cache-Eligible Endpoints
- `GET /api/casino/games` (5 min TTL)
- `GET /api/bonuses` (1 min TTL)
- `GET /api/players/:id` (30 sec TTL, per-user)
- Public content endpoints (10 min TTL)

### Cache Keys
```
cache:{method}:{path}:{tenantId}:{userId}:{queryHash}
Example: cache:GET:/api/games:tenant123:user456:hash789
```

### Cache Invalidation
- Time-based expiry (TTL)
- Manual invalidation via admin endpoint
- Webhook-triggered invalidation
- Cache-Control: no-cache bypass

## Circuit Breaker Configuration

### Per-Service Settings
```typescript
{
  threshold: 5,           // Open circuit after 5 failures
  timeout: 30000,         // Timeout requests after 30s
  resetTimeout: 60000,    // Try again after 60s
  volumeThreshold: 10,    // Min requests before checking
  errorThresholdPercentage: 50
}
```

### Circuit States
- **Closed**: Normal operation
- **Open**: All requests fail fast
- **Half-Open**: Testing if service recovered

## Service Registry

### Auto-Discovery
```typescript
// Services register themselves
{
  name: 'bonus-engine',
  version: '1.0.0',
  host: 'bonus-engine',
  port: 8004,
  healthCheck: '/health',
  routes: ['/api/bonuses/*', '/api/gamification/*']
}
```

### Health Monitoring
- Periodic health checks (every 30s)
- Automatic de-registration on failure
- Re-registration on recovery
- Load balancer weight adjustment

## Distributed Tracing

### Trace Context Propagation
```
X-B3-TraceId: 80f198ee56343ba864fe8b2a57d3eff7
X-B3-SpanId: e457b5a2e4d86bd1
X-B3-ParentSpanId: 05e3ac9a4f6e3b90
X-B3-Sampled: 1
```

### Traced Operations
- Incoming request received
- Authentication check
- Cache lookup
- Service call
- Response transformation
- Response sent

## Security Features

### Security Headers (Helmet)
```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 1; mode=block
Strict-Transport-Security: max-age=31536000
Content-Security-Policy: default-src 'self'
```

### Input Validation
- Request schema validation
- SQL injection prevention
- XSS prevention
- CSRF protection

### DDoS Protection
- Rate limiting
- IP-based blocking
- Request size limits
- Slowloris protection

## Monitoring Metrics

### Gateway Metrics
- `http_requests_total` - Total requests
- `http_request_duration_seconds` - Request latency
- `http_requests_in_flight` - Concurrent requests
- `http_errors_total` - Error count by status code
- `cache_hits_total` - Cache hit ratio
- `circuit_breaker_state` - Circuit breaker status per service

### Service Health Metrics
- Service availability percentage
- Average response time per service
- Error rate per service
- Circuit breaker open/close events

## Error Handling

### Standard Error Response
```json
{
  "error": "ServiceUnavailable",
  "message": "Bonus Engine is temporarily unavailable",
  "requestId": "req-123-456-789",
  "timestamp": "2025-01-15T10:30:00Z",
  "path": "/api/bonuses",
  "retryAfter": 60
}
```

### Error Codes
- `400 Bad Request`: Invalid request
- `401 Unauthorized`: Missing/invalid authentication
- `403 Forbidden`: Insufficient permissions
- `404 Not Found`: Endpoint not found
- `429 Too Many Requests`: Rate limit exceeded
- `500 Internal Server Error`: Gateway error
- `502 Bad Gateway`: Service unavailable
- `503 Service Unavailable`: Circuit breaker open
- `504 Gateway Timeout`: Service timeout

## Load Balancing

### Strategies
- **Round Robin**: Default
- **Least Connections**: For long-lived connections
- **IP Hash**: Session affinity
- **Weighted**: Different service capacities

### Health-Based Routing
- Unhealthy instances removed from pool
- Health score affects routing weight
- Gradual traffic restoration after recovery

## API Versioning

### URL-Based Versioning
```
/api/v1/players/:id  (Current)
/api/v2/players/:id  (New version)
```

### Header-Based Versioning
```
Accept: application/vnd.nexusgames.v1+json
API-Version: 1
```

## Common Operations

### Route Request Through Gateway
```bash
curl -X GET http://api.yourdomain.com/api/bonuses \
  -H "Authorization: Bearer <token>" \
  -H "X-Tenant-Id: tenant-uuid"
```

### Check Service Health
```bash
curl http://api.yourdomain.com/health
```

### View Metrics
```bash
curl http://api.yourdomain.com/metrics
```

### Bypass Cache
```bash
curl -X GET http://api.yourdomain.com/api/games \
  -H "Cache-Control: no-cache"
```

## Deployment Notes

### Kong Setup
1. Deploy Kong (database-backed or DB-less)
2. Configure Kong Admin API
3. Gateway registers routes and plugins
4. Health checks ensure Kong availability

### High Availability
- Deploy multiple gateway instances
- Load balancer in front of gateways
- Redis cluster for cache
- Kong cluster for resilience

### Scaling
- Horizontal scaling (add more instances)
- Stateless design
- Redis for shared state
- Service discovery handles dynamic scaling

### SSL/TLS Termination
- SSL terminated at gateway
- Internal services use HTTP
- Certificate management automated

## Logging

### Access Logs
```
[2025-01-15T10:30:00.123Z] GET /api/bonuses 200 45ms
user=user-123 tenant=tenant-456 ip=192.168.1.1
```

### Error Logs
```
[2025-01-15T10:30:00.456Z] ERROR ServiceUnavailable
service=bonus-engine status=503 retries=3
```

## Future Enhancements

- GraphQL federation gateway
- WebSocket connection pooling
- gRPC support
- Request replay for testing
- API mock server
- Contract testing integration
- Automated API documentation generation
- API analytics dashboard
- Anomaly detection
- Predictive scaling based on traffic patterns
