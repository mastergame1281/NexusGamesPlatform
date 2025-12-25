# AUTH SERVICE

## Purpose

Centralized Authentication & Authorization service providing JWT-based authentication, multi-factor authentication (MFA), OAuth providers, session management, RBAC, KYC verification, and audit logging for the NexusGames platform.

## Architecture

- **Framework**: NestJS
- **Port**: 3000
- **Database**: PostgreSQL (TypeORM)
- **Authentication**: JWT with Passport
- **API Prefix**: `/api/v1`
- **Documentation**: Swagger at `/api/docs`

## Key Modules

### Identity Module
- User registration and login
- Password management and reset
- Email verification
- User profile management

### Token Module
- JWT token generation and validation
- Access token and refresh token management
- Token introspection
- Token revocation

### Session Module
- Active session management
- Session tracking and invalidation
- Concurrent session control
- Device fingerprinting

### RBAC Module (Role-Based Access Control)
- Role assignment and management
- Permission management
- Admin role hierarchy
- Access control policies

### MFA Module (Multi-Factor Authentication)
- TOTP (Time-based One-Time Password)
- MFA enrollment and verification
- Backup codes
- MFA enforcement policies

### OAuth Module
- Social login integration (Google, Facebook, etc.)
- OAuth 2.0 provider support
- Third-party authentication
- Token exchange

### Tenant Module
- Multi-tenant isolation
- Tenant configuration
- Tenant-specific settings
- Domain mapping

### KYC Module
- KYC document upload
- Verification workflow
- Document status tracking
- Compliance checks

### Audit Module
- Comprehensive audit logging
- Security event tracking
- User action history
- Compliance reporting

### Security Module
- Rate limiting
- Brute force protection
- IP whitelisting/blacklisting
- Security headers

### Providers Module
- External identity providers
- Provider configuration
- Provider status monitoring

### Internal Module
- Internal API endpoints
- Service-to-service authentication
- Health checks
- System diagnostics

### Admin Module
- Administrative functions
- User management
- System configuration
- Monitoring dashboards

### Reconciliation Module
- Auth data reconciliation
- Cross-service data validation
- Consistency checks

## Database Entities

### User Entity (`user.entity.ts`)
- User credentials and profile
- Email verification status
- Account status (active, suspended, banned)
- Multi-tenant association

### KYC Document Entity (`kyc-document.entity.ts`)
- Document type and metadata
- Upload timestamps
- File storage references

### KYC Verification Entity (`kyc-verification.entity.ts`)
- Verification status
- Reviewer information
- Approval/rejection reasons
- Verification history

### Admin Role Entity (`admin-role.entity.ts`)
- Role definitions
- Permission assignments
- Role hierarchy

### Audit Log Entity (`audit-log.entity.ts`)
- Event type and timestamp
- User and IP information
- Action details
- Request/response data

## Environment Variables

### Core Configuration
```bash
# Server
PORT=3000
NODE_ENV=production

# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=auth_user
DB_PASSWORD=<secure_password>
DB_NAME=auth_service

# JWT
JWT_SECRET=<strong_secret_key>
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# CORS
CORS_ORIGIN=https://yourdomain.com,https://app.yourdomain.com

# Redis (Sessions)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=<redis_password>

# Internal API
INTERNAL_API_KEY=<internal_service_key>

# MFA
MFA_ISSUER=NexusGames
MFA_BACKUP_CODE_COUNT=10

# OAuth Providers
GOOGLE_CLIENT_ID=<google_client_id>
GOOGLE_CLIENT_SECRET=<google_client_secret>
FACEBOOK_CLIENT_ID=<facebook_client_id>
FACEBOOK_CLIENT_SECRET=<facebook_client_secret>

# Email Service
EMAIL_SERVICE_URL=http://notification-gateway:3007

# KYC Storage
KYC_STORAGE_BUCKET=kyc-documents
KYC_STORAGE_ENDPOINT=<s3_endpoint>
```

## Dependencies

### Internal Services
- **Notification Gateway**: Email/SMS for verification codes and MFA
- **Data Hub**: Audit log streaming via Kafka

### External Services
- **Redis**: Session storage and caching
- **PostgreSQL**: Primary data store
- **S3/MinIO**: KYC document storage
- **OAuth Providers**: Google, Facebook, etc.

## API Endpoints

