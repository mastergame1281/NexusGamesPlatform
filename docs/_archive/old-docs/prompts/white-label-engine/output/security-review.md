# Security Review Report: White-Label-Engine

**Scope:** Authentication, Authorization, Multi-Tenancy Isolation
**Files Reviewed:**
- `src/modules/api/guards/api-key.guard.ts`
- `src/modules/api/api-key.service.ts`
- `src/common/guards/jwt-auth.guard.ts`
- `src/middleware/tenant-resolver.middleware.ts`

---

## Executive Summary

| Risk Level | Count | Status |
|------------|-------|--------|
| Critical | 1 | Needs Fix |
| High | 4 | Needs Fix |
| Medium | 5 | Should Fix |
| Low | 3 | Optional |
| **Total** | **13** | |

**Overall Assessment:** The white-label-engine has a solid security foundation with proper bcrypt hashing, JWT validation, and rate limiting. However, several vulnerabilities need attention, particularly around timing attacks, tenant isolation, and API key handling.

---

## CRITICAL Issues

### 1. API Key in URL Query Parameter Exposes Key in Logs
**File:** `api-key.guard.ts:66-68`
**OWASP:** A01:2021 Broken Access Control

**Problem:**
API key can be passed via query parameter `?api_key=xxx`, which:
- Gets logged in web server access logs
- Gets stored in browser history
- Appears in referrer headers
- May be cached by proxies

**Current Code:**
```typescript
const queryKey = request.query.api_key;
if (queryKey) {
  return queryKey;
}
```

**Remediation:**
Remove query parameter support entirely, or mark it as deprecated with clear warnings:
```typescript
// REMOVED - Query parameter API key support (security risk)
// API keys should only be passed via Authorization header or X-API-Key header
```

**Impact:** API keys may be exposed and compromised through server logs or browser history.

---

## HIGH Severity Issues

### 2. bcrypt.compare Not Timing-Safe
**File:** `api-key.service.ts:105`
**OWASP:** A02:2021 Cryptographic Failures

**Problem:**
While `bcrypt.compare()` is generally timing-safe for the comparison itself, the overall validation flow leaks timing information:
- `findOne` returns early if key not found
- Different error paths have different timing

**Current Code:**
```typescript
const apiKey = await this.apiKeyRepository...getOne();
if (!apiKey) {
  throw new UnauthorizedException('Invalid API key');  // Early return
}
// ... more checks ...
const isValid = await bcrypt.compare(secret, apiKey.secret);
```

**Remediation:**
Normalize timing for all paths:
```typescript
async validate(keyWithSecret: string): Promise<TenantApiKey> {
  const [key, secret] = keyWithSecret.split('.');

  if (!key || !secret) {
    // Add fake timing to match successful validation
    await bcrypt.compare('fake', '$2a$10$dummyhashtopreventtiming');
    throw new UnauthorizedException('Invalid API key');
  }

  const apiKey = await this.findByKeyWithTiming(key);

  // Always perform comparison even if key not found (prevents timing attack)
  const dummyHash = '$2a$10$dummyhashtopreventtimingattacks';
  const isValid = await bcrypt.compare(secret, apiKey?.secret || dummyHash);

  if (!apiKey || !isValid || apiKey.status !== ApiKeyStatus.ACTIVE) {
    throw new UnauthorizedException('Invalid API key');
  }
  // ...
}
```

---

### 3. Kong Header Trust Without Validation
**File:** `jwt-auth.guard.ts:62-68`
**OWASP:** A07:2021 Identification and Authentication Failures

**Problem:**
If `X-Consumer-Custom-ID` header is present, the request is automatically trusted without verifying it came from Kong. An attacker could forge this header to bypass JWT validation.

**Current Code:**
```typescript
const kongValidated = request.headers['x-consumer-custom-id'];
if (kongValidated) {
  request.user = this.extractUserFromKongHeaders(request);
  return true;  // Blindly trusts header
}
```

**Remediation:**
1. Verify Kong headers with a shared secret or internal IP check:
```typescript
const kongValidated = request.headers['x-consumer-custom-id'];
const kongSecret = request.headers['x-kong-request-id'];

if (kongValidated && this.isValidKongRequest(request)) {
  request.user = this.extractUserFromKongHeaders(request);
  return true;
}

private isValidKongRequest(request: Request): boolean {
  // Option 1: Check request came from internal network
  const clientIp = request.ip || request.socket.remoteAddress;
  const internalIps = this.configService.get('KONG_INTERNAL_IPS', '').split(',');
  return internalIps.includes(clientIp);

  // Option 2: Verify Kong signature header
  // const signature = request.headers['x-kong-signature'];
  // return this.verifyKongSignature(signature, request);
}
```

2. Or strip these headers at the load balancer for external traffic.

---

### 4. Tenant Resolver Doesn't Validate Tenant Ownership
**File:** `tenant-resolver.middleware.ts:60-70`
**OWASP:** A01:2021 Broken Access Control

