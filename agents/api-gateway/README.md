# Nexus Games API Gateway

Enterprise-grade API Gateway & Management Layer for Nexus Games multi-agent gaming platform.

## Features

### Gateway Core
- **Dynamic Routing**: Service discovery, load balancing, and failover
- **Authentication/Authorization**: OAuth 2.0, JWT validation, RBAC, multi-tenant isolation
- **Rate Limiting**: Global, per-client, and per-endpoint rate limiting with Redis
- **Request/Response Transformation**: Header manipulation, body transformation, compression

### API Federation
- **GraphQL Gateway**: Apollo Federation for stitching multiple GraphQL services
- **REST Aggregation**: API composition and response aggregation
- **Protocol Translation**: Support for REST, GraphQL, and gRPC

### Monitoring & Analytics
- **Distributed Tracing**: Jaeger integration for request tracing
- **Metrics Collection**: Prometheus metrics for performance monitoring
- **Logging**: Winston-based structured logging with request correlation

### Developer Portal
- **Interactive API Docs**: OpenAPI/Swagger UI
- **GraphQL Playground**: GraphQL schema exploration
- **API Management**: Versioning, deprecation notices, changelogs

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     API Gateway Layer                        │
├─────────────────────────────────────────────────────────────┤
│  Kong Gateway (8000)  │  Node.js Gateway (3000)             │
│  - Routing            │  - Custom Logic                      │
│  - Plugins            │  - GraphQL Federation (4000)        │
│  - Rate Limiting      │  - Service Discovery                │
└─────────────────────────────────────────────────────────────┘
                           │
         ┌─────────────────┼─────────────────┐
         │                 │                 │
    ┌────▼────┐      ┌────▼────┐      ┌────▼────┐
    │Analytics│      │ Casino  │      │  Bonus  │
    │ Service │      │ Service │      │ Service │
    └─────────┘      └─────────┘      └─────────┘
```

## Quick Start

### Prerequisites

- Node.js 18+
- Docker & Docker Compose
- Redis (via Docker)
- PostgreSQL (via Docker)

### Installation

1. **Clone and navigate to the project**:
   ```bash
   cd agents/api-gateway
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment**:
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Start infrastructure** (Kong, Redis, Jaeger, Prometheus):
   ```bash
   npm run kong:start
   ```

5. **Configure Kong Gateway**:
   ```bash
   npm run kong:configure
   ```

6. **Start the gateway**:
   ```bash
   # Development mode
   npm run dev

   # Production mode
   npm run build
   npm start
   ```

7. **Start GraphQL Federation Gateway**:
   ```bash
   npm run graphql:start
   ```

## Usage

### Health Checks

```bash
# Gateway health
curl http://localhost:3000/health

# Readiness check
curl http://localhost:3000/ready
```

### Authentication

**JWT Token**:
```bash
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  http://localhost:3000/api/version
```

**API Key**:
```bash
curl -H "X-API-Key: YOUR_API_KEY" \
  http://localhost:3000/api/version
```

### Proxy Requests

```bash
# Via Node.js Gateway
curl http://localhost:3000/api/proxy/analytics/stats

# Via Kong Gateway
curl http://localhost:8000/analytics/stats
```

### Casino-Engine Routing

Kong routes casino requests directly to casino-engine (no internal gateway):

**Route Configuration:**
- Path: `/casino/*`
- Target: `http://casino-engine:8004` (local) or `http://casino-engine.applications.svc.cluster.local:8004` (k8s)
- Plugins: JWT auth, rate limiting, CORS

**Example Requests:**
```bash
# Get games (with JWT if auth enabled)
curl http://localhost:8000/casino/games

# Search games
curl "http://localhost:8000/casino/games?query=slot&limit=10"

# Health check (no auth required)
curl http://localhost:8000/casino/health
```

**Internal Casino Services** (proxied by casino-engine:8004):
- `/games` → game-catalog:3001
- `/lobby` → lobby-service:3003
- `/sessions` → session-service:3004
- `/free-rounds` → free-rounds:3005
- `/content` → content-service:3006

### GraphQL Federation

```bash
# Query multiple services through federated gateway
curl -X POST http://localhost:4000/graphql \
  -H "Content-Type: application/json" \
  -d '{"query": "{ analytics { stats } casino { games } }"}'
```

## Monitoring

### Metrics

Access Prometheus metrics:
```bash
curl http://localhost:3000/metrics
```

View Prometheus UI:
```
http://localhost:9090
```

### Distributed Tracing

View Jaeger UI:
```
http://localhost:16686
```

### Logs

Logs are written to:
- Console (stdout)
- `logs/error.log` (errors only)
- `logs/combined.log` (all logs)

## Kong Gateway

### Admin API

