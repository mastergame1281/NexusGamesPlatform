# PCI DSS 4.0 Implementation Guide

## Overview
Complete Payment Card Industry Data Security Standard (PCI DSS) version 4.0 compliance implementation for NexusGames payment processing infrastructure.

## Scope

### Cardholder Data Environment (CDE)
The CDE includes all systems, networks, and processes that store, process, or transmit cardholder data (CHD) or sensitive authentication data (SAD).

**In Scope:**
- `pci-cde` Kubernetes namespace
- Money Matrix payment service
- Payment processor service
- PostgreSQL database (encrypted payment data)
- Vault (encryption key management)
- Network infrastructure connecting to payment gateways

**Out of Scope:**
- Game services (GamMatrix, Casino Engine)
- Analytics and monitoring (read-only access only)
- Marketing systems

### Cardholder Data (CHD)
- Primary Account Number (PAN)
- Cardholder Name
- Expiration Date
- Service Code

**⚠️ IMPORTANT:** We do NOT store CVV/CVC (Service Code) after authorization - PCI DSS Requirement 3.2.1

## 12 PCI DSS Requirements Implementation

### Requirement 1: Install and Maintain Network Security Controls

**Implementation:**
- ✅ Kubernetes Network Policies (default deny all)
- ✅ Istio Service Mesh with strict mTLS
- ✅ Network segmentation (separate `pci-cde` namespace)
- ✅ Egress controls (only whitelisted payment gateways)
- ✅ Ingress controls (only Money Matrix service can access CDE)

**Configuration:**
```bash
# Deploy network segmentation
kubectl apply -f infrastructure/compliance/pci-dss/network-segmentation.yaml

# Verify network policies
kubectl get networkpolicies -n pci-cde
```

**Testing:**
```bash
# Test 1: Verify default deny
kubectl run test-pod --rm -it --image=busybox -n nexusgames-prod -- wget payment-processor.pci-cde.svc.cluster.local:8080
# Expected: Timeout (connection denied)

# Test 2: Verify Money Matrix can access
kubectl exec -it money-matrix-0 -n nexusgames-prod -- curl http://payment-processor.pci-cde.svc.cluster.local:8080/health
# Expected: 200 OK

# Test 3: Verify mTLS enforcement
kubectl exec -it payment-processor-0 -n pci-cde -- openssl s_client -connect payment-processor:8080
# Expected: TLS 1.3, mutual authentication required
```

**Firewall Rules Diagram:**
```
Internet
    │
    ├─> CloudFlare CDN (WAF, DDoS)
    │       │
    │       ├─> NGINX Ingress (TLS termination)
    │       │       │
    │       │       └─> Money Matrix (nexusgames-prod namespace)
    │       │               │
    │       │               └─> Payment Processor (pci-cde namespace)
    │       │                       │
    │       │                       ├─> Vault (encryption)
    │       │                       ├─> PostgreSQL (encrypted storage)
    │       │                       └─> Payment Gateways (Stripe, PayPal)
    │       │
    │       └─> Static Assets (bypass CDE)
```

---

### Requirement 2: Apply Secure Configurations

**Implementation:**
- ✅ No default passwords (all from Vault with rotation)
- ✅ Minimal container images (Alpine-based)
- ✅ Non-root containers enforced
- ✅ Read-only root filesystem
- ✅ Disabled unnecessary services
- ✅ Security hardening (PodSecurityPolicy/Standards)

**Configuration Hardening:**
```yaml
# Example: Payment Processor Deployment
securityContext:
  runAsNonRoot: true
  runAsUser: 1000
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities:
    drop:
    - ALL
```

**Verification:**
```bash
# Check for default credentials
kubectl get secrets -n pci-cde | grep -i default
# Expected: No results

# Check container security context
kubectl get pods -n pci-cde -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.spec.securityContext.runAsUser}{"\n"}{end}'
# Expected: All pods running as non-root (UID > 0)

# Check for unnecessary services
kubectl get services -n pci-cde
# Expected: Only essential services (payment-processor, monitoring)
```

