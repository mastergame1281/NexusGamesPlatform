# PARTNER MATRIX

## Purpose

Comprehensive Affiliate & Agent Management System handling partner onboarding, click/conversion tracking, commission calculations, marketing asset management, reporting, payment processing, fraud detection, and multi-tier referral structures for the NexusGames platform.

## Architecture

- **Framework**: NestJS
- **Port**: 3008
- **Database**: Prisma ORM (PostgreSQL)
- **Queue System**: Bull (Redis-based)
- **Event Streaming**: Kafka
- **Scheduling**: NestJS Schedule
- **Authentication**: JWT with centralized auth service
- **Documentation**: Swagger at `/api`
- **Security**: Helmet, Cookie Parser, Compression

## Key Modules

### Affiliate Module
- Affiliate registration and onboarding
- Multi-tier affiliate structures
- Affiliate profile management
- Status management (pending, active, suspended, banned)
- Performance tracking
- Tier-based commission structures
- Sub-affiliate management

### Agent Module
- Agent onboarding (B2B partners)
- Agent hierarchy management
- White-label agent support
- Agent-specific player pools
- Custom commission agreements
- Revenue share models
- CPA (Cost Per Acquisition) models

### Tracking Module
- Click tracking with unique tracking codes
- Conversion tracking (registration, first deposit, player activity)
- Attribution models (first-click, last-click, multi-touch)
- Cookie-based tracking
- UTM parameter support
- Traffic source analysis
- Conversion funnel analytics
- Player lifetime value (LTV) tracking

### Postback Module
- Postback URL configuration per affiliate
- Real-time event notifications (registration, deposit, withdrawal)
- Customizable postback parameters
- Retry logic with exponential backoff
- Success/failure logging
- Postback testing tools
- Security (signed postbacks)

### Commission Module
- Commission calculation engine
- Multiple commission models (CPA, Revenue Share, Hybrid)
- Tiered commission structures
- Negative carryover handling
- Commission adjustments and corrections
- Commission holds (pending KYC, fraud review)
- Currency conversion
- Commission approval workflow

### Marketing Module
- Marketing asset library (banners, landing pages, links)
- Creative management
- A/B testing for assets
- Performance tracking per asset
- Dynamic link generation
- Deep linking support
- Promotional campaign management

### Reporting Module
- Real-time performance dashboards
- Custom report generation
- Player activity reports
- Financial reports (earnings, payments)
- Traffic source analysis
- Conversion reports
- Commission statements
- Exportable reports (CSV, Excel, PDF)

### Payment Module
- Affiliate/agent payout management
- Payment method configuration (bank transfer, e-wallet, crypto)
- Payment scheduling (weekly, bi-weekly, monthly)
- Minimum payout thresholds
- Payment history tracking
- Tax document management (W9, 1099)
- Multi-currency payments

### Communication Module
- Messaging system (platform to partner)
- Email notifications
- Newsletter management
- Announcement broadcasting
- In-app notifications
- Template management

### Fraud Module
- Multi-accounting detection
- Invalid traffic detection
- Self-referral detection
- Click fraud prevention
- Cookie stuffing detection
- Incentivized traffic detection
- Quality score tracking

### Integration Module
- Third-party tracking platform integration (HasOffers, Cake, etc.)
- CRM integration
- Analytics platform integration (Google Analytics)
- Payment processor integration

### Internal Module
- Internal service endpoints
- Service-to-service communication
- Health checks

### Admin Module
- Partner approval workflow
- Commission adjustment tools
- Fraud review dashboard
- System configuration
- Reporting and analytics

### Audit Module
- Complete audit trail
- Action logging
- Compliance reporting

## Database Entities

### Core Entities (Prisma Schema)
- **Affiliate**: Affiliate profiles and status
- **Agent**: Agent profiles and contracts
- **Click**: Click tracking records
- **Conversion**: Conversion events (registration, deposit)
- **Commission**: Commission records
- **Payment**: Payout transactions
- **PostbackConfig**: Postback URL configurations
- **MarketingAsset**: Banners, links, landing pages
- **Report**: Generated reports
- **FraudCheck**: Fraud detection results

Note: Using Prisma ORM, schema defined in `prisma/schema.prisma`

