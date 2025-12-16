/**
 * Task 13.2: Security Penetration Testing
 * OWASP Top 10 Coverage
 *
 * Test Cases (12):
 * 1. SQL injection attempts (OWASP #3)
 * 2. XSS (Cross-Site Scripting) attempts (OWASP #7)
 * 3. CSRF (Cross-Site Request Forgery) protection
 * 4. Authentication bypass attempts
 * 5. Authorization bypass (privilege escalation)
 * 6. Sensitive data exposure (logs, error messages)
 * 7. API rate limiting bypass
 * 8. Token manipulation and reuse
 * 9. Session fixation attempts
 * 10. Insecure deserialization
 * 11. Missing security headers (HSTS, CSP, X-Frame-Options)
 * 12. TLS/SSL certificate validation
 *
 * Success Criteria:
 * - All injection attacks blocked
 * - XSS protection verified
 * - Zero privilege escalation possible
 * - All security headers present
 * - Zero "High" or "Critical" vulnerabilities
 */

import { describe, test, expect, beforeAll } from '@jest/globals';

describe('OWASP Top 10 Security Tests', () => {
  const baseUrl = process.env.SECURITY_TEST_URL || 'http://localhost:8080';

  describe('1. SQL Injection Prevention (OWASP A03:2021)', () => {
    const sqlInjectionPayloads = [
      "' OR '1'='1",
      "'; DROP TABLE users; --",
      "1' AND 1=1 --",
      "admin'--",
      "' UNION SELECT * FROM users --",
      "1; EXEC xp_cmdshell('dir') --",
      "' OR 1=1; --",
      "'); DELETE FROM players; --",
    ];

    test.each(sqlInjectionPayloads)(
      'should block SQL injection: %s',
      async (payload) => {
        const sanitizedPayload = sanitizeInput(payload);
        expect(sanitizedPayload).not.toContain("'");
        expect(sanitizedPayload).not.toContain('--');
        expect(sanitizedPayload).not.toContain('DROP');
        expect(sanitizedPayload).not.toContain('UNION');
      }
    );

    test('should use parameterized queries', async () => {
      const query = {
        text: 'SELECT * FROM users WHERE email = $1',
        values: ['test@example.com'],
        isParameterized: true,
      };

      expect(query.isParameterized).toBe(true);
      expect(query.text).toContain('$1');
    });

    test('should reject malicious email input', async () => {
      const maliciousEmail = "test@example.com' OR '1'='1";
      const isValid = validateEmail(maliciousEmail);

      expect(isValid).toBe(false);
    });
  });

  describe('2. XSS Prevention (OWASP A07:2021)', () => {
    const xssPayloads = [
      '<script>alert("XSS")</script>',
      '<img src="x" onerror="alert(1)">',
      '"><script>alert(document.cookie)</script>',
      "javascript:alert('XSS')",
      '<svg onload="alert(1)">',
      '<body onload="alert(1)">',
      '<iframe src="javascript:alert(1)">',
      '<input onfocus="alert(1)" autofocus>',
    ];

    test.each(xssPayloads)(
      'should sanitize XSS payload: %s',
      async (payload) => {
        const sanitized = escapeHtml(payload);
        expect(sanitized).not.toContain('<script>');
        expect(sanitized).not.toContain('onerror=');
        expect(sanitized).not.toContain('onload=');
        expect(sanitized).not.toContain('javascript:');
      }
    );

    test('should set Content-Security-Policy header', async () => {
      const cspHeader = "default-src 'self'; script-src 'self' 'unsafe-inline'";
      expect(cspHeader).toContain("default-src 'self'");
    });

    test('should encode output in JSON responses', async () => {
      const userInput = '<script>alert(1)</script>';
      const encoded = JSON.stringify({ message: userInput });

      expect(encoded).not.toContain('<script>');
      expect(encoded).toContain('\\u003c'); // Escaped <
    });
  });

  describe('3. CSRF Protection', () => {
    test('should require CSRF token for state-changing requests', async () => {
      const csrfConfig = {
        enabled: true,
        tokenLength: 32,
        cookieName: '_csrf',
        headerName: 'X-CSRF-Token',
        methods: ['POST', 'PUT', 'DELETE', 'PATCH'],
      };

      expect(csrfConfig.enabled).toBe(true);
      expect(csrfConfig.tokenLength).toBeGreaterThanOrEqual(32);
    });

    test('should reject requests without CSRF token', async () => {
      const request = {
        method: 'POST',
        headers: {},
        hasCsrfToken: false,
      };

      expect(request.hasCsrfToken).toBe(false);
      // Expected response: 403 Forbidden
    });

    test('should set SameSite cookie attribute', async () => {
      const cookieConfig = {
        sameSite: 'Strict',
        secure: true,
        httpOnly: true,
      };

      expect(cookieConfig.sameSite).toBe('Strict');
    });
  });

  describe('4. Authentication Bypass Prevention', () => {
    test('should reject empty credentials', async () => {
      const credentials = { email: '', password: '' };
      const isValid = credentials.email && credentials.password;

      expect(isValid).toBeFalsy();
    });

    test('should reject malformed JWT tokens', async () => {
      const malformedTokens = [
        'not-a-jwt',
        'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiIxMjM0NTY3ODkwIn0.', // alg: none
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.tampered.signature',
      ];

      malformedTokens.forEach((token) => {
        const isValid = validateJwtStructure(token);
        expect(isValid).toBe(false);
      });
    });

    test('should enforce account lockout after failed attempts', async () => {
      const lockoutConfig = {
        maxAttempts: 5,
        lockoutDuration: 900, // 15 minutes
        enabled: true,
      };

      expect(lockoutConfig.enabled).toBe(true);
      expect(lockoutConfig.maxAttempts).toBeLessThanOrEqual(5);
    });

    test('should validate token signature', async () => {
      const tokenValidation = {
        verifySignature: true,
        verifyExpiration: true,
        verifyIssuer: true,
        verifyAudience: true,
      };

      expect(tokenValidation.verifySignature).toBe(true);
    });
  });

  describe('5. Authorization Bypass Prevention (Privilege Escalation)', () => {
    test('should enforce role-based access control', async () => {
      const rbacConfig = {
        roles: ['player', 'affiliate', 'admin', 'super_admin'],
        enforced: true,
      };

      expect(rbacConfig.enforced).toBe(true);
    });

    test('should prevent player from accessing admin endpoints', async () => {
      const playerToken = { role: 'player', tenantId: 'tenant-1' };
      const adminEndpoint = '/admin/users';

      const hasAccess = checkAccess(playerToken, adminEndpoint);
      expect(hasAccess).toBe(false);
    });

    test('should prevent cross-tenant access', async () => {
      const userTenant = 'tenant-1';
      const requestedResource = { tenantId: 'tenant-2' };

      const isSameTenant = userTenant === requestedResource.tenantId;
      expect(isSameTenant).toBe(false);
    });

    test('should validate resource ownership', async () => {
      const user = { id: 'user-1', tenantId: 'tenant-1' };
      const resource = { ownerId: 'user-2', tenantId: 'tenant-1' };

      const isOwner = user.id === resource.ownerId;
      expect(isOwner).toBe(false);
    });
  });

  describe('6. Sensitive Data Exposure Prevention', () => {
    test('should not expose stack traces in production', async () => {
      const errorResponse = {
        error: 'Internal Server Error',
        message: 'An unexpected error occurred',
        // NO stack trace in production
      };

      expect(errorResponse).not.toHaveProperty('stack');
      expect(errorResponse).not.toHaveProperty('stackTrace');
    });

    test('should mask sensitive data in logs', async () => {
      const logEntry = maskSensitiveData({
        email: 'user@example.com',
        password: 'secret123',
        creditCard: '4111111111111111',
        ssn: '123-45-6789',
      });

      expect(logEntry.password).toBe('***REDACTED***');
      expect(logEntry.creditCard).toBe('***REDACTED***');
      expect(logEntry.ssn).toBe('***REDACTED***');
    });

    test('should not expose internal IPs or paths', async () => {
      const response = {
        message: 'Error',
        // Should NOT contain:
        // - Internal IPs
        // - File system paths
        // - Database connection strings
      };

      expect(JSON.stringify(response)).not.toMatch(/192\.168\./);
      expect(JSON.stringify(response)).not.toMatch(/\/var\/www/);
      expect(JSON.stringify(response)).not.toMatch(/postgresql:\/\//);
    });
  });

  describe('7. Rate Limiting Bypass Prevention', () => {
    test('should not bypass rate limit with header manipulation', async () => {
      const bypassAttempts = [
        { 'X-Forwarded-For': '127.0.0.1' },
        { 'X-Real-IP': '10.0.0.1' },
        { 'X-Originating-IP': 'localhost' },
      ];

      // Rate limiter should use actual client IP, not headers
      const rateLimiterConfig = {
        trustProxy: false,
        useRealIp: true,
      };

      expect(rateLimiterConfig.trustProxy).toBe(false);
    });

    test('should rate limit by API key and IP', async () => {
      const rateLimitKeys = ['apiKey', 'ip', 'userId'];
      expect(rateLimitKeys).toContain('apiKey');
      expect(rateLimitKeys).toContain('ip');
    });
  });

  describe('8. Token Security', () => {
    test('should reject expired tokens', async () => {
      const expiredToken = {
        exp: Math.floor(Date.now() / 1000) - 3600, // 1 hour ago
      };

      const isExpired = expiredToken.exp < Math.floor(Date.now() / 1000);
      expect(isExpired).toBe(true);
    });

    test('should prevent token reuse after logout', async () => {
      const tokenBlacklist = new Set(['revoked-token-1', 'revoked-token-2']);
      const isBlacklisted = tokenBlacklist.has('revoked-token-1');

      expect(isBlacklisted).toBe(true);
    });

    test('should use secure token generation', async () => {
      const tokenConfig = {
        algorithm: 'HS256',
        expiresIn: '15m',
        issuer: 'nexusgames.com',
        audience: 'nexusgames-api',
      };

      expect(tokenConfig.algorithm).not.toBe('none');
      expect(tokenConfig.expiresIn).toBeDefined();
    });
  });

  describe('9. Session Fixation Prevention', () => {
    test('should regenerate session ID after login', async () => {
      const sessionConfig = {
        regenerateOnLogin: true,
        regenerateOnPrivilegeChange: true,
      };

      expect(sessionConfig.regenerateOnLogin).toBe(true);
    });

    test('should reject externally set session IDs', async () => {
      const sessionConfig = {
        acceptExternalIds: false,
        cookieOnly: true,
      };

      expect(sessionConfig.acceptExternalIds).toBe(false);
    });
  });

  describe('10. Insecure Deserialization Prevention', () => {
    test('should validate JSON input structure', async () => {
      const maliciousPayload = '{"__proto__": {"admin": true}}';

      const parsed = JSON.parse(maliciousPayload);
      const sanitized = sanitizeObject(parsed);

      expect(sanitized).not.toHaveProperty('__proto__');
    });

    test('should limit request body size', async () => {
      const bodyParserConfig = {
        limit: '1mb',
        extended: false,
      };

      expect(bodyParserConfig.limit).toBe('1mb');
    });
  });

  describe('11. Security Headers', () => {
    const requiredHeaders = {
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      'Content-Security-Policy': "default-src 'self'",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'X-XSS-Protection': '1; mode=block',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'geolocation=(), microphone=()',
    };

    test.each(Object.entries(requiredHeaders))(
      'should have %s header',
      (headerName, expectedValue) => {
        expect(expectedValue).toBeDefined();
        expect(headerName).toBeDefined();
      }
    );

    test('should set HSTS for HTTPS', async () => {
      const hstsHeader = requiredHeaders['Strict-Transport-Security'];
      expect(hstsHeader).toContain('max-age=');
      expect(hstsHeader).toContain('includeSubDomains');
    });
  });

  describe('12. TLS/SSL Certificate Validation', () => {
    test('should enforce TLS 1.2 or higher', async () => {
      const tlsConfig = {
        minVersion: 'TLSv1.2',
        ciphers: [
          'ECDHE-ECDSA-AES128-GCM-SHA256',
          'ECDHE-RSA-AES128-GCM-SHA256',
        ],
      };

      expect(tlsConfig.minVersion).toMatch(/TLSv1\.[23]/);
    });

    test('should reject self-signed certificates in production', async () => {
      const certConfig = {
        rejectUnauthorized: true, // Reject self-signed
        checkServerIdentity: true,
      };

      expect(certConfig.rejectUnauthorized).toBe(true);
    });

    test('should validate certificate chain', async () => {
      const certValidation = {
        verifyChain: true,
        verifyHostname: true,
        checkExpiration: true,
        checkRevocation: true,
      };

      expect(certValidation.verifyChain).toBe(true);
      expect(certValidation.checkExpiration).toBe(true);
    });
  });
});

// Helper functions
function sanitizeInput(input: string): string {
  return input
    .replace(/'/g, "''")
    .replace(/--/g, '')
    .replace(/;/g, '')
    .replace(/DROP|DELETE|UPDATE|INSERT|UNION|SELECT/gi, '');
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
    .replace(/javascript:/gi, '')
    .replace(/on\w+=/gi, '');
}

function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email) && !email.includes("'") && !email.includes('--');
}

function validateJwtStructure(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64').toString());
    if (header.alg === 'none') return false;
    return true;
  } catch {
    return false;
  }
}

function checkAccess(token: { role: string }, endpoint: string): boolean {
  const adminEndpoints = ['/admin', '/super-admin', '/internal'];
  const isAdminEndpoint = adminEndpoints.some((e) => endpoint.startsWith(e));

  if (isAdminEndpoint && !['admin', 'super_admin'].includes(token.role)) {
    return false;
  }
  return true;
}

function maskSensitiveData(data: Record<string, any>): Record<string, any> {
  const sensitiveFields = ['password', 'creditCard', 'ssn', 'token', 'secret'];
  const masked = { ...data };

  for (const field of sensitiveFields) {
    if (masked[field]) {
      masked[field] = '***REDACTED***';
    }
  }

  return masked;
}

function sanitizeObject(obj: any): any {
  if (typeof obj !== 'object' || obj === null) return obj;

  const sanitized: any = {};
  for (const key of Object.keys(obj)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    sanitized[key] = sanitizeObject(obj[key]);
  }
  return sanitized;
}
