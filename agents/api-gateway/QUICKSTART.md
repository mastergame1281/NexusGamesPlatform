# Quick Start Guide

Get the Nexus Games API Gateway up and running in 5 minutes!

## Prerequisites

Make sure you have installed:
- **Node.js** 18+ ([Download](https://nodejs.org/))
- **Docker Desktop** ([Download](https://www.docker.com/products/docker-desktop))

## Step 1: Install Dependencies

```bash
cd agents/api-gateway
npm install
```

## Step 2: Configure Environment

```bash
# Copy example environment file
cp .env.example .env

# Edit .env if needed (defaults work for local development)
```

## Step 3: Start Infrastructure

This starts Kong Gateway, PostgreSQL, Redis, Jaeger, and Prometheus:

```bash
npm run kong:start
```

Wait for all services to be healthy (30-60 seconds):

```bash
docker-compose ps
```

All services should show `Up (healthy)` status.

## Step 4: Configure Kong Gateway

```bash
npm run kong:configure
```

This sets up:
- Downstream services (analytics, casino, bonus, money)
- Routes for each service
- Plugins (CORS, rate limiting, JWT, transformers)

## Step 5: Start the API Gateway

```bash
npm run dev
```

You should see:
```
🚀 API Gateway running on 0.0.0.0:3000
```

## Step 6: (Optional) Start GraphQL Federation Gateway

In a new terminal:

```bash
npm run graphql:start
```

You should see:
```
🚀 GraphQL Gateway ready at http://localhost:4000/
```

## Test It Out!

### Health Check
```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "status": "healthy",
  "timestamp": "2025-01-15T10:30:00.000Z",
  "uptime": 12.5,
  "version": "1.0.0"
}
```

### Readiness Check
```bash
curl http://localhost:3000/ready
```

### Prometheus Metrics
```bash
curl http://localhost:3000/metrics
```

### Generate a Test JWT Token

For testing, you can use this script:

```bash
node -e "
const jwt = require('jsonwebtoken');
const token = jwt.sign(
  {
    sub: 'user123',
    email: 'test@nexusgames.com',
    roles: ['user', 'admin'],
    permissions: ['read:analytics', 'write:games']
  },
  'your-super-secret-jwt-key-change-in-production',
  { expiresIn: '24h' }
);
console.log('JWT Token:');
console.log(token);
"
```

Save this token for authenticated requests.

### Test Authenticated Endpoint

```bash
# Replace YOUR_TOKEN with the token from above
curl -H "Authorization: Bearer YOUR_TOKEN" \
  http://localhost:3000/api/version
```

Expected response:
```json
{
  "version": "1.0.0",
  "name": "Nexus Games API Gateway",
  "timestamp": "2025-01-15T10:30:00.000Z"
}
```

## Access Web UIs

| Service | URL | Description |
|---------|-----|-------------|
| **Jaeger** | http://localhost:16686 | Distributed tracing UI |
| **Prometheus** | http://localhost:9090 | Metrics and monitoring |
| **GraphQL Playground** | http://localhost:4000 | GraphQL schema explorer |
| **Kong Admin API** | http://localhost:8001 | Kong Gateway admin |

## Common Commands

```bash
# Start all infrastructure
npm run kong:start

# Stop all infrastructure
npm run kong:stop

# Restart infrastructure
npm run kong:stop && npm run kong:start

# View logs
docker-compose logs -f kong
docker-compose logs -f redis

# Development mode (auto-reload)
npm run dev

# Build for production
npm run build

# Run tests
npm test

# Lint code
npm run lint
```

## What's Next?

1. **Configure Downstream Services**: Update service URLs in `.env`
2. **Set Up Authentication**: Configure OAuth providers or JWT issuers
3. **Customize Rate Limits**: Adjust rate limiting in `.env`
4. **Add Custom Routes**: Use Kong Admin API or Admin endpoints
5. **Deploy to Production**: Build Docker image and deploy to Kubernetes

## Troubleshooting

### Kong won't start
```bash
# Check if ports are in use
lsof -i :8000  # Kong proxy
lsof -i :8001  # Kong admin

# View Kong logs
docker-compose logs kong
```

### Redis connection errors
```bash
# Test Redis
docker-compose exec redis redis-cli ping
# Should return: PONG
```

### Can't access services
```bash
# Check all services are running
docker-compose ps

# Restart a specific service
docker-compose restart kong
```

### Port already in use
```bash
# Change ports in .env
PORT=3001  # Instead of 3000
```

## Need Help?

- 📖 **Full Documentation**: See [README.md](README.md)
- 🐛 **Issues**: Check logs in `logs/` directory
- 💬 **Support**: Contact the development team

---

**You're all set!** 🎉 The API Gateway is ready for development.