## Environment Variables

### Core Configuration
```bash
# Server
PORT=3008
NODE_ENV=production

# Database (Prisma)
DATABASE_URL=postgresql://user:password@localhost:5432/partner_matrix

# Redis (Bull Queue)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=<redis_password>

# Kafka
KAFKA_BROKER=kafka:9092
KAFKA_CLIENT_ID=partner-matrix
KAFKA_GROUP_ID=partner-matrix-consumer

# JWT
JWT_SECRET=<shared_jwt_secret>

# Auth Service
AUTH_SERVICE_URL=http://auth-service:3000
INTERNAL_API_KEY=<internal_key>

# CORS
CORS_ORIGINS=https://partners.yourdomain.com,https://admin.yourdomain.com

# Commission Settings
DEFAULT_CPA_AMOUNT=100
DEFAULT_REVENUE_SHARE_PERCENT=25
NEGATIVE_CARRYOVER_ENABLED=true
MIN_PAYOUT_THRESHOLD=100
COMMISSION_APPROVAL_REQUIRED=true

# Tracking
COOKIE_LIFETIME_DAYS=30
TRACKING_DOMAIN=track.yourdomain.com
DEFAULT_ATTRIBUTION_MODEL=LAST_CLICK

# Fraud Detection
FRAUD_CHECK_ENABLED=true
MAX_CLICKS_PER_IP_HOUR=100
MAX_CONVERSIONS_PER_IP_DAY=5

# Payment
PAYMENT_SCHEDULE=MONTHLY
PAYMENT_DAY=15
PAYMENT_METHODS=BANK_TRANSFER,PAYPAL,SKRILL,CRYPTO

# External Services
MAXMIND_LICENSE_KEY=<maxmind_key>
POSTBACK_TIMEOUT_MS=5000
POSTBACK_MAX_RETRIES=3
```

## Dependencies

### Internal Services
- **Auth Service**: Authentication and authorization
- **GamMatrix Core**: Player registration and activity data
- **Money Matrix**: Transaction data for commission calculation
- **Data Hub**: Event streaming and analytics
- **Notification Gateway**: Partner notifications

### External Services
- **MaxMind**: IP geolocation and fraud detection
- **Payment Processors**: PayPal, Skrill, bank integrations
- **Email Service**: Transactional and marketing emails
- **PostgreSQL**: Data persistence
- **Redis**: Queue and caching
- **Kafka**: Event streaming

## API Endpoints

### Affiliate Management
- `POST /affiliates/register` - Affiliate registration
- `GET /affiliates/profile` - Get affiliate profile
- `PUT /affiliates/profile` - Update profile
- `GET /affiliates/stats` - Performance statistics
- `GET /affiliates/sub-affiliates` - List sub-affiliates

### Agent Management
- `POST /agents/register` - Agent registration (admin approval)
- `GET /agents/:id` - Get agent details
- `PUT /agents/:id/contract` - Update agent contract (admin)
- `GET /agents/:id/players` - List agent's players

### Tracking
- `GET /tracking/click` - Track click (redirect)
- `POST /tracking/conversion` - Track conversion (internal)
- `GET /tracking/stats/:partnerId` - Tracking statistics
- `GET /tracking/links` - Get tracking links

### Postback
- `POST /postback/configure` - Configure postback URL
- `GET /postback/logs` - View postback logs
- `POST /postback/test` - Test postback URL

### Commission
- `GET /commissions/pending` - Pending commissions
- `GET /commissions/history` - Commission history
- `GET /commissions/statement` - Monthly statement
- `POST /commissions/:id/approve` - Approve commission (admin)
- `POST /commissions/:id/adjust` - Adjust commission (admin)

### Marketing
- `GET /marketing/assets` - List marketing assets
- `POST /marketing/assets/generate-link` - Generate tracking link
- `GET /marketing/assets/:id/performance` - Asset performance

### Reporting
- `GET /reports/dashboard` - Real-time dashboard data
- `POST /reports/generate` - Generate custom report
- `GET /reports/:id/download` - Download report

### Payment
- `GET /payments/upcoming` - Upcoming payments
- `GET /payments/history` - Payment history
- `POST /payments/:id/request` - Request payout
- `PUT /payments/method` - Update payment method