### Public Endpoints
- `POST /api/v1/identity/register` - User registration
- `POST /api/v1/identity/login` - User login
- `POST /api/v1/identity/forgot-password` - Password reset request
- `POST /api/v1/token/refresh` - Refresh access token
- `GET /health` - Health check

### Protected Endpoints
- `GET /api/v1/identity/me` - Get current user profile
- `PUT /api/v1/identity/profile` - Update profile
- `POST /api/v1/mfa/enroll` - Enroll in MFA
- `POST /api/v1/mfa/verify` - Verify MFA code
- `GET /api/v1/session/active` - List active sessions
- `DELETE /api/v1/session/:id` - Terminate session
- `POST /api/v1/kyc/upload` - Upload KYC document
- `GET /api/v1/kyc/status` - Check KYC status

### Internal Endpoints (X-Internal-Api-Key)
- `POST /api/v1/internal/validate-token` - Token validation for microservices
- `GET /api/v1/internal/user/:id` - Get user details
- `POST /api/v1/internal/create-session` - Create session programmatically

### Admin Endpoints
- `GET /api/v1/admin/users` - List all users
- `PUT /api/v1/admin/users/:id/status` - Update user status
- `GET /api/v1/admin/audit-logs` - View audit logs
- `POST /api/v1/admin/roles` - Create/manage roles

## Security Features

### Global Guards
- **TenantValidationGuard**: Enforces multi-tenant isolation via `X-Tenant-Id` header
- **JwtAuthGuard**: Validates JWT tokens on protected routes
- **RolesGuard**: Enforces RBAC policies

### Request Headers
- `Authorization: Bearer <token>` - JWT access token
- `X-Tenant-Id` - Tenant identifier for multi-tenant isolation
- `X-Internal-Api-Key` - Internal service authentication

### Rate Limiting
- Configurable per endpoint
- Protection against brute force attacks
- IP-based throttling

### Audit Logging
- All authentication attempts logged
- Failed login tracking
- Role/permission changes tracked
- KYC status changes logged

## Integration Pattern

### Service-to-Service Authentication
Other services authenticate with Auth Service using:
1. **AuthServiceClient**: HTTP client with circuit breaker
2. **Token Introspection**: Validates tokens via internal endpoint
3. **User Info Retrieval**: Fetches user details for authorization

### Multi-Tenant Validation
All requests require `X-Tenant-Id` header:
- Validated against user's tenant association
- Enforced at guard level globally
- Prevents cross-tenant data access

## Deployment Notes

### Health Checks
- `GET /health` - Liveness probe
- Check database connectivity
- Check Redis connectivity

### Scaling Considerations
- Stateless design (JWT-based)
- Redis for distributed session storage
- Horizontal scaling supported
- Load balancer compatible

### Migration Strategy
- TypeORM migrations in `/migrations`
- Run migrations before deployment
- Database schema versioning

## Monitoring & Logging

### Metrics to Monitor
- Authentication success/failure rates
- Token issuance rate
- MFA enrollment rate
- KYC submission rate
- Session duration
- API response times

### Log Levels
- `ERROR`: Authentication failures, system errors
- `WARN`: Suspicious activity, rate limit hits
- `INFO`: Successful logins, token issuance
- `DEBUG`: Detailed request/response data

## Common Operations

### Creating a New User
```bash
curl -X POST http://localhost:3000/api/v1/identity/register \
  -H "Content-Type: application/json" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "email": "user@example.com",
    "password": "SecurePass123!",
    "firstName": "John",
    "lastName": "Doe"
  }'
```

### Validating a Token (Internal)
```bash
curl -X POST http://localhost:3000/api/v1/internal/validate-token \
  -H "X-Internal-Api-Key: your-internal-key" \
  -H "Content-Type: application/json" \
  -d '{"token": "eyJhbGc..."}'
```

### Enrolling in MFA
```bash
curl -X POST http://localhost:3000/api/v1/mfa/enroll \
  -H "Authorization: Bearer <token>" \
  -H "X-Tenant-Id: tenant-uuid"
```

## Error Handling

Common error responses:
- `400 Bad Request`: Invalid input data
- `401 Unauthorized`: Missing or invalid token
- `403 Forbidden`: Insufficient permissions
- `404 Not Found`: Resource not found
- `429 Too Many Requests`: Rate limit exceeded
- `500 Internal Server Error`: System error

## Future Enhancements

- WebAuthn/FIDO2 support
- Biometric authentication
- Advanced fraud detection
- SAML 2.0 support
- LDAP/Active Directory integration
- Risk-based authentication
