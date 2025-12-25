# White Label Engine - API Reference

Base URL: `http://localhost:3000/api/v1`

## Authentication

All API requests require authentication via API key.

### Methods

1. **Header (Recommended)**
```bash
curl -H "X-API-Key: nxg_xxxxx.yyyyy" https://api.example.com/endpoint
```

2. **Bearer Token**
```bash
curl -H "Authorization: Bearer nxg_xxxxx.yyyyy" https://api.example.com/endpoint
```

3. **Query Parameter**
```bash
curl https://api.example.com/endpoint?api_key=nxg_xxxxx.yyyyy
```

## Rate Limits

Rate limits are enforced per API key:

- **Per Minute**: Configurable (default: 60)
- **Per Hour**: Configurable (default: 1000)
- **Per Day**: Configurable (default: 10000)

Response headers:
```
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 45
X-RateLimit-Reset: 1640000000
```

---

## Tenants

### Create Tenant

```http
POST /tenants
```

**Request Body**:
```json
{
  "name": "My Casino",
  "slug": "my-casino",
  "subdomain": "mycasino",
  "ownerEmail": "owner@example.com",
  "ownerName": "John Doe",
  "ownerPhone": "+1234567890",
  "companyName": "My Casino Ltd",
  "country": "US",
  "description": "Premier online casino",
  "tier": "STARTER"
}
```

**Response**: `201 Created`
```json
{
  "id": "uuid",
  "name": "My Casino",
  "slug": "my-casino",
  "subdomain": "mycasino",
  "status": "PENDING",
  "tier": "STARTER",
  "ownerEmail": "owner@example.com",
  "ownerName": "John Doe",
  "isActive": false,
  "createdAt": "2024-01-01T00:00:00Z"
}
```

### Get All Tenants

```http
GET /tenants?status=ACTIVE&tier=STARTER&search=casino
```

**Query Parameters**:
- `status`: Filter by status (ACTIVE, PENDING, SUSPENDED, etc.)
- `tier`: Filter by tier (FREE, STARTER, PROFESSIONAL, ENTERPRISE)
- `search`: Search by name, slug, or email

**Response**: `200 OK`
```json
[
  {
    "id": "uuid",
    "name": "My Casino",
    "slug": "my-casino",
    "subdomain": "mycasino",
    "status": "ACTIVE",
    "tier": "STARTER",
    "ownerEmail": "owner@example.com",
    "isActive": true,
    "createdAt": "2024-01-01T00:00:00Z"
  }
]
```

### Get Tenant by ID

```http
GET /tenants/:id
```

**Response**: `200 OK`
```json
{
  "id": "uuid",
  "name": "My Casino",
  "slug": "my-casino",
  "subdomain": "mycasino",
  "status": "ACTIVE",
  "tier": "STARTER",
  "ownerEmail": "owner@example.com",
  "ownerName": "John Doe",
  "resourceLimits": {
    "maxPlayers": 1000,
    "maxApiCallsPerDay": 10000,
    "maxStorageMB": 1000,
    "maxCustomDomains": 1,
    "maxAdminUsers": 3,
    "features": ["casino", "sportsbook", "kyc", "bonusEngine"]
  },
  "isActive": true,
  "createdAt": "2024-01-01T00:00:00Z",
  "domains": [...],
  "theme": {...},
  "config": {...}
}
```

### Get Tenant by Slug

```http
GET /tenants/slug/:slug
```

### Get Tenant by Subdomain

```http
GET /tenants/subdomain/:subdomain
```

### Update Tenant

```http
PUT /tenants/:id
```

**Request Body**:
```json
{
  "name": "Updated Casino Name",
  "description": "New description",
  "tier": "PROFESSIONAL"
}
```

### Activate Tenant

```http
POST /tenants/:id/activate
```

**Response**: `200 OK`

### Suspend Tenant

```http
POST /tenants/:id/suspend
```

**Request Body**:
```json
{
  "reason": "Payment failed"
}
```

### Delete Tenant

```http
DELETE /tenants/:id
```

**Response**: `204 No Content`

---

## API Keys

### Create API Key

```http
POST /api-keys
```

**Request Body**:
```json
{
  "tenantId": "uuid",
  "name": "Production API Key",
  "scope": "FULL",
  "permissions": {
    "endpoints": ["*"],
    "methods": ["GET", "POST", "PUT", "DELETE"],
    "resources": ["*"]
  }
}
```

**Response**: `201 Created`
```json
{
  "apiKey": {
    "id": "uuid",
    "tenantId": "uuid",
    "key": "nxg_xxxxx",
    "name": "Production API Key",
    "scope": "FULL",
    "status": "ACTIVE",
    "rateLimitPerMinute": 60,
    "rateLimitPerHour": 1000,
    "rateLimitPerDay": 10000,
    "createdAt": "2024-01-01T00:00:00Z"
  },
  "plainSecret": "nxg_xxxxx.yyyyyyyyy"
}
```

**Important**: `plainSecret` is only returned once. Store it securely.

### Get Tenant API Keys

```http
GET /api-keys/tenant/:tenantId
```

