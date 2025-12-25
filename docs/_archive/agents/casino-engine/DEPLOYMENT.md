# Deployment Guide

## Local Development

### Prerequisites
- Node.js 20+
- PostgreSQL 16+
- Redis 7+
- Docker & Docker Compose

### Quick Start

```bash
# Install dependencies
npm install

# Start infrastructure
docker-compose up -d postgres redis minio

# Run migrations
npm run migrate

# Start all services
npm run dev
```

Services will be available:
- API Gateway: http://localhost:3000
- Game Catalog: http://localhost:3001
- Provider Integration: http://localhost:3002
- Lobby: http://localhost:3003
- Session: http://localhost:3004
- Free Rounds: http://localhost:3005
- Content: http://localhost:3006

## Docker Deployment

```bash
# Build all services
docker-compose build

# Start all services
docker-compose up -d

# Check logs
docker-compose logs -f

# Stop services
docker-compose down
```

## Production Deployment

### Environment Variables

Create `.env` file:

```env
# Database
DATABASE_URL=postgresql://user:pass@host:5432/casino_engine

# Redis
REDIS_URL=redis://host:6379

# Service URLs
GAME_CATALOG_URL=http://game-catalog:3001
PROVIDER_SERVICE_URL=http://provider-integration:3002
LOBBY_SERVICE_URL=http://lobby-service:3003
SESSION_SERVICE_URL=http://session-service:3004
FREE_ROUNDS_URL=http://free-rounds:3005
CONTENT_SERVICE_URL=http://content-service:3006

# S3/MinIO
S3_ENDPOINT=https://s3.amazonaws.com
S3_ACCESS_KEY=xxx
S3_SECRET_KEY=xxx
S3_BUCKET=casino-assets

# Provider API Keys
PRAGMATIC_API_KEY=xxx
EVOLUTION_API_KEY=xxx
```

### Kubernetes

```yaml
# Example deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  name: game-catalog
spec:
  replicas: 3
  selector:
    matchLabels:
      app: game-catalog
  template:
    metadata:
      labels:
        app: game-catalog
    spec:
      containers:
      - name: game-catalog
        image: casino-engine/game-catalog:latest
        ports:
        - containerPort: 3001
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: db-secret
              key: url
```

## Monitoring

- Health checks: `/health` on each service
- Metrics: Prometheus (add @nestjs/prometheus)
- Logs: Structured JSON logs via Fastify
- Tracing: OpenTelemetry (recommended)

## Scaling

- API Gateway: Horizontal scaling with load balancer
- Game Catalog: Read replicas for database
- Session Service: Redis-backed sessions for state
- Provider Integration: Circuit breaker prevents cascading failures

## Security

- Use HTTPS in production
- Enable JWT authentication in API Gateway
- Rate limiting configured (100 req/min)
- Provider API keys in secrets manager
- Database encryption at rest
