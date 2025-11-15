# Casino Engine (SlotMatrix)

Comprehensive casino content aggregation platform supporting 30,000+ games from multiple providers.

## Architecture

Microservices-based platform with the following services:

### Services

1. **game-catalog** (Port 3001)
   - Game database & metadata
   - Search, filtering, recommendations
   - Category taxonomy

2. **provider-integration** (Port 3002)
   - Provider adapter framework
   - Seamless/transfer wallet protocols
   - Health monitoring & circuit breaker

3. **lobby-service** (Port 3003)
   - Dynamic lobby builder
   - Personalization & A/B testing
   - Tournament & jackpot displays

4. **session-service** (Port 3004)
   - Game launching & URL generation
   - Session management
   - Reality check & demo play

5. **free-rounds** (Port 3005)
   - Free spins allocation
   - Wagering tracking
   - Expiry handling

6. **content-service** (Port 3006)
   - Asset management (CDN)
   - Thumbnail & video generation
   - Multi-language support

7. **api-gateway** (Port 3000)
   - Unified API endpoint
   - Rate limiting
   - Authentication

## Tech Stack

- **Runtime**: Node.js 20+
- **Framework**: NestJS
- **Language**: TypeScript
- **Database**: PostgreSQL 16
- **Cache**: Redis 7
- **Storage**: MinIO (S3-compatible)
- **Monorepo**: Turborepo

## Quick Start

```bash
# Install dependencies
npm install

# Start infrastructure
docker-compose up -d postgres redis minio

# Run migrations
npm run migrate

# Seed sample data
npm run seed

# Start all services in dev mode
npm run dev
```

## API Gateway

All services accessible via: `http://localhost:3000`

- `/api/games` - Game catalog
- `/api/lobby` - Lobby management
- `/api/sessions` - Game launching
- `/api/free-rounds` - Free spins
- `/api/content` - Assets

## Development

```bash
# Start specific service
npm run dev --filter=game-catalog

# Build all
npm run build

# Run tests
npm run test
```

## Provider Integration

Supports:
- Evolution Gaming
- Pragmatic Play
- NetEnt
- Play'n GO
- Push Gaming
- Hacksaw Gaming

## Features

✅ Game aggregation from 100+ providers
✅ AI-powered recommendations
✅ Seamless & transfer wallet protocols
✅ Dynamic lobby personalization
✅ Free rounds engine
✅ Multi-language & geo-blocking
✅ CDN asset delivery
✅ Circuit breaker & fallback

## License

MIT
