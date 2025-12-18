# WHITE LABEL ENGINE

## Purpose

Multi-tenant white label platform enabling rapid deployment of branded casino/gaming sites with customizable themes, domain management, API provisioning, billing, tenant onboarding, and complete brand isolation for the NexusGames platform.

## Architecture

- **Framework**: NestJS
- **Port**: 3000 (default)
- **Database**: PostgreSQL (TypeORM)
- **Queue System**: Bull (Redis-based)
- **Event Streaming**: Kafka
- **Authentication**: JWT with centralized auth service
- **API Prefix**: `/api/v1`
- **Documentation**: Swagger at `/api/docs`
- **Middleware**: Tenant resolution per request

## Key Modules

### Tenant Module
- Tenant (brand) creation and management
- Tenant configuration and settings
- Domain mapping (custom domains per tenant)
- Theme management (colors, logos, fonts)
- Asset management (logos, favicons, images)
- Multi-language support
- Tenant status (trial, active, suspended, cancelled)
- Tenant limits and quotas
- Feature flag management per tenant
- Tenant webhook configuration

### API Module
- API key generation and management
- API rate limiting per tenant
- API usage tracking and metering
- API documentation per tenant
- Tenant-specific API configurations
- API versioning
- Webhook delivery

### Provisioning Module
- Automated tenant provisioning
- Database schema creation per tenant
- Service configuration automation
- Infrastructure allocation
- DNS setup automation
- SSL certificate provisioning
- Environment variable injection

### Billing Module
- Subscription management
- Usage-based billing (API calls, players, transactions)
- Invoice generation
- Payment processing integration
- Billing cycle management
- Tiered pricing models
- Trial period management
- Overage charges

### Onboarding Module
- Tenant registration workflow
- Setup wizard
- Domain verification
- Brand asset upload
- Initial configuration
- Go-live checklist
- Training resources

### Admin Module
- Tenant approval workflow
- Global tenant management
- System-wide configuration
- Monitoring and analytics
- Support ticketing integration

### Health Module
- Service health monitoring
- Tenant health checks
- Dependency monitoring

## Database Entities

### Core Entities
- **Tenant** (`tenant.entity.ts`): Tenant profiles and status
- **TenantConfig** (`tenant-config.entity.ts`): Tenant-specific configurations
- **TenantDomain** (`tenant-domain.entity.ts`): Custom domain mappings
- **TenantTheme** (`tenant-theme.entity.ts`): Brand themes and styling
- **TenantAsset** (`tenant-asset.entity.ts`): Logos, images, files
- **TenantWebhook** (`tenant-webhook.entity.ts`): Webhook configurations

### API Management
- **TenantApiKey** (`tenant-api-key.entity.ts`): API keys per tenant
- **ApiUsage** (`api-usage.entity.ts`): API call tracking and metering

### Billing
- **Subscription** (`subscription.entity.ts`): Subscription plans
- **Invoice** (`invoice.entity.ts`): Generated invoices
- **UsageRecord** (`usage-record.entity.ts`): Usage metrics for billing

## Environment Variables

### Core Configuration
```bash
# Server
PORT=3000
NODE_ENV=production

# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=whitelabel_user
DB_PASSWORD=<secure_password>
DB_NAME=white_label_engine
DB_SSL=false

# Redis (Bull Queue)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=<redis_password>

# Kafka
KAFKA_BROKER=kafka:9092
KAFKA_CLIENT_ID=white-label-engine
KAFKA_GROUP_ID=white-label-consumer

# JWT
JWT_SECRET=<shared_jwt_secret>

# Auth Service
AUTH_SERVICE_URL=http://auth-service:3000
INTERNAL_API_KEY=<internal_key>

# CORS
CORS_ORIGIN=*

# Provisioning
AUTO_PROVISION_ENABLED=true
DEFAULT_DATABASE_SCHEMA_PREFIX=tenant_
DNS_PROVIDER=cloudflare
DNS_API_TOKEN=<cloudflare_token>
SSL_PROVIDER=letsencrypt
CDN_PROVIDER=cloudflare

# Billing
STRIPE_SECRET_KEY=<stripe_key>
STRIPE_WEBHOOK_SECRET=<webhook_secret>
BILLING_CYCLE=monthly
TRIAL_DAYS=14
DEFAULT_PLAN=starter

# Asset Storage
ASSET_STORAGE_PROVIDER=s3
ASSET_BUCKET_NAME=white-label-assets
ASSET_CDN_URL=https://cdn.yourdomain.com

# Limits
MAX_TENANTS=unlimited
MAX_API_CALLS_PER_HOUR=10000
MAX_DOMAINS_PER_TENANT=5
MAX_ASSET_SIZE_MB=10
```

