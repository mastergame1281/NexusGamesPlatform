# GamMatrix Core - Player Account Management Engine

Enterprise-grade PAM system for iGaming platforms with multi-tenancy, wallet management, and compliance features.

## Features

### Player Management
- Multi-tenant player accounts
- KYC/AML verification workflow
- Player segmentation & VIP tiers
- Responsible gambling limits
- Document management

### Wallet System
- Multi-currency support
- Real money & bonus wallets
- Pending withdrawal management
- Transaction history
- Balance reservations

### Session Management
- JWT authentication
- Multi-device sessions
- Geo-tracking
- Session analytics

### Audit & Compliance
- Complete audit trail
- Action logging
- Compliance reporting
- GDPR compliance

### API Layer
- REST APIs
- GraphQL Federation
- WebSocket support
- gRPC for inter-service communication

## Tech Stack

- **Framework**: NestJS
- **Database**: PostgreSQL with TypeORM
- **Cache**: Redis
- **Message Queue**: Kafka
- **API**: REST, GraphQL, gRPC
- **Auth**: JWT with Passport

## Getting Started

### Prerequisites
- Node.js 20+
- PostgreSQL 16+
- Redis 7+
- Kafka (optional for development)

### Installation

```bash
npm install
```

### Configuration

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

### Database Setup

```bash
# Run migrations
npm run migration:run
```

### Development

```bash
# Start with docker-compose
docker-compose up

# Or run locally
npm run start:dev
```

### API Documentation

- Swagger: http://localhost:3000/api/docs
- GraphQL Playground: http://localhost:3000/graphql

## Architecture

```
src/
├── modules/
│   ├── auth/          # Authentication & authorization
│   ├── player/        # Player management
│   ├── wallet/        # Wallet operations
│   ├── transaction/   # Transaction processing
│   ├── session/       # Session management
│   ├── audit/         # Audit logging
│   └── kyc/          # KYC verification
├── shared/
│   ├── database/      # Database utilities
│   ├── redis/         # Redis service
│   └── kafka/         # Kafka messaging
└── main.ts
```

## API Endpoints

### Authentication
- `POST /auth/register` - Register player
- `POST /auth/login` - Login
- `POST /auth/refresh` - Refresh token
- `POST /auth/logout` - Logout

### Players
- `GET /players/:id` - Get player
- `PUT /players/:id` - Update player
- `PUT /players/:id/suspend` - Suspend player
- `DELETE /players/:id` - Delete player

### Wallets
- `GET /wallets/player/:playerId` - Get player wallets
- `GET /wallets/:id/balance` - Get balance
- `POST /wallets/:id/reserve` - Reserve funds
- `POST /wallets/:id/release` - Release funds

### Transactions
- `GET /transactions/wallet/:walletId` - Get transactions
- `GET /transactions/:id` - Get transaction

### KYC
- `GET /kyc/player/:playerId` - Get KYC documents
- `PUT /kyc/:id/verify` - Verify document
- `PUT /kyc/:id/reject` - Reject document

## Testing

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Coverage
npm run test:cov
```

## Deployment

```bash
# Build
npm run build

# Production
npm run start:prod
```

## License

MIT