**Problem:**
Any request with `X-Tenant-ID` header can set the tenant context. There's no validation that the authenticated user belongs to that tenant.

**Current Code:**
```typescript
const tenantId = req.headers['x-tenant-id'] as string;
if (tenantId) {
  try {
    tenant = await this.tenantService.findOne(tenantId);
  } catch {
    // Tenant not found
  }
}
```

**Remediation:**
Cross-validate tenant access with authenticated user:
```typescript
// In a later guard or validation layer:
async validateTenantAccess(request: AuthenticatedRequest): Promise<boolean> {
  const resolvedTenantId = request.tenantId;
  const userTenantId = request.user?.tenantId;

  // Super admins can access any tenant
  if (request.user?.roles?.includes('SUPER_ADMIN')) {
    return true;
  }

  // Regular users must match tenant
  if (resolvedTenantId !== userTenantId) {
    throw new ForbiddenException('Access to this tenant is not allowed');
  }

  return true;
}
```

---

### 5. No IP Whitelist Enforcement in API Key Validation
**File:** `api-key.service.ts:78-112`
**OWASP:** A01:2021 Broken Access Control

**Problem:**
The `TenantApiKey` entity has `allowedIps` field, but it's never checked during validation.

**Remediation:**
```typescript
async validate(keyWithSecret: string, clientIp?: string): Promise<TenantApiKey> {
  // ... existing validation ...

  // Check IP whitelist if configured
  if (apiKey.allowedIps && apiKey.allowedIps.length > 0) {
    if (!clientIp || !apiKey.allowedIps.includes(clientIp)) {
      throw new UnauthorizedException('Request IP not in whitelist');
    }
  }

  return apiKey;
}
```

Update guard to pass client IP:
```typescript
const validatedKey = await this.apiKeyService.validate(apiKey, request.ip);
```

---

## MEDIUM Severity Issues

### 6. Error Messages Reveal System Information
**File:** `api-key.service.ts:91-108`
**OWASP:** A09:2021 Security Logging and Monitoring Failures

**Problem:**
Different error messages for different failure modes allow attackers to enumerate valid keys:
- "Invalid API key format" - format wrong
- "Invalid API key" - key not found
- "API key is not active" - key exists but suspended
- "API key has expired" - key exists but expired

**Remediation:**
Use generic error message for all authentication failures:
```typescript
// Use same message for all auth failures
throw new UnauthorizedException('Invalid API key');
```

---

### 7. Rate Limit Check After Validation
**File:** `api-key.guard.ts:17-24`
**OWASP:** A04:2021 Insecure Design

**Problem:**
Rate limit is checked after API key validation, meaning an attacker can still perform bcrypt comparisons even when rate limited.

**Current Flow:**
1. Validate API key (expensive bcrypt operation)
2. Check rate limit
3. Execute request

**Recommended Flow:**
1. Check rate limit by key ID (from cache)
2. Validate API key
3. Execute request

**Remediation:**
```typescript
async canActivate(context: ExecutionContext): Promise<boolean> {
  const request = context.switchToHttp().getRequest();
  const apiKeyString = this.extractApiKey(request);

  if (!apiKeyString) {
    throw new UnauthorizedException('API key required');
  }

  // Extract key (without secret) for rate limit check
  const [keyId] = apiKeyString.split('.');

  // Check rate limit FIRST (fast, no crypto)
  const preRateLimit = await this.apiKeyService.checkRateLimitByKey(keyId);
  if (!preRateLimit.allowed) {
    throw new UnauthorizedException('Rate limit exceeded');
  }

  // Then validate (expensive bcrypt operation)
  const validatedKey = await this.apiKeyService.validate(apiKeyString);
  // ...
}
```

---

### 8. Tenant Resolution Allows Enumeration
**File:** `tenant-resolver.middleware.ts:32-82`
**OWASP:** A01:2021 Broken Access Control

**Problem:**
Different responses for valid vs invalid tenants allow enumeration:
- Valid active tenant: Request proceeds
- Valid inactive tenant: 403 with "Tenant is not active"
- Invalid tenant: Request proceeds without tenant context

**Remediation:**
Normalize responses to prevent enumeration:
```typescript
if (!tenant) {
  return res.status(400).json({
    error: 'Tenant context required',
    code: 'TENANT_REQUIRED',
  });
}

if (!tenant.isActive) {
  // Use same error message
  return res.status(400).json({
    error: 'Tenant context required',
    code: 'TENANT_REQUIRED',
  });
}
```

---

### 9. No Maximum Failed Attempts Tracking
**File:** `api-key.service.ts`
**OWASP:** A07:2021 Identification and Authentication Failures

**Problem:**
No tracking of failed authentication attempts. Attackers can brute-force API key secrets indefinitely.

