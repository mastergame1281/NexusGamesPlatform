# 🔒 Security Hardening Checklist

**Owner:** Security Team
**Status:** 🔴 Not Started
**Priority:** P0 (Blocker)
**Target Date:** ________
**Last Updated:** 2025-12-28

---

## 📋 Overview

Comprehensive security checklist for NexusGamesPlatform production deployment. All items must be completed and verified before production launch.

**Security Classification:** HIGH (Financial transactions + Player data)

---

## 🎯 Security Objectives

- [ ] Protect player financial data (PCI DSS compliance)
- [ ] Ensure multi-tenant data isolation
- [ ] Prevent unauthorized access to production systems
- [ ] Implement defense-in-depth strategy
- [ ] Enable comprehensive audit logging
- [ ] Establish incident response procedures

---

## 🔐 1. Secret Management

### Azure Key Vault Setup

- [ ] Production Key Vault provisioned
- [ ] Access policies configured (least privilege)
- [ ] Soft delete enabled
- [ ] Purge protection enabled
- [ ] Network restrictions applied (private endpoint)
- [ ] Audit logging enabled

### Kubernetes External Secrets

- [ ] External Secrets Operator installed
- [ ] Azure Key Vault integration configured
- [ ] SecretStore resources created per namespace
- [ ] All sensitive env vars migrated to secrets
- [ ] Secret rotation strategy documented

### Secrets Inventory

| Secret Name | Type | Location | Rotation Frequency | Owner | Last Rotated |
|-------------|------|----------|-------------------|-------|--------------|
| DATABASE_URL | Connection String | Key Vault | 90 days | DevOps | Never (new) |
| JWT_SECRET | Token Signing Key | Key Vault | 180 days | Security | Never (new) |
| ENCRYPTION_KEY | AES-256 Key | Key Vault | 180 days | Security | Never (new) |
| Pay2Local API Keys | Per-tenant | Database (encrypted) | 90 days | FinOps | N/A |
| Stripe API Keys | Per-tenant | Database (encrypted) | 90 days | FinOps | N/A |
| Redis Password | Password | Key Vault | 90 days | DevOps | Never (new) |
| Kafka SASL Credentials | Username/Password | Key Vault | 90 days | DevOps | Never (new) |

### Rotation Procedures

- [ ] Documented rotation procedure for each secret type
- [ ] Zero-downtime rotation tested
- [ ] Automated rotation scripts created (where applicable)
- [ ] Calendar reminders set for manual rotations

---

## 🌐 2. Network Security

### Network Policies

- [ ] NetworkPolicy CRDs enabled in AKS
- [ ] Default deny-all policy applied
- [ ] Explicit allow rules for:
  - [ ] Frontend → Backend API
  - [ ] Services → PostgreSQL
  - [ ] Services → Redis
  - [ ] Services → Kafka
  - [ ] Services → External APIs (egress)
- [ ] Namespace isolation configured
- [ ] Kong ingress isolated from backend services

### Network Topology

```
Internet
    ↓
[Azure Load Balancer]
    ↓
[Kong API Gateway] ← Rate limiting, Auth, WAF
    ↓
[Kubernetes Services]
    ↓
[Application Pods] ← NetworkPolicy enforced
    ↓
[Azure Database for PostgreSQL] ← Private endpoint
```

**NetworkPolicy Example:**

```yaml
# Deny all ingress by default
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-ingress
  namespace: applications
spec:
  podSelector: {}
  policyTypes:
  - Ingress
```

- [ ] All critical services have explicit NetworkPolicies
- [ ] Policies tested and validated

### Ingress Security

- [ ] Kong rate limiting configured per tenant
- [ ] Kong request size limits (prevent payload bombs)
- [ ] Kong IP whitelisting for admin APIs
- [ ] SSL/TLS termination at Kong
- [ ] HTTP → HTTPS redirect enforced
- [ ] HSTS headers enabled
- [ ] Security headers configured:
  - [ ] X-Frame-Options: DENY
  - [ ] X-Content-Type-Options: nosniff
  - [ ] X-XSS-Protection: 1; mode=block
  - [ ] Content-Security-Policy

### Firewall Rules

- [ ] AKS API server authorized IP ranges configured
- [ ] Database firewall rules (private endpoint preferred)
- [ ] Egress filtering for suspicious destinations
- [ ] DDoS protection enabled (Azure DDoS Standard)

---

## 🛡️ 3. Pod Security

### Pod Security Standards

**Level:** Restricted (most secure)

