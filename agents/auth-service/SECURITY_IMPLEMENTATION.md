# ISO 27001 & PCI DSS Security Implementation

## Overview
This document describes the security hardening implementation for the NexusGames Platform auth-service, compliant with ISO 27001 and PCI DSS v4.0 standards.

## Implementation Date
December 15, 2025

## Standards Compliance

### ISO 27001 Controls Implemented

#### A.9 Access Control
- **A.9.1** Access control policy
  - Session management with Redis
  - Token blacklist for JWT revocation
  - Multi-session tracking per user

- **A.9.2** User access management
  - Token blacklist service
  - Active session monitoring
  - User session termination

- **A.9.4** Password management system
  - Bcrypt hashing with 12 rounds
  - Password complexity validation
  - Sequential character detection

#### A.10 Cryptography
- **A.10.1** Cryptographic controls
  - AES-256-GCM encryption for data at rest
  - TLS 1.3 for data in transit
  - Key rotation mechanism (90-day cycle)

#### A.12 Operations Security
- **A.12.2** Protection against malware
  - Password rehashing detection
  - Secure coding practices

- **A.12.3** Information backup
  - Encrypted backup support
  - Redis TTL-based cleanup

- **A.12.4** Logging and monitoring
  - Rate limit violation logging
  - Security event tracking
  - Active session monitoring

#### A.14 System Security
- **A.14.1** Security in development
  - Input validation with class-validator
  - Server fingerprinting removal
  - Secure headers implementation

- **A.14.2** Secure development lifecycle
  - Rate limiting algorithms
  - OWASP security headers
  - Defense in depth approach

### PCI DSS v4.0 Requirements Implemented

#### Requirement 3: Protect Stored Cardholder Data
- AES-256-GCM encryption service
- One-way hashing for sensitive data
- Key management and rotation
- Secure key storage in environment variables

#### Requirement 4: Encrypt Transmission of Cardholder Data
- HSTS headers (Strict-Transport-Security)
- TLS enforcement
- HMAC signatures for data integrity

#### Requirement 6: Develop Secure Systems
- OWASP security headers
- Input validation
- Secure coding practices
- Rate limiting for DoS prevention

#### Requirement 8: Identify and Authenticate Access
- Strong password policy (12+ characters)
- Password complexity requirements
- Bcrypt with 12 rounds
- Multi-factor authentication support

#### Requirement 10: Track and Monitor Access
- Rate limit violation logging
- Session tracking and auditing
- Security event logging
- Token blacklist monitoring

## Module Structure

```
agents/auth-service/src/modules/security/
├── security.module.ts                          # Main security module
├── services/
│   ├── encryption.service.ts                   # AES-256-GCM encryption
│   ├── hashing.service.ts                      # Bcrypt password hashing
│   └── token-blacklist.service.ts              # JWT revocation
├── guards/
│   └── rate-limit.guard.ts                     # Rate limiting
├── interceptors/
│   └── security-headers.interceptor.ts         # OWASP headers
└── dto/
    └── security.dto.ts                         # Validation DTOs
```

## Services

### EncryptionService
**Purpose**: PCI DSS Requirement 3 & 4, ISO 27001 A.10

**Features**:
- AES-256-GCM encryption/decryption
- Key rotation support (90-day cycle)
- PBKDF2 key derivation
- HMAC signature generation
- Object encryption/decryption

**Key Methods**:
```typescript
encrypt(plaintext: string, key?: Buffer): string
decrypt(encryptedData: string, key?: Buffer): string
hashSensitiveData(data: string): string
rotateMasterKey(newKeyHex: string): void
generateKey(length?: number): Buffer
deriveKey(password: string, salt?: Buffer): { key: Buffer; salt: Buffer }
```

**Configuration**:
- `ENCRYPTION_MASTER_KEY`: 256-bit key (64 hex characters)

### HashingService
**Purpose**: PCI DSS 8.2, ISO 27001 A.9.4

**Features**:
- Bcrypt password hashing (12 rounds)
- Password complexity validation
- Secure password generation
- API key hashing
- HMAC signature verification
- TOTP secret generation

**Password Requirements** (PCI DSS 8.2.3):
- Minimum 12 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number
- At least one special character
- No repeating characters (3+)
- No sequential characters

**Key Methods**:
```typescript
hashPassword(password: string): Promise<string>
verifyPassword(password: string, hash: string): Promise<boolean>
validatePasswordComplexity(password: string): void
generateSecurePassword(length?: number): string
hashApiKey(apiKey: string): string
generateHmac(data: string, secret: string): string
verifyHmac(data: string, signature: string, secret: string): boolean
```

### TokenBlacklistService
**Purpose**: PCI DSS 10.2.4, ISO 27001 A.9.2

**Features**:
- JWT token revocation
- Session management
- User token blacklisting
- Active session tracking
- Automatic TTL-based cleanup