Kong Admin API is available at `http://localhost:8001`

**List Services**:
```bash
curl http://localhost:8001/services
```

**List Routes**:
```bash
curl http://localhost:8001/routes
```

**List Plugins**:
```bash
curl http://localhost:8001/plugins
```

### Creating Services & Routes

Use the admin routes (requires admin role):

```bash
# Create service
curl -X POST http://localhost:3000/api/admin/services \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -d '{"name": "my-service", "url": "http://localhost:5000"}'

# Create route
curl -X POST http://localhost:3000/api/admin/routes \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -d '{"name": "my-route", "service": "my-service", "paths": ["/myapi"]}'
```

## Development

### Project Structure

```
api-gateway/
├── src/
│   ├── config/              # Configuration management
│   ├── middleware/          # Express middleware (auth, rate limiting, etc.)
│   ├── routes/              # API routes
│   ├── services/            # Business logic (Redis, service registry)
│   ├── monitoring/          # Metrics, tracing
│   ├── graphql-gateway/     # GraphQL Federation
│   └── index.ts             # Main entry point
├── scripts/
│   └── configure-kong.ts    # Kong configuration script
├── docker-compose.yml       # Infrastructure services
└── package.json
```

### Running Tests

```bash
npm test
```

### Linting

```bash
npm run lint
```

## API Documentation

### REST API Endpoints

#### Public Endpoints
- `GET /health` - Health check
- `GET /ready` - Readiness check
- `GET /metrics` - Prometheus metrics

#### Protected Endpoints (requires authentication)
- `GET /api/version` - API version
- `ALL /api/proxy/:serviceName/*` - Proxy to downstream service

#### Admin Endpoints (requires admin role)
- `GET /api/admin/services` - List Kong services
- `GET /api/admin/routes` - List Kong routes
- `GET /api/admin/plugins` - List Kong plugins
- `POST /api/admin/services` - Create Kong service
- `POST /api/admin/routes` - Create Kong route
- `POST /api/admin/plugins` - Enable Kong plugin
- `POST /api/admin/cache/flush` - Flush Redis cache

### GraphQL Federation

The GraphQL Gateway federates the following services:
- **Analytics Service** (`/analytics/graphql`)
- **Casino Service** (`/casino/graphql`)
- **Bonus Service** (`/bonus/graphql`)
- **Money Service** (`/money/graphql`)

Access the federated schema at:
```
http://localhost:4000/graphql
```

## Configuration

### Environment Variables

See `.env.example` for all available configuration options.

Key variables:
- `PORT` - Gateway port (default: 3000)
- `KONG_ADMIN_URL` - Kong Admin API URL
- `REDIS_HOST` - Redis host
- `JWT_SECRET` - JWT signing secret
- `RATE_LIMIT_MAX_REQUESTS` - Max requests per window

### Rate Limiting

Configure rate limits in `.env`:
```env
RATE_LIMIT_WINDOW_MS=60000      # 1 minute
RATE_LIMIT_MAX_REQUESTS=100     # 100 requests per minute
RATE_LIMIT_BURST_SIZE=120       # Allow bursts up to 120
```

### CORS

Configure allowed origins:
```env
CORS_ALLOWED_ORIGINS=http://localhost:3000,https://nexusgames.com
```

## Deployment

### Docker

Build the Docker image:
```bash
docker build -t nexus-api-gateway .
```

Run the container:
```bash
docker run -p 3000:3000 \
  -e KONG_ADMIN_URL=http://kong:8001 \
  -e REDIS_HOST=redis \
  nexus-api-gateway
```

### Kubernetes

Deploy to Kubernetes (see `../../infrastructure/kubernetes/api-gateway/` for manifests).

## Security

- **JWT Validation**: All API requests require valid JWT tokens
- **Rate Limiting**: Prevents abuse and DDoS attacks
- **CORS**: Configurable cross-origin policies
- **Helmet**: Security headers enabled
- **API Keys**: Support for API key authentication

## Performance

- **Caching**: Redis-based caching for frequently accessed data
- **Connection Pooling**: Efficient HTTP client pooling
- **Compression**: Response compression enabled
- **Load Balancing**: Round-robin load balancing across service instances

## Troubleshooting

### Kong not starting
```bash
# Check Kong logs
docker-compose logs kong

# Restart Kong
docker-compose restart kong
```

### Redis connection errors
```bash
# Check Redis
docker-compose logs redis

# Test connection
redis-cli -h localhost -p 6379 ping
```

### Service discovery issues
```bash
# Check service registry
curl http://localhost:8500/v1/catalog/services
```

## Contributing

1. Create a feature branch
2. Make your changes
3. Run tests and linting
4. Submit a pull request

## License

MIT

## Support

For issues and questions, contact the Nexus Games development team.