- [ ] Pod Security Admission controller enabled
- [ ] Restricted policy enforced in `applications` namespace
- [ ] All pods comply with restricted policy:
  - [ ] Non-root user (runAsNonRoot: true)
  - [ ] Read-only root filesystem (where possible)
  - [ ] Dropped all capabilities
  - [ ] No privileged containers
  - [ ] No host network/PID/IPC access

### Security Context Example

```yaml
securityContext:
  runAsNonRoot: true
  runAsUser: 1000
  fsGroup: 1000
  readOnlyRootFilesystem: true
  allowPrivilegeEscalation: false
  capabilities:
    drop:
      - ALL
```

### Container Image Security

- [ ] Base images from trusted sources only (official Node.js, etc.)
- [ ] Minimal base images (Alpine, Distroless)
- [ ] No secrets in container images
- [ ] Image vulnerability scanning enabled (Azure Container Registry)
- [ ] Critical vulnerabilities remediated
- [ ] Image signing implemented (optional but recommended)
- [ ] Automated image updates for security patches

### Service Accounts

- [ ] Unique ServiceAccount per service
- [ ] Default ServiceAccount token automount disabled
- [ ] RBAC roles with least privilege
- [ ] No cluster-admin roles in production

---

## 🗄️ 4. Database Security

### PostgreSQL Hardening

- [ ] SSL/TLS connections enforced (sslmode=require)
- [ ] Firewall rules (private endpoint preferred)
- [ ] Separate database users per service
- [ ] Least privilege grants:
  ```sql
  GRANT SELECT, INSERT, UPDATE, DELETE ON schema.table TO service_user;
  -- NO GRANT ALL, NO SUPERUSER
  ```
- [ ] Connection pooling (PgBouncer) with limited connections
- [ ] Encryption at rest enabled (Azure managed keys)
- [ ] Audit logging enabled for:
  - [ ] Failed login attempts
  - [ ] DDL changes (CREATE, ALTER, DROP)
  - [ ] Access to sensitive tables (Payment, Wallet, Player)
- [ ] Regular backup verification (test restores)

### Database Access Control Matrix

| Service | Database User | Permissions | Tables/Schemas |
|---------|--------------|-------------|----------------|
| auth-service | auth_svc_user | SELECT, INSERT, UPDATE | User, Role, Session |
| money-matrix | money_svc_user | SELECT, INSERT, UPDATE | Payment, Wallet, Transaction |
| gammatrix-core | game_svc_user | SELECT, INSERT, UPDATE | Game, Player, Bonus |
| partner-matrix | partner_svc_user | SELECT, INSERT, UPDATE | Affiliate, Commission |

- [ ] Row-Level Security (RLS) policies enabled for multi-tenant tables
- [ ] Test cross-tenant data access prevention

---

## 🔑 5. Authentication & Authorization

### JWT Strategy

- [ ] JWT_SECRET rotated and secured in Key Vault
- [ ] Token expiration configured:
  - Access token: 15 minutes
  - Refresh token: 7 days
- [ ] Token blacklisting implemented (Redis)
- [ ] Token payload minimal (sub, email, tenantId, roles)
- [ ] No sensitive data in JWT payload

### RBAC (Kubernetes)

- [ ] Production namespace isolated
- [ ] RBAC roles defined:
  - [ ] cluster-admin (emergency only)
  - [ ] developer (read-only access)
  - [ ] sre (limited write access)
  - [ ] ci-cd (deployment automation)
- [ ] User/group bindings configured with Azure AD
- [ ] MFA enforced for kubectl access
- [ ] Audit logging enabled for all kubectl commands

### API Authentication

- [ ] All endpoints require authentication (except health checks)
- [ ] Admin endpoints require elevated roles
- [ ] Tenant ID validation in all requests
- [ ] API rate limiting per tenant/user
- [ ] Brute force protection (account lockout)

---

## 🔍 6. Audit Logging

### Application Logs

- [ ] Structured logging (JSON format)
- [ ] Log levels configured (INFO in production)
- [ ] Sensitive data masked:
  - [ ] Credit card numbers
  - [ ] Passwords
  - [ ] JWT tokens (log only header, not signature)
  - [ ] API keys
- [ ] Request/response correlation IDs
- [ ] User actions logged (who did what when)

### Security Event Logging

- [ ] Failed login attempts
- [ ] Permission denied errors
- [ ] Admin actions (create tenant, change permissions)
- [ ] Payment transactions (full audit trail)
- [ ] Configuration changes
- [ ] Secret access (Key Vault audit logs)

### Log Retention