**Key Methods**:
```typescript
blacklistToken(tokenId: string, expiresIn: number, reason?: string): Promise<void>
isTokenBlacklisted(tokenId: string): Promise<boolean>
blacklistUserTokens(userId: string, reason: string): Promise<void>
registerSession(userId: string, sessionId: string, tokenId: string, expiresIn: number, metadata?: any): Promise<void>
removeSession(userId: string, sessionId: string): Promise<void>
getActiveSessions(userId: string): Promise<any[]>
```

**Configuration**:
- `REDIS_HOST`: Redis server host
- `REDIS_PORT`: Redis server port
- `REDIS_PASSWORD`: Redis authentication
- `REDIS_DB`: Redis database number

## Guards

### RateLimitGuard
**Purpose**: PCI DSS 6.5.10, ISO 27001 A.14.2

**Features**:
- Sliding window rate limiting
- Redis-backed storage
- Configurable limits per endpoint
- Automatic violation logging
- Standard rate limit headers

**Default Limits**:
- Login: 5 attempts per 15 minutes
- API: 100 requests per minute
- Password reset: 3 attempts per hour

**Usage**:
```typescript
@RateLimit(limit: number, windowMs: number)
@Controller('auth')
export class AuthController {
  @RateLimit(5, 900000) // 5 per 15 minutes
  @Post('login')
  async login() { }
}
```

**Response Headers**:
- `X-RateLimit-Limit`: Maximum requests allowed
- `X-RateLimit-Remaining`: Requests remaining
- `X-RateLimit-Reset`: Unix timestamp of reset

## Interceptors

### SecurityHeadersInterceptor
**Purpose**: OWASP Top 10, ISO 27001 A.14.1

**Headers Implemented**:

#### Security Headers
- `X-Content-Type-Options: nosniff`
  - Prevents MIME type sniffing
  - OWASP: XSS protection

- `X-Frame-Options: DENY`
  - Prevents clickjacking attacks
  - OWASP: Clickjacking protection

- `X-XSS-Protection: 1; mode=block`
  - Browser XSS filter
  - Legacy browser support

- `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
  - Forces HTTPS connections
  - PCI DSS 4.1: Strong cryptography

- `Content-Security-Policy`
  - Prevents XSS and injection attacks
  - Comprehensive CSP directives
  - Report-URI for violations

- `Referrer-Policy: strict-origin-when-cross-origin`
  - Controls referrer information
  - ISO 27001 A.13.2

- `Permissions-Policy`
  - Disables unnecessary browser features
  - Reduces attack surface

#### Privacy Headers
- `Cross-Origin-Embedder-Policy: require-corp`
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Resource-Policy: same-origin`
- `X-Permitted-Cross-Domain-Policies: none`

#### Cache Control
- Sensitive endpoints: `Cache-Control: no-store, no-cache, must-revalidate, private`
- PCI DSS 3.4: Render PAN unreadable

## Configuration

### Environment Variables

#### Encryption
```bash
# Generate 256-bit key
ENCRYPTION_MASTER_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
```

#### Redis
```bash
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=your-redis-password
REDIS_DB=0
```

#### Rate Limiting
```bash
RATE_LIMIT_LOGIN_ATTEMPTS=5
RATE_LIMIT_LOGIN_WINDOW=900000
RATE_LIMIT_API_REQUESTS=100
RATE_LIMIT_API_WINDOW=60000
```

#### Security Headers
```bash
HSTS_MAX_AGE=31536000
HSTS_INCLUDE_SUBDOMAINS=true
CSP_REPORT_URI=https://your-csp-report-endpoint.com/report
```

#### Password Policy
```bash
PASSWORD_MIN_LENGTH=12
PASSWORD_REQUIRE_UPPERCASE=true
PASSWORD_REQUIRE_LOWERCASE=true
PASSWORD_REQUIRE_NUMBER=true
PASSWORD_REQUIRE_SPECIAL=true
PASSWORD_MAX_AGE_DAYS=90
PASSWORD_HISTORY_COUNT=4
```

## Usage Examples

### Encrypting Sensitive Data
```typescript
import { EncryptionService } from './modules/security/services/encryption.service';

constructor(private readonly encryptionService: EncryptionService) {}

// Encrypt data
const encrypted = this.encryptionService.encrypt('sensitive data');

// Decrypt data
const decrypted = this.encryptionService.decrypt(encrypted);

// Hash sensitive data (one-way)
const hash = this.encryptionService.hashSensitiveData('email@example.com');
```

### Password Management
```typescript
import { HashingService } from './modules/security/services/hashing.service';

constructor(private readonly hashingService: HashingService) {}

// Hash password
const hash = await this.hashingService.hashPassword('SecureP@ssw0rd123');

// Verify password
const isValid = await this.hashingService.verifyPassword('SecureP@ssw0rd123', hash);

// Validate complexity
this.hashingService.validatePasswordComplexity('WeakPassword'); // Throws error

// Generate secure password
const password = this.hashingService.generateSecurePassword(16);
```

