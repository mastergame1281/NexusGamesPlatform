# White Label Engine - Architecture

## System Overview

The White Label Engine is a multi-tenant platform built to enable rapid deployment of white-labeled gaming platforms. It provides complete tenant isolation, customization capabilities, and API white-labeling features.

## Architecture Principles

### 1. Multi-Tenancy
- **Shared Schema Approach**: Single database with `tenant_id` column isolation
- **Benefits**: Cost-effective, simpler to manage, excellent performance
- **Isolation**: Row-level security through tenant_id filtering
- **Scaling**: Horizontal scaling with stateless application servers

### 2. Modular Design
```
white-label-engine/
├── backend (NestJS)
│   ├── modules/
│   │   ├── tenant/      # Tenant management
│   │   └── api/         # API key management
│   └── shared/
│       └── database/    # DB configuration
└── frontend (Next.js)
    ├── app/             # Pages & layouts
    ├── components/      # Reusable components
    └── lib/             # Utilities & API client
```

### 3. Tech Stack

#### Backend
- **Framework**: NestJS (Node.js + TypeScript)
- **Database**: PostgreSQL 16+ with TypeORM
- **Validation**: class-validator, class-transformer
- **Documentation**: Swagger/OpenAPI
- **Security**: bcrypt, helmet, CORS
- **Rate Limiting**: @nestjs/throttler
- **Image Processing**: Sharp

#### Frontend
- **Framework**: Next.js 14 (React 18)
- **Styling**: Tailwind CSS + CSS Variables
- **State Management**: Zustand
- **Data Fetching**: TanStack Query
- **Forms**: React Hook Form + Zod
- **Drag & Drop**: dnd-kit
- **Icons**: Lucide React

## Database Architecture

### Multi-Tenant Schema

All entities include `tenant_id` for isolation:

```sql
CREATE TABLE tenants (
  id UUID PRIMARY KEY,
  name VARCHAR NOT NULL,
  slug VARCHAR UNIQUE NOT NULL,
  subdomain VARCHAR UNIQUE NOT NULL,
  status VARCHAR NOT NULL,
  tier VARCHAR NOT NULL,
  -- ... other fields
);

CREATE INDEX idx_tenant_id ON players(tenant_id);
CREATE INDEX idx_tenant_id ON wallets(tenant_id);
-- Indexes on all tenant_id columns for performance
```

### Key Entities

#### Tenant Management
- `tenants`: Core tenant information
- `tenant_domains`: Custom domains & SSL certificates
- `tenant_themes`: Branding & customization
- `tenant_configs`: Feature flags & settings
- `tenant_assets`: Uploaded files & images

#### API White-Labeling
- `tenant_api_keys`: API authentication keys
- `api_usage`: Usage tracking & analytics

### Relationships

```
Tenant
├── 1:N → TenantDomain
├── 1:1 → TenantTheme
├── 1:1 → TenantConfig
├── 1:N → TenantAsset
└── 1:N → TenantApiKey
```

## API Architecture

### RESTful Design

All endpoints follow REST conventions:

```
/api/v1/tenants                 # CRUD tenants
/api/v1/tenants/:id/activate    # Actions
/api/v1/tenants/:id/theme       # Nested resources
/api/v1/api-keys                # API key management
```

### Authentication & Authorization

#### API Key Authentication
```typescript
// Guard checks for API key in:
// 1. Authorization: Bearer {key}
// 2. X-API-Key: {key}
// 3. ?api_key={key}

@UseGuards(ApiKeyGuard)
async protectedEndpoint() {
  // request.tenantId automatically populated
}
```

#### Rate Limiting
- Per-minute: Configurable per API key
- Per-hour: Configurable per API key
- Per-day: Configurable per API key
- Response headers: X-RateLimit-Remaining

### Request Flow

```
Client Request
  ↓
API Key Guard
  ↓ (Validate API key)
Rate Limit Check
  ↓ (Check limits)
Controller
  ↓
Service Layer
  ↓ (Business logic)
Repository/TypeORM
  ↓ (Data access with tenant_id filter)
Database
  ↓
Response + Usage Logging
```

## Frontend Architecture

### Next.js App Router