## Dependencies

### Internal Services
- **Auth Service**: Centralized authentication
- **All Platform Services**: Provisioned per tenant (GamMatrix, Bonus Engine, Money Matrix, etc.)
- **Notification Gateway**: Tenant notifications
- **Data Hub**: Event streaming

### External Services
- **DNS Provider**: Cloudflare, Route53
- **SSL Provider**: Let's Encrypt, DigiCert
- **CDN**: Cloudflare, CloudFront
- **Payment Processor**: Stripe for billing
- **S3/MinIO**: Asset storage
- **PostgreSQL**: Tenant metadata
- **Redis**: Queue and caching
- **Kafka**: Event streaming

## API Endpoints

### Tenant Management
- `POST /api/v1/tenant` - Create tenant (onboarding)
- `GET /api/v1/tenant/:id` - Get tenant details
- `PUT /api/v1/tenant/:id` - Update tenant
- `DELETE /api/v1/tenant/:id` - Delete tenant
- `GET /api/v1/tenant/:id/status` - Get tenant status
- `PUT /api/v1/tenant/:id/status` - Update status (admin)

### Tenant Configuration
- `GET /api/v1/tenant/:id/config` - Get configuration
- `PUT /api/v1/tenant/:id/config` - Update configuration
- `GET /api/v1/tenant/:id/features` - Get feature flags
- `PUT /api/v1/tenant/:id/features` - Update features

### Domain Management
- `POST /api/v1/tenant/:id/domains` - Add custom domain
- `GET /api/v1/tenant/:id/domains` - List domains
- `DELETE /api/v1/tenant/:id/domains/:domainId` - Remove domain
- `POST /api/v1/tenant/:id/domains/:domainId/verify` - Verify domain ownership
- `POST /api/v1/tenant/:id/domains/:domainId/ssl` - Provision SSL

### Theme Management
- `GET /api/v1/tenant/:id/theme` - Get theme
- `PUT /api/v1/tenant/:id/theme` - Update theme
- `POST /api/v1/tenant/:id/assets` - Upload asset
- `GET /api/v1/tenant/:id/assets` - List assets
- `DELETE /api/v1/tenant/:id/assets/:assetId` - Delete asset

### API Key Management
- `POST /api/v1/api/keys` - Generate API key
- `GET /api/v1/api/keys` - List API keys
- `DELETE /api/v1/api/keys/:keyId` - Revoke API key
- `GET /api/v1/api/usage` - Get API usage stats

### Billing
- `GET /api/v1/billing/subscription` - Get subscription
- `PUT /api/v1/billing/subscription` - Update subscription
- `GET /api/v1/billing/invoices` - List invoices
- `GET /api/v1/billing/usage` - Current usage metrics
- `POST /api/v1/billing/payment-method` - Add payment method

### Onboarding
- `POST /api/v1/onboarding/register` - Start onboarding
- `PUT /api/v1/onboarding/step/:step` - Complete onboarding step
- `GET /api/v1/onboarding/status` - Onboarding progress

### Provisioning (Admin)
- `POST /api/v1/admin/provision/:tenantId` - Provision tenant infrastructure
- `POST /api/v1/admin/deprovision/:tenantId` - Deprovision tenant
- `GET /api/v1/admin/provisioning/:tenantId/status` - Provisioning status

### Webhooks
- `POST /api/v1/tenant/:id/webhooks` - Configure webhook
- `GET /api/v1/tenant/:id/webhooks` - List webhooks
- `DELETE /api/v1/tenant/:id/webhooks/:webhookId` - Delete webhook
- `POST /api/v1/tenant/:id/webhooks/:webhookId/test` - Test webhook