### Admin
- `GET /admin/affiliates/pending` - Pending approvals
- `POST /admin/affiliates/:id/approve` - Approve affiliate
- `POST /admin/affiliates/:id/suspend` - Suspend affiliate
- `GET /admin/fraud/alerts` - Fraud alerts
- `POST /admin/fraud/:id/resolve` - Resolve fraud case

## Event Consumers

Consumes from Kafka:
- `gammatrix.player.registered` - Track conversions
- `money.deposit.completed` - Calculate commissions
- `money.withdrawal.completed` - Negative carryover tracking
- `bonus.bonus.claimed` - Bonus attribution
- `game.round.completed` - Revenue calculation

## Event Producers

Publishes to Kafka:
- `partner.affiliate.registered` - New affiliate signup
- `partner.affiliate.approved` - Affiliate approved
- `partner.click.tracked` - Click tracked
- `partner.conversion.tracked` - Conversion occurred
- `partner.commission.calculated` - Commission generated
- `partner.commission.paid` - Payment processed
- `partner.fraud.detected` - Fraud alert

## Business Logic

### Commission Calculation

#### CPA (Cost Per Acquisition)
```
Commission = Fixed Amount per Qualified Player
Qualified = First Deposit >= Minimum Amount
```

#### Revenue Share
```
Commission = (Net Gaming Revenue - Bonuses - Chargebacks) × Percentage
Net Gaming Revenue = Total Bets - Total Wins
```

#### Hybrid Model
```
Commission = CPA (first month) + Revenue Share (subsequent months)
```

#### Tiered Structure
```
Tier 1: 1-10 players = 25% revenue share
Tier 2: 11-50 players = 30% revenue share
Tier 3: 51+ players = 35% revenue share
```

### Negative Carryover
```
If Month 1: Revenue Share = -$500 (player won more than deposited)
Then Month 2: Carryover = -$500
Month 2 Revenue Share: $300
Net Commission: $300 - $500 = -$200 (carry to next month)
```

### Attribution Model

#### Last-Click Attribution
```
Credit given to the last tracking link clicked before conversion
```

#### First-Click Attribution
```
Credit given to the first tracking link that brought the player
```

#### Multi-Touch Attribution
```
Credit split among all touchpoints in the conversion path
```

### Fraud Detection

#### Click Fraud
- Excessive clicks from single IP
- Bot detection (user agent analysis)
- Time-based patterns (too fast, too regular)

#### Conversion Fraud
- Self-referrals (same device fingerprint)
- Multi-accounting
- Incentivized traffic (players only sign up for bonuses)

### Postback Flow
```
1. Event occurs (e.g., player deposits)
2. Look up affiliate's postback configuration
3. Build postback URL with parameters
4. Sign URL (HMAC)
5. Send HTTP POST/GET request
6. Retry on failure (max 3 attempts)
7. Log result
```

## Security Features

### Authentication
- JWT-based authentication
- Role-based access (affiliate, agent, admin)
- API key for external integrations

### Postback Security
- HMAC signature verification
- IP whitelisting
- Timestamp validation
- SSL/TLS required

### Fraud Prevention
- Device fingerprinting
- IP reputation checks
- Behavioral analysis
- Manual review queue

### Data Protection
- PII encryption
- GDPR compliance
- Access logging
- Secure document storage

## Queue Jobs

### Commission Calculation Queue
- Daily commission calculations
- Player activity aggregation
- Revenue share calculations
- CPA qualification checks

### Payment Processing Queue
- Monthly payment generation
- Payment method validation
- Payout execution
- Payment confirmation

### Postback Queue
- Real-time postback delivery
- Retry failed postbacks
- Batch postbacks

### Fraud Detection Queue
- Click analysis
- Conversion validation
- Pattern detection
- Risk scoring

## Scheduled Jobs

### Daily Jobs
- **Commission Calculation**: Calculate daily commissions (02:00 UTC)
- **Fraud Check**: Analyze yesterday's traffic (03:00 UTC)
- **Click Cleanup**: Archive old click records (04:00 UTC)