```
app/
├── layout.tsx           # Root layout
├── providers.tsx        # React Query, etc.
├── page.tsx            # Redirect to dashboard
└── dashboard/
    ├── page.tsx        # Dashboard
    ├── tenants/
    │   ├── page.tsx    # Tenant list
    │   ├── new/        # Create tenant
    │   └── [id]/       # Tenant details
    └── api-keys/
        └── page.tsx    # API key management
```

### Component Structure

```
components/
├── ui/                 # Reusable UI components
│   ├── Button.tsx
│   ├── Input.tsx
│   └── Badge.tsx
├── tenant/            # Tenant-specific components
│   ├── TenantCard.tsx
│   ├── TenantForm.tsx
│   └── ThemeBuilder.tsx
└── layout/            # Layout components
    ├── Header.tsx
    └── Sidebar.tsx
```

### State Management

- **Server State**: TanStack Query (API data)
- **Client State**: Zustand (UI state, preferences)
- **Form State**: React Hook Form

### Theming System

Dynamic theming via CSS variables:

```css
:root {
  --color-primary: #3b82f6;
  --color-secondary: #8b5cf6;
  /* ... */
}

/* Loaded per-tenant from database */
```

Tailwind config references CSS variables:

```javascript
theme: {
  colors: {
    primary: 'var(--color-primary)',
  }
}
```

## Customization Engine

### Theme Builder

1. **Color Scheme**: 13 customizable colors
2. **Typography**: Font families, sizes, weights
3. **Layout**: Border radius, spacing, container widths
4. **Custom CSS**: Additional styling

### Asset Management

```
uploads/
└── tenants/
    └── {tenant-id}/
        ├── logo.png
        ├── favicon.ico
        ├── logo_thumbnail.png
        └── logo_small.png
```

Features:
- Image optimization with Sharp
- Automatic variation generation
- File type validation
- Size limits (10MB)

### Configuration System

```typescript
TenantConfig {
  featureFlags: { ... },
  pricing: { ... },
  limits: { ... },
  jurisdictions: { ... },
  languages: { ... },
  currencies: { ... },
  paymentMethods: { ... },
  compliance: { ... },
}
```

## Security Architecture

### Multi-Tenant Isolation

1. **Database Level**: Always filter by tenant_id
2. **Application Level**: Guards validate tenant access
3. **API Level**: API keys scoped to tenant

### Data Protection

- Passwords: bcrypt hashing
- API Secrets: bcrypt hashing
- Sensitive data: Encryption at rest
- SSL/TLS: HTTPS enforcement

### Rate Limiting

```typescript
// Global throttling
ThrottlerModule.forRoot([{
  ttl: 60000,
  limit: 100,
}])

// Per-API-key throttling
rateLimitPerMinute: 60
rateLimitPerHour: 1000
rateLimitPerDay: 10000
```

## Scalability

### Horizontal Scaling

- Stateless application servers
- Session storage in Redis (future)
- Load balancer distribution
- Database connection pooling

### Performance Optimization

- Database indexes on tenant_id
- Query result caching (Redis future)
- Image optimization (Sharp)
- CDN for static assets (future)
- Lazy loading (Next.js)

### Monitoring & Observability

- API usage tracking per tenant
- Performance metrics
- Error logging
- Health checks

## Deployment Architecture

```
┌─────────────────┐
│  Load Balancer  │
└────────┬────────┘
         │
    ┌────┴────┐
    │         │
┌───▼───┐ ┌──▼────┐
│ App 1 │ │ App 2 │  (NestJS)
└───┬───┘ └──┬────┘
    │        │
    └────┬───┘
         │
    ┌────▼────┐
    │   DB    │  (PostgreSQL)
    └─────────┘
```

### Container Deployment

```dockerfile
# Multi-stage build
FROM node:20-alpine AS builder
# Build application
FROM node:20-alpine AS runner
# Run application
```

### Environment Configuration

- Development: Local PostgreSQL
- Staging: Cloud PostgreSQL (RDS)
- Production: Managed PostgreSQL with replicas

## Future Enhancements

1. **Redis Caching**: Session & query caching
2. **Kafka Events**: Event-driven architecture
3. **CDN Integration**: Asset delivery
4. **GraphQL API**: Alternative to REST
5. **WebSocket**: Real-time updates
6. **Analytics Dashboard**: Advanced metrics
7. **A/B Testing**: Feature experimentation
8. **Multi-Region**: Geographic distribution