**Remediation:**
Track failed attempts and implement lockout:
```typescript
async validate(keyWithSecret: string): Promise<TenantApiKey> {
  const [key, secret] = keyWithSecret.split('.');

  // Check if key is locked out
  const lockoutKey = `api_key_lockout:${key}`;
  const failedAttempts = await this.redis.get(lockoutKey);
  if (failedAttempts && parseInt(failedAttempts) >= 5) {
    throw new UnauthorizedException('API key temporarily locked');
  }

  // ... validation logic ...

  if (!isValid) {
    // Increment failed attempts
    await this.redis.incr(lockoutKey);
    await this.redis.expire(lockoutKey, 900); // 15 minute lockout
    throw new UnauthorizedException('Invalid API key');
  }

  // Clear failed attempts on success
  await this.redis.del(lockoutKey);
  return apiKey;
}
```

---

### 10. Sensitive Data in Usage Logs
**File:** `api-key.service.ts:165-186`
**OWASP:** A09:2021 Security Logging and Monitoring Failures

**Problem:**
Usage logging includes full endpoint paths which may contain sensitive data in URLs (e.g., `/users/:userId/sensitive-data`).

**Remediation:**
Sanitize endpoints before logging:
```typescript
async logUsage(
  apiKeyId: string,
  tenantId: string,
  endpoint: string,
  // ...
): Promise<void> {
  // Remove UUIDs and sensitive params from endpoint
  const sanitizedEndpoint = endpoint
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .replace(/\?.*$/, ''); // Remove query params

  const usage = this.usageRepository.create({
    apiKeyId,
    tenantId,
    endpoint: sanitizedEndpoint,
    // ...
  });
  // ...
}
```

---

## LOW Severity Issues

### 11. Missing HTTPS Enforcement
**File:** Global configuration
**OWASP:** A02:2021 Cryptographic Failures

**Problem:**
No explicit HTTPS-only enforcement for API key transmission.

**Remediation:**
- Add `Strict-Transport-Security` header
- Reject API key requests over HTTP in production:

```typescript
if (process.env.NODE_ENV === 'production' && request.protocol !== 'https') {
  throw new UnauthorizedException('HTTPS required for API authentication');
}
```

---

### 12. API Key Prefix Not Unique Per Environment
**File:** `api-key.service.ts:275-276`
**OWASP:** A05:2021 Security Misconfiguration

**Problem:**
All API keys use `nxg_` prefix regardless of environment, making it impossible to distinguish production vs staging keys.

**Remediation:**
```typescript
private generateApiKey(): string {
  const envPrefix = this.configService.get('API_KEY_PREFIX', 'nxg');
  // Production: nxg_prod_xxx, Staging: nxg_stg_xxx
  return `${envPrefix}_${crypto.randomBytes(16).toString('hex')}`;
}
```

---

### 13. No Audit Log for Security Events
**File:** All guards and services
**OWASP:** A09:2021 Security Logging and Monitoring Failures

**Problem:**
No dedicated audit logging for security-sensitive events like:
- Failed authentication attempts
- Permission denied
- API key creation/revocation
- Tenant suspension

**Remediation:**
Implement centralized security audit logging:
```typescript
@Injectable()
export class SecurityAuditService {
  async log(event: {
    type: 'AUTH_FAILURE' | 'AUTH_SUCCESS' | 'PERMISSION_DENIED' | 'API_KEY_CREATED' | ...;
    tenantId?: string;
    userId?: string;
    apiKeyId?: string;
    ipAddress?: string;
    details?: Record<string, any>;
  }): Promise<void> {
    // Log to dedicated security audit table and/or SIEM
  }
}
```

---

## Positive Security Observations

1. **bcrypt with good cost factor** - Uses cost factor 10 for API key hashing
2. **Secrets never returned after creation** - API key secret only shown once
3. **Rate limiting implemented** - Per-minute, per-hour, per-day limits
4. **JWT validation via auth-service** - Centralized token validation
5. **Status checks on API keys** - Validates ACTIVE status before allowing
6. **Expiration handling** - Automatic expiry check and status update
7. **Usage logging** - Comprehensive API usage tracking for forensics

---

## Remediation Priority

| Priority | Issue | Effort |
|----------|-------|--------|
| P0 | Remove query param API key support | Low |
| P0 | Add Kong header validation | Medium |
| P1 | Normalize timing for auth failures | Medium |
| P1 | Add tenant ownership validation | Medium |
| P1 | Implement IP whitelist enforcement | Low |
| P2 | Implement brute-force protection | Medium |
| P2 | Normalize error messages | Low |
| P2 | Reorder rate limit check | Low |
| P3 | Add security audit logging | High |
| P3 | Sanitize logged endpoints | Low |

---

## Compliance Notes

### GDPR
- IP address logging requires disclosure in privacy policy
- User-agent logging may be considered personal data
- Data retention policy needed for usage logs

### PCI-DSS
- API keys transmitted in query params violate requirement 4.1
- Need to implement failed authentication lockout (req 8.1.6)
- Security audit logging required (req 10.x)

---

*Report generated: 2024*
*Next review recommended: Quarterly*