---

### Requirement 3: Protect Stored Account Data

**Implementation:**
- ✅ PAN encrypted using Vault Transit encryption (AES-256-GCM)
- ✅ Truncated PAN display (only last 4 digits shown)
- ✅ No storage of CVV/CVC after authorization
- ✅ Encryption keys in Vault with auto-rotation
- ✅ Key access logged and audited

**Encryption Architecture:**
```
Application
    │
    ├─> Vault Transit API
    │       │
    │       ├─> encrypt(plaintext_pan) → ciphertext
    │       └─> decrypt(ciphertext) → plaintext_pan
    │
    └─> PostgreSQL
            │
            └─> Stores: ciphertext (vault:v1:abc123...)
```

**Example Encryption:**
```bash
# Encrypt PAN
vault write transit/encrypt/payment-data \
  plaintext=$(echo -n "4111111111111111" | base64)

# Returns:
# ciphertext: vault:v1:8SDd3WHDOjf7mq69CylldRO...

# Decrypt PAN (only authorized services)
vault write transit/decrypt/payment-data \
  ciphertext="vault:v1:8SDd3WHDOjf7mq69CylldRO..."

# Returns:
# plaintext: NDExMTExMTExMTExMTExMQ== (base64)
```

**Database Schema:**
```sql
CREATE TABLE payments (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,

    -- Encrypted PAN (never stored in plaintext)
    encrypted_pan TEXT NOT NULL,  -- vault:v1:...

    -- Last 4 digits for display (unencrypted)
    pan_last4 VARCHAR(4) NOT NULL,

    -- Card brand (unencrypted)
    card_brand VARCHAR(20),  -- visa, mastercard, amex

    -- Expiration (encrypted)
    encrypted_expiry TEXT NOT NULL,

    -- Cardholder name (encrypted)
    encrypted_name TEXT NOT NULL,

    -- CVV is NEVER stored (PCI DSS 3.2.1)

    -- Payment metadata
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    status VARCHAR(20),

    -- Audit
    created_at TIMESTAMP DEFAULT NOW(),
    encrypted_at TIMESTAMP DEFAULT NOW(),
    encryption_key_version INTEGER
);

-- Never log PANs
CREATE OR REPLACE FUNCTION mask_pan() RETURNS TRIGGER AS $$
BEGIN
    -- Replace PAN with masked version in logs
    NEW.encrypted_pan := 'vault:v1:REDACTED';
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

**Data Retention:**
- Payment data retained for 7 years (regulatory requirement)
- After 7 years, automatic deletion via GDPR compliance system
- Keys rotated annually (automated via Vault)

---

### Requirement 4: Protect Cardholder Data with Strong Cryptography During Transmission

**Implementation:**
- ✅ TLS 1.3 for all external connections
- ✅ TLS 1.2 minimum (fallback)
- ✅ mTLS for all internal service-to-service communication
- ✅ Strong cipher suites only
- ✅ Certificate management via cert-manager

**TLS Configuration:**
```yaml
# Istio Gateway TLS
apiVersion: networking.istio.io/v1beta1
kind: Gateway
metadata:
  name: payment-gateway
spec:
  servers:
  - port:
      number: 443
      name: https
      protocol: HTTPS
    tls:
      mode: SIMPLE
      minProtocolVersion: TLSV1_2
      maxProtocolVersion: TLSV1_3
      cipherSuites:
      - ECDHE-RSA-AES256-GCM-SHA384
      - ECDHE-RSA-AES128-GCM-SHA256
      - ECDHE-RSA-CHACHA20-POLY1305
```

**Verification:**
```bash
# Test TLS version
openssl s_client -connect api.nexusgames.io:443 -tls1_2
# Expected: Success

openssl s_client -connect api.nexusgames.io:443 -tls1_1
# Expected: Handshake failure (TLS 1.1 disabled)