## Event Consumers

Consumes from Kafka:
- `tenant.provisioned` - Infrastructure ready
- `tenant.domain.verified` - Domain verified
- `tenant.payment.succeeded` - Billing payment
- `tenant.payment.failed` - Payment failure

## Event Producers

Publishes to Kafka:
- `tenant.created` - New tenant registered
- `tenant.activated` - Tenant went live
- `tenant.suspended` - Tenant suspended
- `tenant.cancelled` - Tenant cancelled
- `tenant.domain.added` - Custom domain added
- `tenant.theme.updated` - Theme changed
- `tenant.api.limit_exceeded` - API rate limit hit
- `tenant.billing.invoice_generated` - Invoice created

## Business Logic

### Tenant Provisioning Flow
```
1. Tenant registration (onboarding form)
2. Admin approval (if required)
3. Subscription setup (trial or paid)
4. Automated provisioning:
   - Create database schema
   - Generate API keys
   - Allocate resources
   - Configure services
5. Domain setup (if custom domain)
6. SSL certificate provisioning
7. CDN configuration
8. Send welcome email
9. Tenant status → Active
```

### Multi-Tenant Data Isolation

#### Database Level
```
Option 1: Separate database per tenant (highest isolation)
Option 2: Shared database, separate schema per tenant
Option 3: Shared schema with tenant_id column (current implementation)
```

#### Application Level
```
- TenantResolverMiddleware extracts tenant from:
  - Custom domain (DNS lookup)
  - X-Tenant-Id header
  - API key
  - Subdomain
- Tenant context stored in request
- All queries filtered by tenant_id automatically
```

### Billing Models

#### Subscription-Based
```
Plan: Starter ($99/month)
- Up to 1,000 players
- 10,000 API calls/day
- Standard support

Plan: Growth ($499/month)
- Up to 10,000 players
- 100,000 API calls/day
- Priority support

Plan: Enterprise (Custom)
- Unlimited players
- Unlimited API calls
- Dedicated support
```

#### Usage-Based
```
Base Fee: $99/month
+ $0.10 per active player
+ $0.01 per 1,000 API calls
+ $0.05 per transaction processed
```

#### Hybrid Model
```
Base subscription + overages
Example: Starter plan includes 1,000 players
Each additional 100 players = $10/month
```

### Domain Management

#### Domain Verification
```
1. Tenant adds custom domain (e.g., casino.example.com)
2. System generates verification token
3. Tenant adds DNS TXT record: _nexus-verify=<token>
4. System polls DNS for verification
5. Once verified, DNS CNAME record added
6. SSL certificate provisioned
7. CDN configured
8. Domain active
```

### Theme Customization

Configurable elements:
- Primary/secondary colors
- Font families
- Logo (header, footer, favicon)
- Background images
- Button styles
- Custom CSS injection

### API Rate Limiting

Per-tenant limits:
- Requests per minute
- Requests per hour
- Requests per day
- Burst allowance

Exceeded limits:
- `429 Too Many Requests`
- Upgrade prompt
- Contact sales link

## Security Features

### Tenant Isolation
- **TenantValidationGuard**: Enforces tenant context on all requests
- Database-level row filtering
- API key scoping
- Webhook signature verification

### Authentication
- JWT-based authentication
- Role-based access (tenant admin, super admin)
- API key authentication for integrations

### Data Protection
- Tenant data encrypted at rest
- Isolated backups per tenant
- GDPR compliance (data export, deletion)
- Audit logging

## Middleware

### TenantResolverMiddleware
```typescript
1. Extract tenant from request:
   - Check custom domain
   - Check X-Tenant-Id header
   - Check API key
   - Check subdomain
2. Load tenant from database
3. Validate tenant status (active)
4. Inject tenant context into request
5. Continue to route handler
```

## Queue Jobs

### Provisioning Queue
- Create tenant infrastructure
- Database schema setup
- Service configuration
- DNS setup
- SSL provisioning

### Billing Queue
- Invoice generation
- Usage aggregation
- Payment processing
- Dunning management (failed payments)

