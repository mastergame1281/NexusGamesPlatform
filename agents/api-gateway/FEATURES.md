# API Gateway Features

Complete feature reference for Nexus Games API Gateway.

## Core Features

### 1. Request/Response Transformation

Transform requests and responses on-the-fly with flexible rules.

**Features:**
- Header manipulation (add, remove, rename, replace)
- Body transformation for JSON payloads
- Query parameter modification
- Conditional transformations
- Pre-configured transformers for common patterns

**Usage:**
```typescript
import { RequestTransformer, ResponseTransformer } from './middleware/transformer';

// Custom request transformer
const transformer = new RequestTransformer()
  .addRule({
    type: 'add',
    target: 'header',
    key: 'X-Custom-Header',
    value: 'custom-value',
  })
  .addRule({
    type: 'remove',
    target: 'header',
    key: 'cookie',
  });

app.use(transformer.middleware());
```

**Pre-configured Transformers:**
- `addGatewayHeaders` - Adds gateway identification headers
- `addResponseTimestamp` - Adds timestamp to all responses
- `removeSensitiveHeaders` - Removes cookies and auth headers

### 2. Response Caching

Redis-backed response caching for improved performance.

**Features:**
- Configurable TTL (time-to-live)
- Cache key generation with multiple strategies
- Vary by URL, query params, headers, or user
- Cache invalidation by pattern
- Separate cache tiers (short, medium, long-term)
- Cache hit/miss metrics

**Usage:**
```typescript
import { CacheMiddleware, shortTermCache } from './middleware/cache';

// Short-term cache (1 minute)
app.use('/api/analytics', shortTermCache(redisClient).middleware());

// Custom cache configuration
const customCache = new CacheMiddleware(redisClient, {
  ttl: 600, // 10 minutes
  varyBy: ['url', 'user'],
  cacheOnlyStatusCodes: [200, 304],
});

app.use(customCache.middleware());
```

**Cache Invalidation:**
```typescript
import { CacheInvalidator } from './middleware/cache';

const invalidator = new CacheInvalidator(redisClient);

// Invalidate specific service
await invalidator.invalidateService('analytics');

// Invalidate by pattern
await invalidator.invalidateByPattern('cache:*');

// Invalidate all
await invalidator.invalidateAll();
```

### 3. Circuit Breaker Pattern

Protect against cascading failures with automatic circuit breaking.

**Features:**
- Three states: CLOSED, OPEN, HALF_OPEN
- Configurable failure threshold
- Automatic recovery attempts
- Success threshold for closing
- Per-service circuit tracking
- Redis-backed state sharing (distributed systems)
- Manual reset capability

**Usage:**
```typescript
import { CircuitBreaker } from './middleware/circuit-breaker';

const breaker = new CircuitBreaker({
  failureThreshold: 5,      // Open after 5 failures
  successThreshold: 2,       // Close after 2 successes in half-open
  timeout: 60000,           // Try again after 60 seconds
  windowSize: 120000,       // 2-minute failure tracking window
});

// Protect a route
app.use('/api/analytics', breaker.protect('analytics-service'));

// Execute function with protection
const result = await breaker.execute('analytics-service', async () => {
  return await callAnalyticsService();
});

// Check circuit state
const state = await breaker.getState('analytics-service');
console.log('Circuit state:', state); // CLOSED, OPEN, or HALF_OPEN

// Manual reset
await breaker.reset('analytics-service');
```

**Monitoring:**
```typescript
// Get circuit statistics
const stats = await breaker.getStats('analytics-service');
console.log(stats);
// {
//   state: 'OPEN',
//   failures: 5,
//   successes: 0,
//   lastFailureTime: 1234567890,
//   nextAttemptTime: 1234567950
// }

// Get all circuits
const allCircuits = breaker.getAllStates();
```

### 4. OAuth 2.0 Integration

Full OAuth 2.0 flow support with token management.

**Features:**
- Authorization code flow
- Client credentials flow
- Refresh token handling
- Token introspection
- User info retrieval
- Token revocation
- Automatic token caching
- JWKS verification support

**Usage:**
```typescript
import { OAuthService } from './services/oauth';

const oauth = new OAuthService();

// Authorization code flow
const authUrl = oauth.getAuthorizationUrl(
  'http://localhost:3000/callback',
  'openid profile email'
);

// Exchange code for token
const token = await oauth.exchangeCodeForToken(code, redirectUri);

// Client credentials (M2M)
const m2mToken = await oauth.getClientCredentialsToken('api.read');

// Validate token
const isValid = await oauth.validateToken(accessToken);

// Get user info
const user = await oauth.getUserInfo(accessToken);

// Refresh token
const newToken = await oauth.refreshAccessToken(refreshToken);

// Revoke token
await oauth.revokeToken(accessToken);
```

### 5. Advanced Authentication

JWT and API key authentication with RBAC.

**Features:**
- JWT validation
- API key support
- Role-based access control (RBAC)
- Permission-based authorization
- Multi-tenant isolation
- Token generation utilities

**Usage:**
```typescript
import { authenticate, requireRoles, requirePermissions } from './middleware/auth';

// Basic auth
app.use('/api', authenticate);

// Role-based protection
app.use('/admin', requireRoles('admin'));
app.use('/dashboard', requireRoles('admin', 'manager')); // OR logic

// Permission-based protection
app.use('/analytics', requirePermissions('read:analytics'));
app.post('/games', requirePermissions('write:games', 'admin:games')); // AND logic
```

### 6. Advanced Rate Limiting

Flexible rate limiting with multiple strategies.