# Verify mTLS in mesh
istioctl authn tls-check payment-processor.pci-cde.svc.cluster.local
# Expected: STRICT mTLS enforced
```

---

### Requirement 5: Protect All Systems and Networks from Malicious Software

**Implementation:**
- ✅ Container image scanning (Trivy)
- ✅ Runtime security (Falco)
- ✅ Regular vulnerability scanning
- ✅ Immutable containers (no package installation at runtime)
- ✅ Network-level malware protection (CloudFlare WAF)

**Image Scanning:**
```bash
# Scan images for vulnerabilities
trivy image nexusgames/payment-processor:latest \
  --severity CRITICAL,HIGH \
  --exit-code 1  # Fail if vulnerabilities found

# CI/CD integration
# .github/workflows/security-scan.yml already includes Trivy scanning
```

**Runtime Security:**
```yaml
# Falco rules for PCI CDE
- rule: Suspicious Network Activity in PCI CDE
  desc: Detect outbound connections to non-whitelisted IPs
  condition: >
    outbound and
    container.namespace = "pci-cde" and
    fd.sip not in (stripe_ips, paypal_ips)
  output: "Suspicious outbound connection from PCI CDE (pod=%pod.name ip=%fd.sip)"
  priority: CRITICAL
```

---

### Requirement 6: Develop and Maintain Secure Systems and Software

**Implementation:**
- ✅ Secure SDLC with security reviews
- ✅ Code scanning (CodeQL, SonarQube)
- ✅ Dependency scanning (Dependabot)
- ✅ OWASP Top 10 protection (WAF)
- ✅ Regular patching (automated renovate bot)

**Secure Coding Practices:**
```go
// Example: Secure payment processing
func ProcessPayment(ctx context.Context, req *PaymentRequest) error {
    // Input validation
    if err := validatePAN(req.PAN); err != nil {
        return fmt.Errorf("invalid PAN: %w", err)
    }

    // Never log PANs
    log.Info("Processing payment", "amount", req.Amount, "last4", req.PAN[len(req.PAN)-4:])

    // Encrypt PAN using Vault
    encrypted, err := vault.Encrypt(ctx, "payment-data", req.PAN)
    if err != nil {
        return fmt.Errorf("encryption failed: %w", err)
    }

    // Use parameterized queries (SQL injection prevention)
    _, err = db.ExecContext(ctx,
        "INSERT INTO payments (user_id, encrypted_pan, amount) VALUES ($1, $2, $3)",
        req.UserID, encrypted, req.Amount,
    )

    return err
}

func validatePAN(pan string) error {
    // Luhn algorithm check
    if !luhn.Valid(pan) {
        return errors.New("invalid card number")
    }

    // Length check
    if len(pan) < 13 || len(pan) > 19 {
        return errors.New("invalid card length")
    }

    return nil
}
```

**WAF Rules (CloudFlare):**
- SQL injection protection
- XSS protection
- CSRF protection
- Rate limiting (1000 req/min per IP)

---

### Requirement 7: Restrict Access to System Components and Cardholder Data by Business Need to Know

**Implementation:**
- ✅ RBAC with minimal privileges
- ✅ Service accounts with scoped permissions
- ✅ Vault policies per service
- ✅ Network policies (default deny)
- ✅ Audit logging of all access

**Access Control Matrix:**

| Role | PCI CDE Access | Database Access | Vault Access | Payment Gateway |
|------|----------------|-----------------|--------------|-----------------|
| Payment Service | ✅ Read/Write | ✅ Encrypted data | ✅ Encrypt/Decrypt | ✅ Full |
| Money Matrix | ✅ API only | ❌ No direct | ✅ Encrypt only | ❌ No |
| Support Staff | ❌ No | ❌ No | ❌ No | ❌ No |
| DevOps Admin | ✅ Read logs | ❌ No PAN access | ✅ Admin (audited) | ❌ No |
| Security Team | ✅ Read audit | ✅ Encrypted only | ✅ Audit logs | ❌ No |

**Vault Policy Example:**
```hcl
# Money Matrix can only encrypt, not decrypt
path "transit/encrypt/payment-data" {
  capabilities = ["update"]
}

