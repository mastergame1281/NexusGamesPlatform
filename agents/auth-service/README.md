# NexusGames Auth Service

Centralized authentication and authorization service for the NexusGames gaming platform.

## Features

- **JWT Token Management**: Issue, refresh, revoke, and introspect tokens
- **Session Management**: Redis-backed centralized sessions with concurrent session limits
- **Provider Authentication**: Adapters for GSC, Stripe webhooks, and custom payment providers
- **OAuth/SSO**: Google, Facebook, and SAML support
- **Multi-Factor Authentication**: TOTP with recovery codes
- **RBAC**: Role-based access control with tenant isolation
- **Audit Logging**: Security event tracking

## Architecture

```
auth-service/
├── src/
│   ├── modules/
│   │   ├── identity/        # User registration & login
│   │   ├── token/           # JWT operations
│   │   ├── session/         # Redis session store
│   │   ├── rbac/            # Permission engine
│   │   ├── providers/       # External provider auth
│   │   ├── oauth/           # Social & enterprise SSO
│   │   ├── mfa/             # Multi-factor authentication
│   │   ├── tenant/          # Multi-tenancy
│   │   └── audit/           # Security logging
│   ├── common/
│   │   ├── guards/          # Auth guards
│   │   ├── decorators/      # Custom decorators
│   │   └── interceptors/    # Interceptors
│   └── config/              # Configuration
```

## Quick Start

### Prerequisites

- Node.js 20+
- PostgreSQL 15+
- Redis 7+
- Docker (optional)

### Installation

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your configuration
```

### Development

```bash
# Start in development mode
npm run start:dev

# Run tests
npm test

# Build
npm run build
```

### Docker

```bash
# Build Docker image
docker build -t auth-service .

# Run container
docker run -p 3000:3000 --env-file .env auth-service
```

## API Endpoints

### Public Endpoints

```
POST /api/v1/auth/register           # Register new user
POST /api/v1/auth/login              # Login
POST /api/v1/auth/refresh            # Refresh token
POST /api/v1/auth/oauth/google       # Google OAuth
POST /api/v1/auth/oauth/facebook     # Facebook OAuth
POST /api/v1/auth/saml               # SAML SSO
```

### Protected Endpoints

```
GET  /api/v1/auth/me                 # Get current user
POST /api/v1/auth/logout             # Logout
GET  /api/v1/auth/sessions           # List sessions
POST /api/v1/auth/mfa/enroll         # Enroll in MFA
POST /api/v1/auth/mfa/verify         # Verify MFA code
POST /api/v1/auth/mfa/disable        # Disable MFA
```

### Internal Endpoints (Service-to-Service)

```
POST /api/v1/internal/tokens/introspect      # Validate token
POST /api/v1/internal/tokens/service         # Generate service token
POST /api/v1/internal/providers/verify       # Verify provider callback
```

## Environment Variables

See `.env.example` for all configuration options.

### Required

```env
JWT_SECRET=<32+ character secret>
JWT_REFRESH_SECRET=<32+ character secret>
REDIS_URL=redis://localhost:6379
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=auth_service
INTERNAL_API_KEY=<internal service key>
```

### Optional (Features)

```env
# OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
FACEBOOK_APP_ID=
FACEBOOK_APP_SECRET=

# GSC Provider
GSC_OPERATOR_CODE=
GSC_SECRET_KEY=
GSC_IP_WHITELIST=

# Stripe
STRIPE_WEBHOOK_SECRET=
```

## Provider Authentication

### GSC Integration

GSC callbacks are verified using:
1. Operator code validation
2. IP whitelist check
3. Timestamp window verification (±5 minutes)
4. MD5 signature verification

Signature format: `md5(operator_code + request_time + action + secret_key)`

### Stripe Webhooks

Stripe webhooks are verified using HMAC-SHA256 signature verification.

### Custom Payment Providers

Configurable adapters supporting MD5/SHA256/SHA512 signatures with custom field ordering.

## Kong Integration

The auth service works with Kong Gateway for API authentication:

1. Kong validates JWT tokens using the JWT plugin
2. Kong forwards validated user info in headers (`X-Consumer-Custom-ID`, etc.)
3. Auth service provides fallback validation for development

### Kong Configuration

See `infrastructure/k8s/overlays/staging/kong-auth-config.json`

## Deployment

### Kubernetes

```bash
# Apply secrets
kubectl apply -f infrastructure/k8s/base/auth-service/secrets.yaml

# Deploy service
kubectl apply -f infrastructure/k8s/base/auth-service/deployment.yaml

# Verify deployment
kubectl get pods -l app=auth-service
```

### Environment-Specific Overlays

```bash
# Staging
kubectl apply -k infrastructure/k8s/overlays/staging

# Production
kubectl apply -k infrastructure/k8s/overlays/production
```

## Security Considerations

1. **Secrets Management**: Use Kubernetes secrets or external secret managers (Azure Key Vault, AWS Secrets Manager)
2. **Token Rotation**: Refresh tokens are rotated on use
3. **Session Limits**: Concurrent session limits prevent session hijacking
4. **IP Whitelisting**: Provider callbacks are restricted by IP
5. **Timestamp Validation**: Prevents replay attacks
6. **Audit Logging**: All authentication events are logged

## Testing

```bash
# Unit tests
npm test

# E2E tests
npm run test:e2e

# Coverage
npm run test:cov
```

## Migration from Existing Services

### Phase 1: Deploy auth-service
1. Deploy auth-service alongside existing services
2. Verify health checks and connectivity
3. Test token issuance and validation

### Phase 2: Update Services
1. Update services to call auth-service for token operations
2. Use shared `@nexusgames/auth-common` library
3. Remove duplicate auth logic

### Phase 3: Enable Kong JWT Plugin
1. Deploy Kong JWT plugin configuration
2. Test with non-critical routes first
3. Gradually enable for all routes

### Phase 4: Migrate Provider Auth
1. Update GSC callbacks to use auth-service provider verification
2. Update payment webhook verification
3. Remove provider auth from individual services

## Troubleshooting

### Token Validation Fails

Check:
- JWT_SECRET matches across services
- Token hasn't expired
- Kong headers are being forwarded correctly

### Provider Verification Fails

Check:
- Secret keys are configured correctly
- IP whitelist includes provider IPs
- Timestamp window is appropriate

### Redis Connection Issues

Check:
- Redis service is running
- REDIS_URL is correct
- Network connectivity

## Support

For issues or questions, contact the platform team or open an issue in the repository.

## License

MIT
