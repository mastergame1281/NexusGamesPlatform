# Affiliate Postback Security Fixes

## Summary
Fixed critical security vulnerabilities in the Affiliate Postback system to prevent SSRF attacks, protect secrets, and enforce tenant isolation.

## Changes Made

### 1. SSRF Protection (Server-Side Request Forgery)

**Location:** `agents/partner-matrix/src/modules/postback/utils/url-security.util.ts` (NEW)

**Created security utility with:**
- `isUrlSafe(url: string): boolean` - Validates postback URLs before sending HTTP requests
- Blocks all private IP ranges per RFC 1918:
  - 10.0.0.0/8 (10.x.x.x)
  - 172.16.0.0/12 (172.16-31.x.x)
  - 192.168.0.0/16 (192.168.x.x)
- Blocks localhost and loopback addresses (127.x.x.x, localhost)
- Blocks link-local addresses (169.254.x.x) - prevents AWS metadata service access
- Blocks internal domain names (.local, .internal, .localhost, .lan, .corp)
- Enforces HTTPS in production environment
- Logs all blocked attempts with specific reason

**Integration:** `agents/partner-matrix/src/modules/postback/services/postback-sender.service.ts`
- Lines 9: Added import for security utilities
- Lines 174-212: Updated `buildPostbackUrl()` method
  - Added URL validation after building final URL
  - Throws error if URL fails security validation
  - Prevents HTTP requests to internal/private resources

**Attack Prevention:**
- Prevents attackers from configuring postback URLs to internal services
- Blocks access to cloud metadata services (AWS, Azure, GCP)
- Prevents internal network scanning via postback configuration
- Protects against data exfiltration to attacker-controlled internal IPs

### 2. Secrets Protection in Database and Logs

**Location:** `agents/partner-matrix/src/modules/postback/services/postback-sender.service.ts`

**Changes:**
- Lines 48-53: Added warning comments about secrets in database JSON
  - Documents that secrets (HMAC keys, bearer tokens) are stored in database
  - Added TODO to migrate to secure storage (AWS Secrets Manager, HashiCorp Vault)
  - Warning to never log secrets - use maskSecret() utility

- Lines 214-248: Updated `buildHeaders()` method
  - Added security comments about secret storage
  - Implemented secret masking for debug logs
  - Line 234: `maskSecret(config.securityConfig.secret)` for HMAC keys
  - Line 241: `maskSecret(config.securityConfig.token)` for bearer tokens
  - Only first 4 characters visible in logs (e.g., "secr********")

**Utility:** `agents/partner-matrix/src/modules/postback/utils/url-security.util.ts`
- `maskSecret(value: string): string` - Masks sensitive values for logging
- Shows first 4 characters + 8 asterisks maximum
- Handles undefined/empty values gracefully

**Attack Prevention:**
- Prevents secret exposure in application logs
- Reduces risk from log aggregation systems being compromised
- Makes secrets harder to discover during debugging/troubleshooting
- Documents the need for proper secrets management migration

### 3. Explicit Tenant Validation

**Location:** `agents/partner-matrix/src/modules/postback/controllers/postback.controller.ts`

**Updated all endpoints with explicit tenant validation:**

**GET /affiliates/:affiliateId/postback/config (Lines 34-62)**
- Added explicit tenantId check on line 56-58
- Verifies `affiliate.tenantId === req.user.tenantId`
- Prevents cross-tenant access even if affiliateId is known

**PUT /affiliates/:affiliateId/postback/config (Lines 64-109)**
- Added explicit tenantId check on line 89-92
- Validates tenant ownership before allowing configuration updates
- Prevents tenant A from updating tenant B's affiliate postback config

**POST /affiliates/:affiliateId/postback/test (Lines 111-156)**
- Added database lookup for affiliate on lines 128-131
- Explicit tenant validation on lines 137-139
- Prevents tenant A from testing tenant B's postback configuration

**GET /affiliates/:affiliateId/postback/logs (Lines 158-203)**
- Added database lookup for affiliate on lines 175-178
- Explicit tenant validation on lines 184-186
- Prevents cross-tenant access to postback logs

