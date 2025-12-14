# Security Module - Quick Reference Guide

## Setup

### 1. Install Dependencies
Already included in package.json:
- `bcrypt` - Password hashing
- `ioredis` - Redis client
- `class-validator` - Input validation

### 2. Configure Environment
Add to `.env` file:
```bash
# Generate encryption key (required)
ENCRYPTION_MASTER_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

# Redis (required for rate limiting and token blacklist)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

# Optional configurations
CSP_REPORT_URI=https://your-csp-report-endpoint.com/report
```

### 3. Import SecurityModule
Already added to `app.module.ts`:
```typescript
import { SecurityModule } from './modules/security/security.module';

@Module({
  imports: [
    SecurityModule, // Global module - services available everywhere
    // ... other modules
  ],
})
```

## Common Use Cases

### 1. Encrypt Sensitive Data
```typescript
import { EncryptionService } from './modules/security/services/encryption.service';

@Injectable()
export class PaymentService {
  constructor(private readonly encryption: EncryptionService) {}

  async saveCardData(cardNumber: string) {
    // Encrypt before saving to database
    const encrypted = this.encryption.encrypt(cardNumber);
    await this.repository.save({ cardNumber: encrypted });
  }

  async getCardData(id: string) {
    const record = await this.repository.findOne(id);
    // Decrypt when reading
    const cardNumber = this.encryption.decrypt(record.cardNumber);
    return cardNumber;
  }
}
```

### 2. Hash Passwords
```typescript
import { HashingService } from './modules/security/services/hashing.service';

@Injectable()
export class UserService {
  constructor(private readonly hashing: HashingService) {}

  async createUser(email: string, password: string) {
    // Validate password complexity
    this.hashing.validatePasswordComplexity(password);

    // Hash password
    const hashedPassword = await this.hashing.hashPassword(password);

    return this.repository.save({ email, password: hashedPassword });
  }

  async validatePassword(email: string, password: string) {
    const user = await this.repository.findByEmail(email);

    // Verify password
    return this.hashing.verifyPassword(password, user.password);
  }
}
```

### 3. Blacklist JWT Tokens (Logout)
```typescript
import { TokenBlacklistService } from './modules/security/services/token-blacklist.service';

@Injectable()
export class AuthService {
  constructor(private readonly tokenBlacklist: TokenBlacklistService) {}

  async logout(user: any, token: any) {
    const tokenId = token.jti; // JWT ID claim
    const expiresIn = token.exp - Math.floor(Date.now() / 1000);

    // Blacklist token
    await this.tokenBlacklist.blacklistToken(
      tokenId,
      expiresIn,
      'User logout'
    );

    // Remove session
    await this.tokenBlacklist.removeSession(user.id, token.sid);
  }

  async validateToken(tokenId: string) {
    // Check if token is blacklisted
    const isBlacklisted = await this.tokenBlacklist.isTokenBlacklisted(tokenId);

    if (isBlacklisted) {
      throw new UnauthorizedException('Token has been revoked');
    }
  }
}
```

### 4. Add Rate Limiting to Endpoints
```typescript
import { RateLimit } from './modules/security/guards/rate-limit.guard';

@Controller('auth')
export class AuthController {
  // Login: 5 attempts per 15 minutes
  @RateLimit(5, 900000)
  @Post('login')
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  // Password reset: 3 attempts per hour
  @RateLimit(3, 3600000)
  @Post('password/reset')
  async resetPassword(@Body() resetDto: ResetPasswordDto) {
    return this.authService.resetPassword(resetDto);
  }

  // API endpoint: 100 requests per minute (default)
  @Get('profile')
  async getProfile(@Req() req) {
    return req.user;
  }
}
```

### 5. HMAC Signatures (API Webhooks)
```typescript
import { HashingService } from './modules/security/services/hashing.service';

@Injectable()
export class WebhookService {
  constructor(private readonly hashing: HashingService) {}

  // Generate signature for outgoing webhook
  signWebhook(payload: any, secret: string): string {
    const data = JSON.stringify(payload);
    return this.hashing.generateHmac(data, secret);
  }

  // Verify incoming webhook signature
  verifyWebhook(payload: any, signature: string, secret: string): boolean {
    const data = JSON.stringify(payload);
    return this.hashing.verifyHmac(data, signature, secret);
  }
}
```

## Password Requirements