**Features:**
- Global rate limits
- Per-user rate limits
- Per-API-key rate limits
- Per-IP rate limits
- Burst handling
- Custom rate limiters
- Redis-backed (distributed)
- Memory fallback

**Usage:**
```typescript
import { createRateLimiter } from './middleware/rate-limiter';

// Custom rate limiter for specific endpoint
const strictLimiter = createRateLimiter(10, 60); // 10 requests per minute
app.use('/api/expensive-operation', strictLimiter);

// Tiered rate limiting based on user
app.use('/api/premium', (req, res, next) => {
  const user = req.user;
  const limit = user?.roles.includes('premium') ? 1000 : 100;
  const limiter = createRateLimiter(limit, 60);
  return limiter(req, res, next);
});
```

### 7. Service Discovery & Registry

Dynamic service discovery with health checking.

**Features:**
- Consul integration
- Static service configuration
- Round-robin load balancing
- Periodic health checks
- Service metadata
- Auto-registration
- Graceful deregistration

**Usage:**
```typescript
import { ServiceRegistry } from './services/service-registry';

const registry = new ServiceRegistry();
await registry.initialize();

// Get service instance
const service = await registry.getService('analytics');
console.log(service);
// {
//   id: 'analytics-1',
//   name: 'analytics',
//   address: 'localhost',
//   port: 4001,
//   health: 'passing'
// }

// Get all instances
const allInstances = await registry.getAllServices('analytics');
```

### 8. Monitoring & Observability

Comprehensive monitoring with Prometheus and Jaeger.

**Prometheus Metrics:**
- `http_request_duration_seconds` - Request latency histogram
- `http_requests_total` - Total request counter
- `http_requests_in_progress` - Active requests gauge
- `rate_limit_hits_total` - Rate limit hits
- `authentication_attempts_total` - Auth attempts
- `service_health` - Service health status
- `cache_hits_total` / `cache_misses_total` - Cache metrics

**Distributed Tracing:**
- Jaeger integration
- Request correlation IDs
- Span propagation
- Parent-child relationships
- Custom span creation

**Usage:**
```typescript
import { createSpan } from './monitoring/tracing';

// Create custom span
const span = createSpan('database_query');
span.setTag('query', 'SELECT * FROM users');

try {
  const result = await executeQuery();
  span.log({ event: 'query_success', rows: result.length });
  return result;
} catch (error) {
  span.setTag('error', true);
  span.log({ event: 'error', message: error.message });
  throw error;
} finally {
  span.finish();
}
```

### 9. GraphQL Federation

Apollo Gateway for GraphQL service federation.

**Features:**
- Multiple GraphQL service stitching
- Schema polling (auto-updates)
- Introspection support
- Playground integration
- Distributed tracing
- Error aggregation

**Federated Services:**
- Analytics Service
- Casino Service
- Bonus Service
- Money Matrix Service

**Access:** `http://localhost:4000/graphql`

### 10. Developer Documentation Portal

Interactive API documentation with Swagger UI.

**Features:**
- OpenAPI 3.0 specification
- Interactive Swagger UI
- Try-it-out functionality
- Authentication flows
- Schema validation
- Code examples

**Access:**
- Landing page: `http://localhost:3000/docs`
- Swagger UI: `http://localhost:3000/docs/swagger`
- OpenAPI JSON: `http://localhost:3000/docs/openapi.json`
- OpenAPI YAML: `http://localhost:3000/docs/openapi.yml`

## Integration Examples

### Full Stack Example

```typescript
import express from 'express';
import { RequestTransformer } from './middleware/transformer';
import { CacheMiddleware } from './middleware/cache';
import { CircuitBreaker } from './middleware/circuit-breaker';
import { authenticate, requireRoles } from './middleware/auth';
import { createRateLimiter } from './middleware/rate-limiter';

const app = express();

// Request transformation
const transformer = new RequestTransformer()
  .addRule({ type: 'add', target: 'header', key: 'X-Gateway', value: 'Nexus' });

// Caching
const cache = new CacheMiddleware(redisClient, { ttl: 300 });

// Circuit breaker
const breaker = new CircuitBreaker();

// Analytics endpoint with full protection
app.get('/api/analytics/stats',
  authenticate,                                      // Auth required
  requireRoles('admin', 'analyst'),                 // Role check
  createRateLimiter(100, 60),                       // 100 req/min
  transformer.middleware(),                          // Transform request
  cache.middleware(),                                // Cache response
  breaker.protect('analytics-service'),             // Circuit breaker
  async (req, res) => {
    const stats = await getAnalyticsStats();
    res.json(stats);
  }
);
```

## Performance Benchmarks

Typical performance metrics (on development machine):

- **Throughput**: 5,000-10,000 req/sec
- **Latency (p50)**: < 5ms
- **Latency (p95)**: < 20ms
- **Latency (p99)**: < 50ms
- **Cache Hit Ratio**: 70-90% (after warm-up)
- **Circuit Breaker Overhead**: < 1ms

## Security Features

1. **Helmet.js** - Security headers
2. **CORS** - Cross-origin protection
3. **Rate Limiting** - DDoS protection
4. **JWT Validation** - Secure authentication
5. **API Key Management** - Alternative auth
6. **Input Validation** - Request sanitization
7. **HTTPS Support** - TLS encryption
8. **OAuth 2.0** - Standard auth flows

## Deployment

See [README.md](README.md) for deployment instructions.

## Testing

Run the comprehensive test suite:

```bash
# Unit tests
npm test

# Integration tests
npm run test:integration

# Coverage report
npm run test:coverage
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.