**GET /affiliates/:affiliateId/postback/stats (Lines 205-233)**
- Added database lookup for affiliate on lines 218-221
- Explicit tenant validation on lines 227-229
- Prevents cross-tenant access to postback statistics

**Attack Prevention:**
- Defense in depth: Multiple layers of tenant validation
- Prevents horizontal privilege escalation between tenants
- Guards against ID enumeration attacks
- Ensures tenant isolation even if affiliate IDs are predictable/sequential

## Testing

**Created comprehensive unit tests:** `agents/partner-matrix/src/modules/postback/utils/url-security.util.spec.ts`

**Test Coverage:**
- ✓ HTTPS URL validation
- ✓ HTTP blocking in production
- ✓ HTTP allowed in development
- ✓ Localhost blocking
- ✓ Loopback IP blocking (127.x.x.x)
- ✓ Private IP range 10.x.x.x blocking
- ✓ Private IP range 172.16-31.x.x blocking
- ✓ Non-private 172.x.x.x allowed (172.15, 172.32, etc.)
- ✓ Private IP range 192.168.x.x blocking
- ✓ Link-local 169.254.x.x blocking (AWS metadata)
- ✓ Internal domain name blocking (.local, .internal, .localhost, .lan, .corp)
- ✓ Invalid URL rejection
- ✓ Secret masking for various lengths
- ✓ Undefined/empty secret handling

## Files Changed

1. **NEW:** `agents/partner-matrix/src/modules/postback/utils/url-security.util.ts`
   - Security utility functions for URL validation and secret masking

2. **NEW:** `agents/partner-matrix/src/modules/postback/utils/url-security.util.spec.ts`
   - Comprehensive unit tests for security utilities

3. **MODIFIED:** `agents/partner-matrix/src/modules/postback/services/postback-sender.service.ts`
   - Integrated SSRF protection in URL building
   - Added secret masking in logging
   - Added warning comments about secrets in database

4. **MODIFIED:** `agents/partner-matrix/src/modules/postback/controllers/postback.controller.ts`
   - Added explicit tenant validation to all 5 endpoints
   - Defense-in-depth security checks

## Security Impact

### Before Fixes:
- ❌ Affiliates could configure postbacks to internal services
- ❌ Possible SSRF attacks against cloud metadata services
- ❌ Secrets logged in plaintext in application logs
- ❌ Tenant validation relied only on WHERE clause (implicit)
- ❌ Potential for cross-tenant data access

### After Fixes:
- ✅ All postback URLs validated before sending requests
- ✅ Private IPs, localhost, internal domains blocked
- ✅ HTTPS enforced in production
- ✅ Secrets masked in all log outputs (first 4 chars only)
- ✅ Explicit tenant validation on every endpoint
- ✅ Multiple layers of security (defense in depth)
- ✅ Comprehensive test coverage

## Recommendations for Future

1. **Migrate Secrets to Secure Storage**
   - Move HMAC keys and bearer tokens out of database JSON
   - Use AWS Secrets Manager, HashiCorp Vault, or similar
   - Implement secrets rotation policy

2. **Add Rate Limiting**
   - Limit postback test endpoint to prevent abuse
   - Implement per-tenant rate limits

3. **Add URL Allowlist Option**
   - Allow tenants to specify approved domain patterns
   - Reject any URLs not matching allowlist

4. **Audit Logging**
   - Log all postback configuration changes
   - Log all security validation failures
   - Alert on suspicious patterns

5. **DNS Resolution Validation**
   - Validate resolved IP addresses, not just hostname
   - Prevent DNS rebinding attacks
   - Check AAAA records (IPv6) for private ranges

## Compliance Notes

These fixes address:
- **OWASP Top 10 2021:** A10:2021 - Server-Side Request Forgery (SSRF)
- **OWASP Top 10 2021:** A01:2021 - Broken Access Control (tenant isolation)
- **OWASP Top 10 2021:** A09:2021 - Security Logging and Monitoring Failures (secret exposure)
- **CWE-918:** Server-Side Request Forgery (SSRF)
- **CWE-200:** Exposure of Sensitive Information to an Unauthorized Actor
- **CWE-639:** Authorization Bypass Through User-Controlled Key