### Weekly Jobs
- **Performance Reports**: Generate weekly reports (Monday 08:00 UTC)
- **Affiliate Leaderboard**: Update top performers

### Monthly Jobs
- **Payment Generation**: Create monthly payments (1st of month 00:00 UTC)
- **Commission Statements**: Generate statements (1st of month)
- **Negative Carryover**: Apply carryover to next month
- **Tier Recalculation**: Update affiliate tiers based on performance

## Monitoring & Metrics

### Key Metrics
- Total affiliates/agents
- Active partners
- Click-through rate (CTR)
- Conversion rate
- Average commission per affiliate
- Payment volume
- Fraud detection rate
- Postback success rate
- Player LTV by affiliate

### Health Checks
- `GET /health` - Service health
- Database connectivity
- Redis connectivity
- Kafka connectivity
- External service availability

### Alerts
- High fraud score traffic
- Failed postback delivery
- Commission calculation errors
- Payment processing failures
- Unusual traffic patterns

## Integration Patterns

### Tracking Pixel
```html
<img src="https://track.yourdomain.com/pixel?aff_id=123&sub_id=campaign1" width="1" height="1" />
```

### Deep Linking
```
https://yourdomain.com/register?btag=affiliate123_campaign1
```

### Postback URL Example
```
https://affiliate-platform.com/postback?
  transaction_id={transaction_id}&
  player_id={player_id}&
  amount={amount}&
  currency={currency}&
  event={event_type}&
  signature={hmac_signature}
```

## Common Operations

### Register as Affiliate
```bash
curl -X POST http://localhost:3008/affiliates/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "affiliate@example.com",
    "password": "SecurePass123!",
    "companyName": "Affiliate Corp",
    "website": "https://affiliatecorp.com",
    "trafficSources": ["SEO", "PPC", "Social Media"]
  }'
```

### Track Click (Redirect)
```bash
curl -X GET "http://localhost:3008/tracking/click?aff_id=123&sub_id=campaign1"
# Redirects to main site with tracking cookie set
```

### Generate Tracking Link
```bash
curl -X POST http://localhost:3008/marketing/assets/generate-link \
  -H "Authorization: Bearer <affiliate_token>" \
  -d '{
    "campaignId": "summer-promo",
    "subId": "facebook-ads"
  }'
```

### Get Commission Statement
```bash
curl -X GET http://localhost:3008/commissions/statement?month=2025-01 \
  -H "Authorization: Bearer <affiliate_token>"
```

## Error Handling

Common errors:
- `400`: Invalid affiliate credentials or parameters
- `401`: Authentication failure
- `403`: Affiliate suspended or not approved
- `404`: Affiliate or resource not found
- `409`: Duplicate registration
- `422`: Commission calculation error
- `500`: Internal processing error

## Deployment Notes

### Database Migrations
- Use Prisma migrations: `npx prisma migrate deploy`
- Backup database before migrations

### High Availability
- Deploy multiple instances
- Redis cluster for queue reliability
- Database replication

### Data Retention
- Click data: 90 days
- Conversion data: Indefinite
- Commission records: 7 years (compliance)
- Postback logs: 30 days

## Compliance & Regulatory

### Tax Compliance
- W9/W8 form collection (US partners)
- 1099 generation (US partners earning >$600)
- EU VAT handling
- Tax reporting integration

### GDPR
- Right to access partner data
- Right to deletion
- Consent management
- Data export functionality

### Anti-Fraud
- Terms of service enforcement
- Traffic quality monitoring
- Clawback provisions
- Partner agreement compliance

## Reporting Capabilities

### Standard Reports
- Daily Performance Report
- Monthly Commission Statement
- Traffic Source Analysis
- Player LTV Report
- Conversion Funnel Report
- Postback Success Report

### Custom Reports
- Date range selection
- Metric selection
- Grouping (by campaign, traffic source, etc.)
- Export formats (CSV, Excel, PDF)
- Scheduled delivery

## Future Enhancements

- Machine learning for fraud detection
- Real-time commission updates
- Mobile app for affiliates
- Advanced A/B testing platform
- Influencer program management
- Social media integration
- Automated creative generation
- Blockchain-based transparent commission tracking
- AI-powered partner recommendations
- Advanced attribution modeling (algorithmic)
