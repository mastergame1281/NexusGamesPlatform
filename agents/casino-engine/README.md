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

## API Access

**Production & Local Development:**
All casino APIs accessed via Kong Gateway:
- **Base URL**: `http://localhost:8000/casino/`
- **Example**: `GET http://localhost:8000/casino/games`

**Routes:**
- `/casino/games` - Game catalog
- `/casino/lobby` - Lobby management
- `/casino/sessions` - Game launching
- `/casino/free-rounds` - Free spins
- `/casino/content` - Assets

**Direct Service Access (Debugging Only):**
- Game Catalog: `http://localhost:3001`
- Provider Integration: `http://localhost:3002`
- Lobby Service: `http://localhost:3003`
- Session Service: `http://localhost:3004`
- Free Rounds: `http://localhost:3005`
- Content Service: `http://localhost:3006`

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