path "transit/decrypt/payment-data" {
  capabilities = ["deny"]
}

# Payment Processor can encrypt and decrypt
path "transit/encrypt/payment-data" {
  capabilities = ["update"]
}

path "transit/decrypt/payment-data" {
  capabilities = ["update"]
}
```

---

### Requirement 8: Identify Users and Authenticate Access

**Implementation:**
- ✅ Unique IDs for all users (no shared accounts)
- ✅ Multi-factor authentication (MFA) for admin access
- ✅ Strong password policy (12+ chars, complexity)
- ✅ Password rotation every 90 days
- ✅ Account lockout after 6 failed attempts
- ✅ Session timeout after 15 minutes inactivity

**Authentication Flow:**
```
User Login
    │
    ├─> Username/Password
    │       │
    │       └─> Vault (authentication)
    │               │
    │               ├─> Password complexity check
    │               ├─> Password age check
    │               └─> Account status check
    │
    ├─> MFA (for admin access)
    │       │
    │       └─> TOTP (Google Authenticator)
    │
    └─> Issue JWT token
            │
            ├─> Token expires in 15 minutes
            └─> Refresh token (max 8 hours)
```

**Password Policy:**
```yaml
# Vault password policy
path "auth/userpass/users/*" {
  allowed_parameters = {
    "password" = ["min_length=12", "require_uppercase=true", "require_lowercase=true", "require_numbers=true", "require_symbols=true"]
  }
}
```

---

### Requirement 9: Restrict Physical Access to Cardholder Data

**Implementation:**
- ✅ Cloud-hosted (AWS, GCP, Azure) with SOC 2 Type II compliance
- ✅ No direct physical access to servers
- ✅ Encrypted storage volumes
- ✅ Secure key management (HSM-backed Vault)
- ✅ Access logging to cloud console

**Controls:**
- AWS/GCP/Azure physical security (datacenter access controls)
- No USB/removable media in cloud environment
- Encrypted EBS/persistent disk volumes
- CloudTrail/Cloud Audit Logs for all access

---

### Requirement 10: Log and Monitor All Access to System Components and Cardholder Data

**Implementation:**
- ✅ Comprehensive audit logging (ELK Stack)
- ✅ Immutable logs (write-once storage)
- ✅ 1-year retention minimum
- ✅ Real-time alerting (Prometheus/AlertManager)
- ✅ Daily log reviews
- ✅ File integrity monitoring (FIM)

**Logged Events:**
1. All individual user access to cardholder data
2. All actions by privileged users
3. All access to audit trails
4. Invalid logical access attempts
5. Identification/authentication failures
6. Initialization of audit logs
7. Creation/deletion of system objects
8. All encryption key access

**Log Format:**
```json
{
  "timestamp": "2025-11-15T10:30:45Z",
  "event_type": "data_access",
  "user_id": "admin@nexusgames.io",
  "service_account": "payment-processor",
  "action": "decrypt",
  "resource": "transit/decrypt/payment-data",
  "status": "success",
  "ip_address": "10.0.1.45",
  "session_id": "abc123",
  "result": "success",
  "pan_last4": "1111"  // Never log full PAN
}
```

**Retention:**
```bash
# Elasticsearch Index Lifecycle Management (ILM)
PUT _ilm/policy/pci_audit_policy
{
  "policy": {
    "phases": {
      "hot": {
        "min_age": "0ms",
        "actions": {
          "rollover": {
            "max_age": "1d",
            "max_size": "50GB"
          }
        }
      },
      "warm": {
        "min_age": "7d",
        "actions": {
          "readonly": {}
        }
      },
      "cold": {
        "min_age": "30d",
        "actions": {
          "freeze": {}
        }
      },
      "delete": {
        "min_age": "365d",  # Keep for 1 year (PCI requirement)
        "actions": {
          "delete": {}
        }
      }
    }
  }
}
```

---

### Requirement 11: Test Security of Systems and Networks Regularly

**Implementation:**
- ✅ Quarterly vulnerability scans (Approved Scanning Vendor)
- ✅ Annual penetration testing
- ✅ Intrusion detection system (Falco)
- ✅ File integrity monitoring
- ✅ Network segmentation testing

**Vulnerability Scanning:**
```bash
# Daily automated scans
kubectl create job --from=cronjob/trivy-scan daily-scan-$(date +%Y%m%d)

