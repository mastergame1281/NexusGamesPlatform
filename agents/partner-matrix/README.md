# PartnerMatrix - Affiliate & Agent Management System

## Overview

PartnerMatrix is a comprehensive affiliate and agent management system inspired by EveryMatrix's platform. It provides complete functionality for managing affiliates, tracking referrals, calculating commissions, and processing payments.

## Features

### 1. Affiliate Management
- Self-service registration portal
- KYC verification workflow
- Multi-tier affiliate hierarchy
- Parent-child relationships
- Unlimited sub-affiliate levels

### 2. Agent Management
- Master agent & sub-agent structure
- Credit line management
- Credit allocation and cascading
- Risk management per agent level
- Territory and hierarchy management

### 3. Tracking System
- Click tracking with unique IDs
- Impression tracking
- Player attribution (multi-channel)
- Cross-device tracking
- Cookie and fingerprint-based attribution
- 30-day attribution window

### 4. Commission Engine
- **Revenue Share**: Tiered rates, negative carryover
- **CPA**: One-time payments for new players
- **Hybrid**: Combined CPA + RevShare models
- **Turnover**: Commission on bet volume
- Product-specific rates
- High-roller exclusions
- Custom deal structures

### 5. Marketing Tools
- Banner generation with tracking
- Landing page builder
- Link generator (deep linking)
- Tracking URL creation
- Marketing material library
- Performance analytics per material

### 6. Reporting & Analytics
- Real-time dashboards
- Player reports
- Commission reports
- Performance metrics
- Geographic analysis
- Product breakdown
- Conversion funnel tracking

### 7. Payment Processing
- Automated payment generation
- Multiple payment methods
- Multi-currency support
- Commission settlements
- Payment history
- Invoice generation

### 8. Communication System
- Internal messaging
- Notifications
- Broadcast capabilities
- Email integration ready
- Push notification support

### 9. Fraud Prevention
- Click fraud detection
- IP-based rate limiting
- Conversion fraud checks
- Pattern recognition
- Automated fraud logging
- Suspicious activity alerts

### 10. Integration Layer
- Webhooks for external systems
- REST API endpoints
- Integration with GamMatrix Core
- Integration with Casino Engine
- Integration with Money Matrix
- Real-time event streaming

## Technical Stack

- **Framework**: NestJS (TypeScript)
- **Database**: PostgreSQL with Prisma ORM
- **Caching**: Redis
- **Queue**: Bull (Redis-based)
- **API Documentation**: Swagger/OpenAPI
- **Events**: EventEmitter2
- **Scheduling**: @nestjs/schedule

## Installation

```bash
# Install dependencies
npm install

# Setup environment
cp .env.example .env

# Generate Prisma client
npm run generate

# Run migrations
npm run migrate

# Start development server
npm run start:dev
```

## Environment Variables

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/partnermatrix"

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Application
PORT=3008

# Tracking
COOKIE_LIFETIME=2592000
ATTRIBUTION_WINDOW=2592000

# Commission
COMMISSION_CALC_SCHEDULE="0 0 * * *"
SETTLEMENT_DAY=15
MIN_PAYOUT_AMOUNT=100

# Fraud Prevention
MAX_CLICKS_PER_IP=100
MAX_CLICKS_PER_HOUR=1000

# Integrations
GAMMATRIX_CORE_URL=http://localhost:3001
CASINO_ENGINE_URL=http://localhost:3002
ODDS_MATRIX_URL=http://localhost:3005
```

## API Endpoints

### Affiliates
- `POST /affiliates` - Register new affiliate
- `GET /affiliates` - List all affiliates
- `GET /affiliates/:id` - Get affiliate details
- `PATCH /affiliates/:id` - Update affiliate
- `POST /affiliates/:id/activate` - Activate affiliate
- `GET /affiliates/:id/hierarchy` - Get hierarchy tree

### Tracking
- `POST /tracking/click` - Track affiliate click
- `POST /tracking/impression` - Track impression
- `POST /tracking/registration` - Track player registration
- `GET /tracking/attribution/:playerId` - Get attribution

### Commissions
- `POST /commissions/calculate` - Calculate commission
- `GET /commissions` - List commissions
- `GET /commissions/summary/:affiliateId/:period` - Get summary
- `POST /commissions/deals` - Create commission deal

### Agents
- `POST /agents` - Create agent
- `GET /agents/:id/hierarchy` - Get agent hierarchy
- `POST /agents/:id/credit/allocate` - Allocate credit
- `POST /agents/:id/credit/cascade` - Cascade credits

### Marketing
- `POST /marketing/banners` - Create banner
- `POST /marketing/landing-pages` - Create landing page
- `POST /marketing/links/generate` - Generate tracking link

### Reports
- `GET /reports/dashboard/:affiliateId` - Get dashboard data
- `GET /reports/players/:affiliateId` - Player report
- `GET /reports/commissions/:affiliateId/:period` - Commission report

### Payments
- `POST /payments` - Create payment
- `GET /payments/affiliate/:affiliateId` - Get payments
- `PATCH /payments/:id/process` - Process payment

## Database Schema

The system uses PostgreSQL with the following main tables:

- `affiliates` - Affiliate/agent accounts
- `commission_deals` - Commission configurations
- `tracking_clicks` - Click tracking data
- `player_attribution` - Player-affiliate mapping
- `commissions` - Calculated commissions
- `agent_credits` - Agent credit lines
- `marketing_materials` - Marketing assets
- `payments` - Payment records
- `messages` - Internal messages
- `notifications` - System notifications
- `fraud_logs` - Fraud detection logs

## Commission Models

### Revenue Share
```typescript
{
  dealType: 'REVENUE_SHARE',
  revSharePercentage: 30,
  negativeCarryover: true,
  tieredRates: [
    { from: 0, to: 10000, rate: 25 },
    { from: 10000, to: 50000, rate: 30 },
    { from: 50000, to: null, rate: 35 }
  ]
}
```

### CPA
```typescript
{
  dealType: 'CPA',
  cpaAmount: 150,
  currency: 'USD'
}
```

### Hybrid
```typescript
{
  dealType: 'HYBRID',
  hybridConfig: {
    cpaEnabled: true,
    cpaAmount: 100,
    revSharePercentage: 20
  }
}
```

## Architecture

```
┌─────────────────────────────────────┐
│         PartnerMatrix API           │
├─────────────────────────────────────┤
│  Affiliate  │  Agent  │  Tracking   │
├─────────────────────────────────────┤
│ Commission  │ Marketing │  Payment  │
├─────────────────────────────────────┤
│  Reporting  │   Fraud   │Integration│
└─────────────────────────────────────┘
           │
           ├─── PostgreSQL (Prisma)
           ├─── Redis (Cache & Queue)
           └─── External Integrations
```

## Testing

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov
```

## Deployment

```bash
# Build
npm run build

# Run production
npm run start:prod
```

## Integration Examples

### Player Registration Webhook
```typescript
POST /integrations/player-registration
{
  "playerId": "player-123",
  "affiliateId": "aff-456",
  "clickId": "click-789"
}
```

### Commission Calculation
```typescript
POST /commissions/calculate
{
  "playerId": "player-123",
  "period": "2024-01",
  "activity": {
    "grossRevenue": 1000,
    "netRevenue": 950,
    "deposits": 500,
    "withdrawals": 100,
    "isNewPlayer": false,
    "isHighRoller": false,
    "productBreakdown": [
      { "product": "slots", "ggr": 800, "ngr": 760 },
      { "product": "live-casino", "ggr": 200, "ngr": 190 }
    ]
  }
}
```

## License

MIT

## Support

For issues and questions, please contact the development team.
