# White Label Engine

Multi-tenant white label platform for NexusGames gaming ecosystem.

## Features

### Tenant Management
- ✅ Tenant provisioning with subdomain support
- ✅ Custom domain management
- ✅ SSL certificate automation
- ✅ Resource quotas and limits
- ✅ Multi-tier subscription system
- ✅ Tenant isolation

### Customization Engine
- ✅ Brand management (logos, colors, typography)
- ✅ Theme builder with CSS variables
- ✅ Tailwind integration
- ✅ Asset management (images, documents, videos)
- ✅ Email & SMS template customization
- ✅ SEO configuration

### Configuration Management
- ✅ Feature flags
- ✅ Product catalog
- ✅ Pricing configuration
- ✅ Jurisdiction settings
- ✅ Multi-currency support
- ✅ Payment method configuration
- ✅ Compliance settings (KYC, AML, GDPR)

### API White-Labeling
- ✅ API key generation
- ✅ Rate limiting (per minute/hour/day)
- ✅ Usage tracking & analytics
- ✅ IP whitelisting
- ✅ Webhook support
- ✅ Granular permissions

## Tech Stack

- **Framework**: NestJS
- **Database**: PostgreSQL + TypeORM
- **Validation**: class-validator, class-transformer
- **Documentation**: Swagger/OpenAPI
- **Image Processing**: Sharp
- **Security**: bcrypt, helmet
- **Rate Limiting**: @nestjs/throttler

## Getting Started

### Prerequisites
- Node.js 20+
- PostgreSQL 16+
- npm or yarn

### Installation

```bash
npm install
```

### Configuration

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Update the environment variables with your configuration.

### Database Setup

```bash
# Create database
createdb white_label_engine

# Run migrations (auto-sync enabled in development)
npm run start:dev
```

### Development

```bash
npm run start:dev
```

The API will be available at:
- API: http://localhost:3000/api/v1
- Swagger Docs: http://localhost:3000/api/docs

## API Endpoints

### Tenants

```bash
# Create tenant
POST /api/v1/tenants
{
  "name": "My Casino",
  "slug": "my-casino",
  "subdomain": "mycasino",
  "ownerEmail": "owner@example.com",
  "ownerName": "John Doe",
  "tier": "STARTER"
}

# Get all tenants
GET /api/v1/tenants

# Get tenant by ID
GET /api/v1/tenants/:id

# Update tenant
PUT /api/v1/tenants/:id

# Activate tenant
POST /api/v1/tenants/:id/activate

# Suspend tenant
POST /api/v1/tenants/:id/suspend
```

### API Keys

```bash
# Create API key
POST /api/v1/api-keys
{
  "tenantId": "xxx",
  "name": "Production API Key",
  "scope": "FULL"
}

# Get tenant API keys
GET /api/v1/api-keys/tenant/:tenantId

# Get usage statistics
GET /api/v1/api-keys/:id/usage

# Revoke API key
POST /api/v1/api-keys/:id/revoke
```

### Using API Keys

Include API key in requests:

```bash
# Header method (recommended)
curl -H "X-API-Key: nxg_xxxxx.yyyyy" https://api.example.com/endpoint

# Bearer token method
curl -H "Authorization: Bearer nxg_xxxxx.yyyyy" https://api.example.com/endpoint
```

## Architecture

```
src/
├── modules/
│   ├── tenant/           # Tenant management
│   │   ├── entities/     # Database entities
│   │   ├── dto/          # Data transfer objects
│   │   ├── *.service.ts  # Business logic
│   │   └── *.controller.ts
│   └── api/              # API key management
│       ├── entities/
│       ├── guards/       # API key authentication
│       └── *.service.ts
├── shared/
│   └── database/         # Database configuration
├── app.module.ts
└── main.ts
```

## Database Schema

### Multi-Tenancy
All tables use shared schema with `tenant_id` column for isolation.

### Key Tables
- **tenants**: Tenant accounts
- **tenant_domains**: Custom domains & SSL
- **tenant_themes**: Branding & theming
- **tenant_configs**: Feature flags & settings
- **tenant_assets**: File uploads
- **tenant_api_keys**: API authentication
- **api_usage**: Usage analytics

## Resource Limits by Tier

| Feature | FREE | STARTER | PROFESSIONAL | ENTERPRISE |
|---------|------|---------|--------------|------------|
| Max Players | 100 | 1,000 | 10,000 | Unlimited |
| API Calls/Day | 1,000 | 10,000 | 100,000 | Unlimited |
| Storage (MB) | 100 | 1,000 | 10,000 | Unlimited |
| Custom Domains | 0 | 1 | 5 | Unlimited |
| Admin Users | 1 | 3 | 10 | Unlimited |

## Security

- API key authentication with bcrypt hashing
- Rate limiting per tenant
- IP whitelisting support
- CORS configuration
- Input validation
- SQL injection protection (TypeORM)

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

## Next Steps

- [ ] Next.js frontend builder
- [ ] Component library
- [ ] Page templates
- [ ] Documentation portal
- [ ] Developer sandbox

## License

MIT
