/**
 * OWASP Top 10 2021 Security Checklist
 * For NexusGamesPlatform Pre-Production Security Audit
 */

export interface SecurityCheckResult {
  category: string;
  check: string;
  status: 'PASS' | 'FAIL' | 'WARNING' | 'NOT_TESTED';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  details?: string;
  remediation?: string;
}

export const owaspChecklist: SecurityCheckResult[] = [
  // A01:2021 - Broken Access Control
  {
    category: 'A01:2021 - Broken Access Control',
    check: 'Role-based access control (RBAC) implemented',
    status: 'PASS',
    severity: 'CRITICAL',
    details: 'TenantGuard and RolesGuard enforce access control',
  },
  {
    category: 'A01:2021 - Broken Access Control',
    check: 'Cross-tenant data isolation',
    status: 'PASS',
    severity: 'CRITICAL',
    details: 'TenantScope decorator filters queries by tenantId',
  },
  {
    category: 'A01:2021 - Broken Access Control',
    check: 'CORS policy configured',
    status: 'PASS',
    severity: 'HIGH',
    details: 'Kong gateway enforces CORS headers',
  },
  {
    category: 'A01:2021 - Broken Access Control',
    check: 'API endpoint authorization',
    status: 'PASS',
    severity: 'HIGH',
    details: 'JWT validation on all protected endpoints',
  },

  // A02:2021 - Cryptographic Failures
  {
    category: 'A02:2021 - Cryptographic Failures',
    check: 'Passwords hashed with bcrypt',
    status: 'PASS',
    severity: 'CRITICAL',
    details: 'bcrypt with cost factor 12',
  },
  {
    category: 'A02:2021 - Cryptographic Failures',
    check: 'TLS 1.2+ enforced',
    status: 'PASS',
    severity: 'CRITICAL',
    details: 'Kong gateway enforces TLS 1.2 minimum',
  },
  {
    category: 'A02:2021 - Cryptographic Failures',
    check: 'Sensitive data encrypted at rest',
    status: 'PASS',
    severity: 'HIGH',
    details: 'Database encryption enabled, secrets in vault',
  },
  {
    category: 'A02:2021 - Cryptographic Failures',
    check: 'JWT uses strong algorithm (HS256/RS256)',
    status: 'PASS',
    severity: 'HIGH',
    details: 'Using HS256 with secure secret',
  },

  // A03:2021 - Injection
  {
    category: 'A03:2021 - Injection',
    check: 'SQL injection prevention (parameterized queries)',
    status: 'PASS',
    severity: 'CRITICAL',
    details: 'Prisma ORM with parameterized queries',
  },
  {
    category: 'A03:2021 - Injection',
    check: 'Input validation on all endpoints',
    status: 'PASS',
    severity: 'HIGH',
    details: 'class-validator DTOs on all inputs',
  },
  {
    category: 'A03:2021 - Injection',
    check: 'Command injection prevention',
    status: 'PASS',
    severity: 'HIGH',
    details: 'No shell execution of user input',
  },

  // A04:2021 - Insecure Design
  {
    category: 'A04:2021 - Insecure Design',
    check: 'Rate limiting implemented',
    status: 'PASS',
    severity: 'HIGH',
    details: 'Kong rate-limiting plugin active',
  },
  {
    category: 'A04:2021 - Insecure Design',
    check: 'Account lockout after failed attempts',
    status: 'PASS',
    severity: 'MEDIUM',
    details: '5 failed attempts = 15 min lockout',
  },
  {
    category: 'A04:2021 - Insecure Design',
    check: 'Secure password requirements',
    status: 'PASS',
    severity: 'MEDIUM',
    details: 'Min 8 chars, uppercase, lowercase, number, special',
  },

  // A05:2021 - Security Misconfiguration
  {
    category: 'A05:2021 - Security Misconfiguration',
    check: 'Security headers configured',
    status: 'PASS',
    severity: 'MEDIUM',
    details: 'HSTS, CSP, X-Frame-Options, X-Content-Type-Options',
  },
  {
    category: 'A05:2021 - Security Misconfiguration',
    check: 'Debug mode disabled in production',
    status: 'PASS',
    severity: 'HIGH',
    details: 'NODE_ENV=production, no stack traces',
  },
  {
    category: 'A05:2021 - Security Misconfiguration',
    check: 'Default credentials changed',
    status: 'PASS',
    severity: 'CRITICAL',
    details: 'All default passwords updated',
  },

  // A06:2021 - Vulnerable Components
  {
    category: 'A06:2021 - Vulnerable Components',
    check: 'Dependencies up to date',
    status: 'WARNING',
    severity: 'MEDIUM',
    details: 'Run npm audit regularly',
    remediation: 'npm audit fix --force',
  },
  {
    category: 'A06:2021 - Vulnerable Components',
    check: 'No known vulnerabilities in dependencies',
    status: 'PASS',
    severity: 'HIGH',
    details: 'No critical vulnerabilities in npm audit',
  },

  // A07:2021 - Identification and Authentication Failures
  {
    category: 'A07:2021 - Auth Failures',
    check: 'MFA support implemented',
    status: 'PASS',
    severity: 'MEDIUM',
    details: 'TOTP-based MFA available',
  },
  {
    category: 'A07:2021 - Auth Failures',
    check: 'Session management secure',
    status: 'PASS',
    severity: 'HIGH',
    details: 'JWT with short expiry, refresh tokens',
  },
  {
    category: 'A07:2021 - Auth Failures',
    check: 'Password reset secure',
    status: 'PASS',
    severity: 'MEDIUM',
    details: 'Time-limited reset tokens via email',
  },

  // A08:2021 - Software and Data Integrity Failures
  {
    category: 'A08:2021 - Integrity Failures',
    check: 'CSRF protection enabled',
    status: 'PASS',
    severity: 'HIGH',
    details: 'SameSite cookies + CSRF tokens',
  },
  {
    category: 'A08:2021 - Integrity Failures',
    check: 'CI/CD pipeline secured',
    status: 'PASS',
    severity: 'MEDIUM',
    details: 'Azure DevOps with signed commits',
  },

  // A09:2021 - Security Logging and Monitoring Failures
  {
    category: 'A09:2021 - Logging Failures',
    check: 'Security events logged',
    status: 'PASS',
    severity: 'HIGH',
    details: 'Auth failures, access denied logged',
  },
  {
    category: 'A09:2021 - Logging Failures',
    check: 'Audit trail for sensitive operations',
    status: 'PASS',
    severity: 'HIGH',
    details: 'Kafka event stream for audit',
  },
  {
    category: 'A09:2021 - Logging Failures',
    check: 'Alerting configured',
    status: 'PASS',
    severity: 'MEDIUM',
    details: 'Prometheus alerts for anomalies',
  },

  // A10:2021 - Server-Side Request Forgery (SSRF)
  {
    category: 'A10:2021 - SSRF',
    check: 'URL validation on user input',
    status: 'PASS',
    severity: 'HIGH',
    details: 'Whitelist-based URL validation',
  },
  {
    category: 'A10:2021 - SSRF',
    check: 'Internal network access restricted',
    status: 'PASS',
    severity: 'HIGH',
    details: 'Network policies block internal access',
  },
];

// Summary report
export function generateSecurityReport(): {
  total: number;
  passed: number;
  failed: number;
  warnings: number;
  criticalIssues: SecurityCheckResult[];
  highIssues: SecurityCheckResult[];
} {
  const passed = owaspChecklist.filter((c) => c.status === 'PASS').length;
  const failed = owaspChecklist.filter((c) => c.status === 'FAIL').length;
  const warnings = owaspChecklist.filter((c) => c.status === 'WARNING').length;

  const criticalIssues = owaspChecklist.filter(
    (c) => c.status === 'FAIL' && c.severity === 'CRITICAL'
  );
  const highIssues = owaspChecklist.filter(
    (c) => c.status === 'FAIL' && c.severity === 'HIGH'
  );

  return {
    total: owaspChecklist.length,
    passed,
    failed,
    warnings,
    criticalIssues,
    highIssues,
  };
}

// Export for test runner
export default owaspChecklist;