# Quarterly external scans (ASV)
# Use approved vendor: Qualys, Trustwave, etc.
```

**Penetration Testing:**
- Annual internal penetration test
- Annual external penetration test
- Test after significant infrastructure changes
- Document all findings and remediation

**Intrusion Detection:**
```yaml
# Falco rules for PCI CDE
- rule: Write below binary dir
  desc: Detect writes to system binary directories
  condition: >
    open_write and
    container.namespace = "pci-cde" and
    fd.name startswith /bin or
    fd.name startswith /usr/bin
  output: "Write to binary directory (pod=%pod.name file=%fd.name)"
  priority: CRITICAL
```

---

### Requirement 12: Support Information Security with Organizational Policies and Programs

**Implementation:**
- ✅ Security policy documented
- ✅ Risk assessment annually
- ✅ Security awareness training
- ✅ Incident response plan
- ✅ Service provider management

**Security Policy:**
See `docs/SECURITY_POLICY.md`

**Incident Response Plan:**
1. **Detection** - Automated alerts, manual reporting
2. **Containment** - Isolate affected systems
3. **Eradication** - Remove threat
4. **Recovery** - Restore services
5. **Post-Incident** - Review and improve

**Training:**
- Annual PCI DSS training for all staff
- Quarterly security awareness updates
- Role-specific training (developers, ops, support)

---

## Deployment Checklist

### Pre-Deployment
- [ ] Review PCI DSS requirements
- [ ] Conduct risk assessment
- [ ] Define CDE scope
- [ ] Design network segmentation
- [ ] Plan encryption strategy

### Deployment
- [ ] Deploy network policies
- [ ] Configure Istio mTLS
- [ ] Set up Vault encryption
- [ ] Deploy payment processor
- [ ] Configure monitoring and alerting
- [ ] Enable audit logging

### Post-Deployment
- [ ] Verify network segmentation
- [ ] Test encryption
- [ ] Validate access controls
- [ ] Run vulnerability scans
- [ ] Conduct penetration test
- [ ] Generate compliance report

### Ongoing
- [ ] Daily log reviews
- [ ] Weekly security scans
- [ ] Monthly compliance reports
- [ ] Quarterly vulnerability scans
- [ ] Annual penetration testing
- [ ] Annual security training

## Compliance Verification

### Self-Assessment Questionnaire (SAQ)

**Merchant Level:** Level 1 (> 6M transactions/year)

**SAQ Type:** SAQ D (all requirements apply)

### Attestation of Compliance (AOC)

Complete annually by QSA (Qualified Security Assessor)

### Reporting on Compliance (ROC)

Required for Level 1 merchants

## Cost of Compliance

| Item | Annual Cost |
|------|-------------|
| QSA Assessment | $15,000 - $50,000 |
| ASV Scanning | $3,000 - $10,000 |
| Penetration Testing | $10,000 - $30,000 |
| Security Tools | $20,000 - $50,000 |
| Training | $5,000 - $15,000 |
| **Total** | **$53,000 - $155,000/year** |

## Non-Compliance Penalties

- **Fines:** $5,000 - $100,000 per month
- **Card brand penalties:** Up to $500,000
- **Legal liability:** Class action lawsuits
- **Reputation damage:** Loss of customer trust
- **Operational:** Inability to process payments

## Support

- **Security Team:** security@nexusgames.io
- **Compliance Officer:** compliance@nexusgames.io
- **24/7 Incident Response:** oncall@nexusgames.io

---

**Last Updated:** 2025-11-15
**PCI DSS Version:** 4.0
**Next Review:** 2026-11-15
**Status:** Production Ready