**Response**: `200 OK`
```json
[
  {
    "id": "uuid",
    "tenantId": "uuid",
    "key": "nxg_xxxxx",
    "name": "Production API Key",
    "scope": "FULL",
    "status": "ACTIVE",
    "totalRequests": 12345,
    "lastUsedAt": "2024-01-01T12:00:00Z",
    "createdAt": "2024-01-01T00:00:00Z"
  }
]
```

### Get API Key

```http
GET /api-keys/:id
```

### Get API Key Usage

```http
GET /api-keys/:id/usage?startDate=2024-01-01&endDate=2024-01-31
```

**Response**: `200 OK`
```json
{
  "totalRequests": 12345,
  "avgResponseTime": 145.3,
  "successRate": 98.5,
  "byEndpoint": {
    "/api/v1/players": 5000,
    "/api/v1/wallets": 3000,
    "/api/v1/transactions": 4345
  },
  "byDate": {
    "2024-01-01": 450,
    "2024-01-02": 523,
    "2024-01-03": 612
  }
}
```

### Revoke API Key

```http
POST /api-keys/:id/revoke
```

**Response**: `200 OK`

### Suspend API Key

```http
POST /api-keys/:id/suspend
```

### Activate API Key

```http
POST /api-keys/:id/activate
```

---

## Themes

### Get Tenant Theme

```http
GET /tenants/:tenantId/theme
```

**Response**: `200 OK`
```json
{
  "id": "uuid",
  "tenantId": "uuid",
  "brandName": "My Casino",
  "tagline": "Where Winners Play",
  "logoUrl": "/uploads/tenants/xxx/logo.png",
  "colors": {
    "primary": "#3b82f6",
    "secondary": "#8b5cf6",
    "accent": "#f59e0b",
    "background": "#ffffff",
    "text": "#111827"
  },
  "typography": {
    "fontFamily": "Inter, sans-serif",
    "fontSize": {
      "base": "16px",
      "lg": "18px"
    }
  },
  "layout": {
    "borderRadius": "8px",
    "spacing": "16px"
  }
}
```

### Update Theme

```http
PUT /tenants/:tenantId/theme
```

**Request Body**:
```json
{
  "brandName": "Updated Brand",
  "colors": {
    "primary": "#ff0000",
    "secondary": "#00ff00"
  }
}
```

### Get Theme CSS Variables

```http
GET /tenants/:tenantId/theme/css
```

**Response**: `200 OK`
```css
:root {
  --color-primary: #3b82f6;
  --color-secondary: #8b5cf6;
  /* ... */
}
```

---

## Assets

### Get Tenant Assets

```http
GET /tenants/:tenantId/assets?type=LOGO
```

**Query Parameters**:
- `type`: Filter by type (LOGO, FAVICON, BANNER, etc.)

**Response**: `200 OK`
```json
[
  {
    "id": "uuid",
    "tenantId": "uuid",
    "key": "primary-logo",
    "type": "LOGO",
    "filename": "logo.png",
    "url": "/uploads/tenants/xxx/logo.png",
    "size": 45678,
    "width": 300,
    "height": 100,
    "createdAt": "2024-01-01T00:00:00Z"
  }
]
```

### Upload Asset

```http
POST /tenants/:tenantId/assets
Content-Type: multipart/form-data
```

**Form Data**:
- `file`: File to upload
- `type`: Asset type (LOGO, FAVICON, etc.)
- `key`: Optional unique key

**Response**: `201 Created`

### Delete Asset

```http
DELETE /assets/:id
```

---

## Error Responses

### 400 Bad Request
```json
{
  "statusCode": 400,
  "message": ["email must be an email"],
  "error": "Bad Request"
}
```

### 401 Unauthorized
```json
{
  "statusCode": 401,
  "message": "API key required",
  "error": "Unauthorized"
}
```

### 404 Not Found
```json
{
  "statusCode": 404,
  "message": "Tenant not found",
  "error": "Not Found"
}
```

### 409 Conflict
```json
{
  "statusCode": 409,
  "message": "Slug already exists",
  "error": "Conflict"
}
```

### 429 Too Many Requests
```json
{
  "statusCode": 429,
  "message": "Rate limit exceeded",
  "error": "Too Many Requests"
}
```

### 500 Internal Server Error
```json
{
  "statusCode": 500,
  "message": "Internal server error",
  "error": "Internal Server Error"
}
```

---

## Webhooks (Future)

Configure webhook URLs to receive events:

```json
{
  "webhookUrls": [
    {
      "url": "https://example.com/webhook",
      "events": ["tenant.created", "tenant.activated"],
      "secret": "webhook_secret"
    }
  ]
}
```

**Events**:
- `tenant.created`
- `tenant.activated`
- `tenant.suspended`
- `api_key.created`
- `api_key.revoked`

**Payload**:
```json
{
  "event": "tenant.created",
  "timestamp": "2024-01-01T00:00:00Z",
  "data": {
    "tenant": {...}
  }
}
```

---

## SDKs (Future)

Official SDKs coming soon:

- **JavaScript/TypeScript**: `@nexusgames/white-label-sdk`
- **Python**: `nexusgames-white-label`
- **PHP**: `nexusgames/white-label`
- **Java**: `com.nexusgames:white-label-sdk`