### Notification Queue
- Welcome emails
- Billing notifications
- System alerts
- Feature announcements

## Scheduled Jobs

### Daily Jobs
- **Usage Aggregation**: Calculate daily usage (01:00 UTC)
- **API Usage Reset**: Reset daily API limits (00:00 UTC)
- **Health Checks**: Check tenant service health (every hour)

### Monthly Jobs
- **Invoice Generation**: Generate monthly invoices (1st of month 00:00 UTC)
- **Subscription Renewal**: Process renewals (1st of month)
- **Usage Reports**: Send usage reports to tenants

## Monitoring & Metrics

### Key Metrics
- Total tenants
- Active tenants
- Trial tenants
- Suspended/cancelled tenants
- Total API calls across all tenants
- Average API calls per tenant
- Revenue (MRR, ARR)
- Churn rate
- Trial-to-paid conversion rate
- Average tenant lifetime value

### Health Checks
- `GET /health` - Service health
- Database connectivity
- Redis connectivity
- Kafka connectivity
- DNS provider availability

### Per-Tenant Monitoring
- API call volume
- Error rates
- Response times
- Active users
- Transaction volume

## Common Operations

### Create Tenant (Onboarding)
```bash
curl -X POST http://localhost:3000/api/v1/onboarding/register \
  -H "Content-Type: application/json" \
  -d '{
    "brandName": "SuperCasino",
    "email": "admin@supercasino.com",
    "password": "SecurePass123!",
    "subdomain": "supercasino",
    "plan": "starter"
  }'
```

### Update Theme
```bash
curl -X PUT http://localhost:3000/api/v1/tenant/tenant-uuid/theme \
  -H "Authorization: Bearer <admin_token>" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "primaryColor": "#FF6600",
    "secondaryColor": "#0066FF",
    "fontFamily": "Roboto"
  }'
```

### Add Custom Domain
```bash
curl -X POST http://localhost:3000/api/v1/tenant/tenant-uuid/domains \
  -H "Authorization: Bearer <admin_token>" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "domain": "casino.example.com"
  }'
```

### Generate API Key
```bash
curl -X POST http://localhost:3000/api/v1/api/keys \
  -H "Authorization: Bearer <admin_token>" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "name": "Production API Key",
    "permissions": ["read", "write"]
  }'
```

## Error Handling

Common errors:
- `400`: Invalid tenant configuration
- `401`: Authentication failure
- `403`: Tenant suspended or insufficient permissions
- `404`: Tenant not found
- `409`: Domain already in use
- `422`: Validation error (invalid subdomain, etc.)
- `429`: API rate limit exceeded
- `402`: Payment required (billing issue)
- `503`: Service unavailable (provisioning in progress)

## Deployment Notes

### Multi-Tenant Architecture
- Shared infrastructure with logical isolation
- Tenant context injected at middleware level
- All services tenant-aware

### Provisioning
- Automated provisioning reduces time to market
- Manual approval step for enterprise tenants
- Rollback capability for failed provisioning

### Scaling
- Horizontal scaling supported
- Database connection pooling
- Redis cluster for queue reliability
- CDN for static assets

### Backup & Recovery
- Per-tenant backup schedules
- Point-in-time recovery
- Tenant-specific restore

## Compliance

### GDPR
- Tenant data export
- Tenant data deletion
- Consent management per tenant
- Data processing agreements

### SLA
- 99.9% uptime guarantee
- Performance monitoring
- Automated failover
- Incident response

## Tenant Onboarding Checklist

- [ ] Register tenant account
- [ ] Choose subscription plan
- [ ] Configure brand (logo, colors)
- [ ] Set up custom domain (optional)
- [ ] Generate API keys
- [ ] Configure webhooks
- [ ] Upload initial content
- [ ] Test payment integration
- [ ] Review legal/compliance docs
- [ ] Go live

## Future Enhancements

- Tenant marketplace (plugins, themes)
- White-label mobile app builder
- Advanced analytics per tenant
- Multi-region deployment
- Tenant-specific feature flags via UI
- Self-service provisioning (no approval)
- Reseller/agency program
- Template library for quick setup
- A/B testing framework per tenant
- Integrated help desk per tenant