All passwords must meet these requirements:
- ✓ Minimum 12 characters
- ✓ At least 1 uppercase letter (A-Z)
- ✓ At least 1 lowercase letter (a-z)
- ✓ At least 1 number (0-9)
- ✓ At least 1 special character (!@#$%^&*()_+-=[]{}|;:,.<>?)
- ✗ No repeating characters (e.g., 'aaa')
- ✗ No sequential characters (e.g., 'abc', '123')

## Rate Limiting

### Default Limits
- **Login endpoints**: 5 attempts / 15 minutes
- **API endpoints**: 100 requests / minute
- **Password reset**: 3 attempts / hour

### Custom Limits
```typescript
@RateLimit(limit, windowMs)
// limit: Maximum number of requests
// windowMs: Time window in milliseconds
```

### Response Headers
When rate limited, the response includes:
- `X-RateLimit-Limit`: Maximum allowed
- `X-RateLimit-Remaining`: Requests remaining
- `X-RateLimit-Reset`: Reset timestamp
- `429 Too Many Requests` status code

## Security Headers

Automatically applied to all responses:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `X-XSS-Protection: 1; mode=block`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
- `Content-Security-Policy: default-src 'self'; ...`
- `Referrer-Policy: strict-origin-when-cross-origin`

Sensitive endpoints (auth, payment, kyc) also get:
- `Cache-Control: no-store, no-cache, must-revalidate, private`

## Encryption Format

Encrypted data format: `iv:authTag:ciphertext`
- **iv**: Initialization vector (16 bytes, hex)
- **authTag**: Authentication tag (16 bytes, hex)
- **ciphertext**: Encrypted data (hex)

Example:
```
a1b2c3d4e5f6....:f1e2d3c4b5a6....:9f8e7d6c5b4a....
```

## Common Errors

### ENCRYPTION_MASTER_KEY not configured
```
Error: ENCRYPTION_MASTER_KEY not configured - PCI DSS violation
```
**Fix**: Add 64-character hex key to .env file
```bash
ENCRYPTION_MASTER_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
```

### Password complexity failed
```
Error: Password must contain at least one uppercase letter
```
**Fix**: Use `generateSecurePassword()` or meet all requirements

### Rate limit exceeded
```
429 Too Many Requests: Rate limit exceeded
```
**Fix**: Wait for rate limit window to reset or contact admin

### Redis connection error
```
Error: Redis connection error
```
**Fix**: Ensure Redis is running and configured correctly

## Testing

### Test Encryption
```typescript
// In your test file
describe('Encryption', () => {
  it('should encrypt and decrypt data', () => {
    const plaintext = 'sensitive data';
    const encrypted = encryptionService.encrypt(plaintext);
    const decrypted = encryptionService.decrypt(encrypted);

    expect(decrypted).toBe(plaintext);
    expect(encrypted).not.toBe(plaintext);
  });
});
```

### Test Password Hashing
```typescript
describe('Password Hashing', () => {
  it('should hash and verify password', async () => {
    const password = 'SecureP@ssw0rd123';
    const hash = await hashingService.hashPassword(password);
    const isValid = await hashingService.verifyPassword(password, hash);

    expect(isValid).toBe(true);
  });

  it('should reject weak passwords', () => {
    expect(() => {
      hashingService.validatePasswordComplexity('weak');
    }).toThrow();
  });
});
```

### Test Rate Limiting
```bash
# Test login rate limit (should fail after 5 attempts)
for i in {1..10}; do
  curl -X POST http://localhost:3000/auth/login \
    -H "Content-Type: application/json" \
    -d '{"username": "test", "password": "wrong"}'
  echo "Attempt $i"
done
```

## Best Practices

### DO
✓ Always encrypt PII (Personally Identifiable Information)
✓ Always encrypt payment card data (PCI DSS)
✓ Hash passwords with bcrypt (never plain text)
✓ Validate password complexity before hashing
✓ Use HMAC for webhook signatures
✓ Blacklist tokens on logout
✓ Apply rate limiting to authentication endpoints
✓ Monitor rate limit violations
✓ Rotate encryption keys every 90 days

### DON'T
✗ Store passwords in plain text
✗ Use weak encryption (DES, RC4, MD5)
✗ Hard-code encryption keys
✗ Store encryption keys in database
✗ Skip input validation
✗ Ignore rate limit violations
✗ Use synchronous bcrypt in production (use async)
✗ Share encryption keys between environments

## Quick Commands

### Generate Encryption Key
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Generate Secure Password
```typescript
const password = hashingService.generateSecurePassword(16);
```

### Check Active Sessions
```typescript
const sessions = await tokenBlacklistService.getActiveSessions(userId);
console.log(`User has ${sessions.length} active sessions`);
```

### Reset Rate Limit (Admin)
```typescript
await rateLimitGuard.resetRateLimit('user:123');
```

## Support

For questions or issues:
1. Check `SECURITY_IMPLEMENTATION.md` for detailed documentation
2. Review error logs in console
3. Contact security team: security@nexusgames.com

## Compliance

This module implements:
- **ISO 27001**: A.9, A.10, A.12, A.14
- **PCI DSS v4.0**: Requirements 3, 4, 6, 8, 10
- **OWASP Top 10**: Security headers and best practices