| Log Type | Retention Period | Storage Tier | Reason |
|----------|-----------------|--------------|--------|
| Application Logs | 90 days | Hot | Troubleshooting |
| Security Audit Logs | 2 years | Cool | Compliance |
| Financial Transaction Logs | 7 years | Archive | Legal requirement |
| Access Logs (Kubernetes) | 1 year | Cool | Security audit |

### Log Analysis

- [ ] Centralized logging (ELK, Azure Log Analytics, Loki)
- [ ] Security alerts configured:
  - [ ] Multiple failed logins from same IP
  - [ ] Unusual API access patterns
  - [ ] Large data exports
  - [ ] Permission escalation attempts
- [ ] Log correlation across services

---

## 🚨 7. Vulnerability Management

### Security Scanning

- [ ] Container image scanning (Azure Defender for Containers)
- [ ] Dependency vulnerability scanning (npm audit, Snyk)
- [ ] Infrastructure as Code scanning (Terraform, Helm)
- [ ] Regular penetration testing scheduled (quarterly)
- [ ] OWASP Top 10 testing completed
- [ ] Bug bounty program established (optional)

### Vulnerability Remediation SLA

| Severity | Remediation Time | Escalation |
|----------|-----------------|------------|
| Critical | 24 hours | Immediate page |
| High | 7 days | Daily standups |
| Medium | 30 days | Sprint planning |
| Low | 90 days | Backlog |

### Security Patch Management

- [ ] Automated security updates for base images
- [ ] Node security patches (AKS auto-upgrade)
- [ ] Dependency updates monitored (Dependabot, Renovate)
- [ ] Patch testing in staging before production
- [ ] Emergency patch procedure documented

---

## 🎭 8. Multi-Tenant Security

### Data Isolation

- [ ] All queries include WHERE tenantId = ?
- [ ] Database Row-Level Security (RLS) as safety net
- [ ] Automated tests for cross-tenant data leakage
- [ ] Code review checklist includes tenantId validation
- [ ] Tenant ID immutability enforced (cannot be changed after creation)

### API Isolation

- [ ] Tenant ID extracted from JWT (not request body)
- [ ] Kong plugins for tenant rate limiting
- [ ] Separate Redis namespaces per tenant (if needed)
- [ ] Kafka topics partitioned by tenant
- [ ] Tenant quotas enforced (API calls, storage, compute)

### Testing Cross-Tenant Isolation

- [ ] Create 2 test tenants in staging
- [ ] Attempt to access Tenant A data with Tenant B token
- [ ] Verify database queries include tenantId filter
- [ ] Verify error messages don't leak tenant information

---

## 🛠️ 9. Incident Response

### Security Incident Response Plan

- [ ] Incident severity classification defined
- [ ] Incident response team assigned
- [ ] Communication plan established
- [ ] Runbooks created:
  - [ ] Suspected data breach
  - [ ] DDoS attack
  - [ ] Credential compromise
  - [ ] Unauthorized access
  - [ ] Ransomware/malware

### Breach Notification

- [ ] Legal requirements identified (GDPR 72-hour notification)
- [ ] Notification templates prepared
- [ ] Stakeholder contact list
- [ ] PR/communications plan

### Forensics

- [ ] Log preservation procedure
- [ ] Evidence collection process
- [ ] Third-party forensics vendor identified
- [ ] Chain of custody documentation

---

## ✅ Security Checklist Sign-Off

**Completed Items:** 0 / 100+

### Critical (Must Complete Before Launch)

- [ ] All secrets migrated to Key Vault
- [ ] NetworkPolicies enforced
- [ ] Pod Security Standards (Restricted) applied
- [ ] Database SSL/TLS enforced
- [ ] Multi-tenant isolation tested
- [ ] Audit logging enabled
- [ ] Penetration testing completed
- [ ] Incident response plan documented

### High Priority

- [ ] JWT token rotation strategy
- [ ] Image vulnerability scanning
- [ ] RBAC configured with MFA
- [ ] Security alerts configured
- [ ] Log retention configured

### Medium Priority

- [ ] Security training completed
- [ ] Quarterly security review scheduled
- [ ] Bug bounty program researched

---

## 📎 Attachments

- [ ] Penetration test report
- [ ] Vulnerability scan results
- [ ] Compliance assessment (PCI DSS, GDPR)
- [ ] Network topology diagram
- [ ] Threat model document

---

**Approvals:**

- [ ] Security Lead: _________________ Date: _______
- [ ] DevOps Lead: _________________ Date: _______
- [ ] Compliance Officer: _________________ Date: _______
- [ ] CTO: _________________ Date: _______