### Token Blacklist
```typescript
import { TokenBlacklistService } from './modules/security/services/token-blacklist.service';

constructor(private readonly tokenBlacklistService: TokenBlacklistService) {}

// Blacklist token on logout
await this.tokenBlacklistService.blacklistToken(
  tokenId,
  expiresIn,
  'User logout'
);

// Check if token is blacklisted
const isBlacklisted = await this.tokenBlacklistService.isTokenBlacklisted(tokenId);

// Blacklist all user tokens
await this.tokenBlacklistService.blacklistUserTokens(
  userId,
  'Account suspended'
);

// Get active sessions
const sessions = await this.tokenBlacklistService.getActiveSessions(userId);
```

### Rate Limiting
```typescript
import { RateLimit } from './modules/security/guards/rate-limit.guard';

@Controller('auth')
export class AuthController {
  @RateLimit(5, 900000) // 5 attempts per 15 minutes
  @Post('login')
  async login(@Body() loginDto: LoginDto) {
    // Login logic
  }

  @RateLimit(3, 3600000) // 3 attempts per hour
  @Post('password/reset')
  async resetPassword(@Body() resetDto: ResetPasswordDto) {
    // Password reset logic
  }
}
```

## Security Testing

### Test Encryption
```bash
# Test encryption service
curl -X POST http://localhost:3000/security/encrypt \
  -H "Content-Type: application/json" \
  -d '{"data": "sensitive information"}'
```

### Test Rate Limiting
```bash
# Test login rate limit (should fail after 5 attempts)
for i in {1..10}; do
  curl -X POST http://localhost:3000/auth/login \
    -H "Content-Type: application/json" \
    -d '{"username": "test", "password": "test"}'
done
```

### Test Security Headers
```bash
# Verify security headers
curl -I http://localhost:3000/health
```

## Key Rotation

### Master Encryption Key Rotation
Rotate encryption keys every 90 days (PCI DSS 3.6):

```typescript
// Generate new key
const newKey = crypto.randomBytes(32).toString('hex');

// Rotate master key
encryptionService.rotateMasterKey(newKey);

// Re-encrypt all sensitive data with new key
// This should be done in a migration script
```

### Password Hash Upgrade
```typescript
// Check if password needs rehashing
const needsRehash = await hashingService.needsRehashing(currentHash);

if (needsRehash) {
  const newHash = await hashingService.hashPassword(plainPassword);
  // Update user's password hash in database
}
```

## Compliance Checklist

### ISO 27001
- [x] A.9.1 - Access control policy (Session management)
- [x] A.9.2 - User access management (Token blacklist)
- [x] A.9.4 - Password management (Hashing service)
- [x] A.10.1 - Cryptographic controls (AES-256-GCM)
- [x] A.12.2 - Protection against malware (Secure coding)
- [x] A.12.3 - Information backup (TTL cleanup)
- [x] A.12.4 - Logging and monitoring (Event tracking)
- [x] A.14.1 - Security in development (Input validation)
- [x] A.14.2 - Secure development lifecycle (Rate limiting)

### PCI DSS v4.0
- [x] Requirement 3 - Protect stored cardholder data (Encryption)
- [x] Requirement 4 - Encrypt transmission (HSTS, TLS)
- [x] Requirement 6 - Develop secure systems (OWASP headers)
- [x] Requirement 8 - Strong authentication (Password policy)
- [x] Requirement 10 - Track and monitor (Logging)

## Monitoring and Maintenance

### Daily
- Monitor rate limit violations
- Review security event logs
- Check active sessions

### Weekly
- Review token blacklist statistics
- Analyze rate limit patterns
- Audit password complexity failures

### Monthly
- Review encryption key rotation status
- Audit security header effectiveness
- Review CSP violation reports

### Quarterly
- Rotate encryption master key
- Review and update security policies
- Perform security audit
- Update dependencies

## Troubleshooting

### Common Issues

#### Redis Connection Failures
```
Error: Redis connection error
```
**Solution**: Check Redis configuration and ensure Redis is running

#### Rate Limit Issues
```
Error: Rate limit exceeded
```
**Solution**: Wait for the rate limit window to reset or use admin function to reset rate limit

#### Encryption Key Missing
```
Error: ENCRYPTION_MASTER_KEY not configured
```
**Solution**: Generate and configure encryption key in environment variables

## Support and Contact

For security issues or questions:
- Email: security@nexusgames.com
- Documentation: Internal security wiki
- Emergency: Security incident response team

## Version History

- v1.0.0 (2025-12-15): Initial ISO 27001 & PCI DSS implementation
  - AES-256-GCM encryption service
  - Bcrypt password hashing
  - JWT token blacklist
  - Rate limiting guard
  - OWASP security headers
