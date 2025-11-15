# GDPR Implementation Guide

## Overview
Comprehensive GDPR (General Data Protection Regulation) compliance implementation for NexusGames platform, covering all data subject rights and regulatory requirements.

## GDPR Principles Implemented

### 1. **Lawfulness, Fairness, and Transparency**
- ✅ Clear privacy policy and consent forms
- ✅ Transparent data processing activities
- ✅ User-friendly privacy dashboard

### 2. **Purpose Limitation**
- ✅ Data collected only for specified purposes
- ✅ Granular consent management per purpose
- ✅ Consent required before processing

### 3. **Data Minimization**
- ✅ Collect only necessary data
- ✅ Pseudonymization where possible
- ✅ No excessive data retention

### 4. **Accuracy**
- ✅ Users can update their data
- ✅ Data rectification requests supported
- ✅ Audit trail for all changes

### 5. **Storage Limitation**
- ✅ Automated data retention policies
- ✅ Configurable retention periods
- ✅ Automatic deletion after expiry

### 6. **Integrity and Confidentiality**
- ✅ Encryption at rest (Vault Transit)
- ✅ Encryption in transit (TLS)
- ✅ Access controls and audit logging

### 7. **Accountability**
- ✅ Record of processing activities
- ✅ Data breach notification system
- ✅ Privacy audit logs

## Data Subject Rights Implementation

### Right to Access (Article 15)

**API Endpoint:** `POST /api/v1/gdpr/access`

```bash
curl -X POST https://api.nexusgames.io/api/v1/gdpr/access \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "user_id": "uuid"
  }'
```

**Response:**
```json
{
  "request_id": "123e4567-e89b-12d3-a456-426614174000",
  "status": "pending",
  "estimated_completion": "2025-11-16T10:00:00Z",
  "message": "Your data access request has been received. You will receive an email when your data is ready."
}
```

**Processing:**
1. User submits request
2. Verification email sent
3. User clicks verification link
4. System compiles all user data
5. Data exported to secure S3 bucket
6. Download link sent via email (expires in 72 hours)

### Right to Rectification (Article 16)

**API Endpoint:** `PATCH /api/v1/user/profile`

Users can update their data directly through the application:
```bash
curl -X PATCH https://api.nexusgames.io/api/v1/user/profile \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "newemail@example.com",
    "first_name": "John",
    "last_name": "Doe"
  }'
```

All updates are logged in `privacy_audit_log` with old and new values.

### Right to Erasure / Right to be Forgotten (Article 17)

**API Endpoint:** `POST /api/v1/gdpr/delete`

```bash
curl -X POST https://api.nexusgames.io/api/v1/gdpr/delete \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "user_id": "uuid",
    "reason": "No longer wish to use the service"
  }'
```

**Response:**
```json
{
  "request_id": "123e4567-e89b-12d3-a456-426614174000",
  "status": "pending",
  "grace_period_days": 30,
  "deletion_date": "2025-12-15T00:00:00Z",
  "message": "Your account will be deleted on 2025-12-15. You can cancel this request within 30 days."
}
```

**Processing:**
1. 30-day grace period (user can cancel)
2. After grace period, anonymization begins
3. Personal data pseudonymized
4. Non-essential data deleted
5. Financial records retained for 7 years (legal requirement)
6. User receives confirmation email

**What Gets Deleted:**
- ✅ Personal information (name, email, phone, address)
- ✅ Session logs
- ✅ Analytics data
- ✅ Marketing preferences
- ✅ Device fingerprints
- ❌ Transaction history (retained 7 years - legal obligation)
- ❌ Game history with financial implications (retained 7 years)

### Right to Data Portability (Article 20)

**API Endpoint:** `POST /api/v1/gdpr/export`

```bash
curl -X POST https://api.nexusgames.io/api/v1/gdpr/export \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "format": "json",
    "include_metadata": true
  }'
```

**Supported Formats:**
- `json` - Structured JSON format
- `csv` - CSV files (multiple files for different data types)
- `xml` - XML format

**Exported Data:**
- User profile
- Game history
- Transaction history
- Consent preferences
- Session history
- Support tickets
- All metadata

**Export Structure (JSON):**
```json
{
  "export_date": "2025-11-15T10:00:00Z",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "created_at": "2023-01-15T00:00:00Z"
  },
  "profile": { ... },
  "game_history": [ ... ],
  "transactions": [ ... ],
  "consents": [ ... ],
  "metadata": {
    "total_records": 12345,
    "data_types": ["profile", "games", "transactions"]
  }
}
```

### Right to Object (Article 21)

**API Endpoint:** `POST /api/v1/gdpr/object`

Users can object to specific processing activities:
```bash
curl -X POST https://api.nexusgames.io/api/v1/gdpr/object \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "processing_type": "marketing",
    "reason": "Do not wish to receive marketing communications"
  }'
```

This automatically withdraws relevant consents and stops processing.

### Right to Restrict Processing (Article 18)

Users can request temporary restriction of processing while disputes are resolved.

## Consent Management

### Consent Types

1. **Essential** (Cannot be withdrawn)
   - Account creation and authentication
   - Service delivery
   - Legal compliance

2. **Analytics** (Optional)
   - Usage analytics
   - Performance monitoring
   - Feature usage tracking

3. **Marketing** (Optional)
   - Email campaigns
   - Promotional offers
   - Newsletter

4. **Third-Party** (Optional)
   - Game provider integrations
   - Payment gateways
   - Social media sharing

5. **Profiling** (Optional)
   - Personalized recommendations
   - Automated decision-making
   - Behavioral targeting

### Consent API

**Get Consent Status:**
```bash
curl -X GET https://api.nexusgames.io/api/v1/user/consents \
  -H "Authorization: Bearer ${USER_TOKEN}"
```

**Response:**
```json
{
  "consents": [
    {
      "purpose": "essential",
      "granted": true,
      "granted_at": "2023-01-15T00:00:00Z",
      "version": "1.0",
      "can_withdraw": false
    },
    {
      "purpose": "analytics",
      "granted": true,
      "granted_at": "2023-01-15T00:00:00Z",
      "version": "1.0",
      "can_withdraw": true
    },
    {
      "purpose": "marketing",
      "granted": false,
      "withdrawn_at": "2024-06-01T00:00:00Z",
      "version": "1.0",
      "can_withdraw": true
    }
  ]
}
```

**Update Consent:**
```bash
curl -X PUT https://api.nexusgames.io/api/v1/user/consents/marketing \
  -H "Authorization: Bearer ${USER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "granted": false
  }'
```

All consent changes are logged with IP address, user agent, and timestamp.

## Data Retention Policies

| Data Type | Retention Period | Legal Basis | Auto-Delete |
|-----------|-----------------|-------------|-------------|
| User Profile | 7 years | Regulatory compliance | ❌ |
| Session Logs | 90 days | Legitimate interest | ✅ |
| Game History | 7 years | Dispute resolution | ❌ |
| Transactions | 7 years | Tax law | ❌ |
| Analytics | 2 years | Legitimate interest | ✅ |
| Marketing | 2 years | Consent | ✅ |
| Audit Logs | 7 years | Legal obligation | ❌ |
| Support Tickets | 3 years | Legitimate interest | ✅ |
| IP Logs | 90 days | Legitimate interest | ✅ |

**Automated Cleanup:**
- Daily CronJob runs at 2 AM
- Identifies expired data based on retention policies
- Soft-deletes data (marked as deleted, actual deletion after 30 days)
- Logs all deletions in audit trail

## Data Breach Management

### Detection and Response

**When a breach is detected:**

1. **Immediate Actions** (within 1 hour)
   ```bash
   # Record the breach
   kubectl exec -it gdpr-service-0 -n nexusgames-prod -- /app/breach-record \
     --type="unauthorized_access" \
     --severity="high" \
     --description="Unauthorized access to user database"
   ```

2. **Containment** (within 24 hours)
   - Identify affected systems
   - Implement containment measures
   - Preserve evidence

3. **Assessment** (within 48 hours)
   - Number of affected users
   - Types of data compromised
   - Risk to individuals

4. **Notification** (within 72 hours)
   - Notify supervisory authority if required
   - Notify affected users if high risk
   - Document all actions

**Breach Notification API:**
```bash
curl -X POST https://api.nexusgames.io/api/v1/internal/breach \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "breach_date": "2025-11-15T10:00:00Z",
    "discovered_date": "2025-11-15T12:00:00Z",
    "breach_type": "unauthorized_access",
    "severity": "high",
    "affected_users": 1000,
    "data_types_affected": ["email", "hashed_password"],
    "containment_measures": "Revoked all access tokens, forced password reset",
    "risk_to_individuals": "high"
  }'
```

This automatically:
- Records breach in database
- Notifies DPO (Data Protection Officer)
- Triggers notification workflows
- Creates incident report

## Privacy by Design

### Data Encryption

**At Rest:**
```yaml
# Vault Transit encryption for sensitive fields
vault write transit/encrypt/user-data \
  plaintext=$(base64 <<< "user@example.com")

# Returns encrypted ciphertext
# vault:v1:abc123...
```

**In Transit:**
- TLS 1.3 for all API communications
- mTLS in service mesh (Istio)
- Encrypted database connections

### Pseudonymization

For analytics and reporting, user IDs are pseudonymized:
```sql
-- Instead of storing actual user_id
SELECT
  encode(digest(user_id::text, 'sha256'), 'hex') AS pseudonym_id,
  game_type,
  bet_amount
FROM game_sessions;
```

### Access Controls

**Role-Based Access:**
- `user` - Can access own data only
- `support` - Can view user data with audit log
- `compliance` - Can access all GDPR-related data
- `dpo` - Full access to privacy systems

## Monitoring and Alerts

### Prometheus Metrics

```yaml
# GDPR request metrics
gdpr_requests_total{type="data_export",status="completed"} 142
gdpr_requests_total{type="data_deletion",status="pending"} 5
gdpr_requests_processing_duration_seconds{type="data_export"} 3.2

# Consent metrics
user_consents_total{purpose="marketing",granted="true"} 45234
user_consents_total{purpose="marketing",granted="false"} 12456

# Data retention metrics
data_retention_expired_records{data_type="session_logs"} 1523
data_retention_cleanup_duration_seconds 45.2

# Audit log metrics
privacy_audit_events_total{event_type="data_access"} 523
privacy_audit_events_total{event_type="consent_updated"} 156
```

### Alerts

```yaml
# Alert: High volume of deletion requests (potential data breach indicator)
- alert: HighDeletionRequestRate
  expr: rate(gdpr_requests_total{type="data_deletion"}[1h]) > 10
  for: 5m
  labels:
    severity: warning
  annotations:
    summary: "Unusual spike in data deletion requests"

# Alert: GDPR request processing SLA breach
- alert: GDPRRequestSLABreach
  expr: gdpr_requests_processing_duration_seconds > 2592000  # 30 days
  for: 1h
  labels:
    severity: critical
  annotations:
    summary: "GDPR request exceeding 30-day SLA"

# Alert: Failed consent updates
- alert: ConsentUpdateFailures
  expr: rate(consent_update_errors_total[5m]) > 0.01
  for: 5m
  labels:
    severity: warning
  annotations:
    summary: "Consent updates failing"
```

## Compliance Reporting

### Monthly Report

Automated monthly compliance report includes:
- Total GDPR requests (by type)
- Average processing time
- Consent opt-in rates
- Data retention compliance
- Audit log summary
- Any data breaches

**Generate Report:**
```bash
kubectl create job --from=cronjob/gdpr-compliance-report \
  manual-report-$(date +%Y%m%d) \
  -n nexusgames-prod
```

Report is generated as PDF and emailed to compliance@nexusgames.io

### Audit Trail

All privacy-related operations are logged:
```sql
SELECT
  event_type,
  user_id,
  operation,
  resource_type,
  created_at
FROM privacy_audit_log
WHERE user_id = 'uuid'
ORDER BY created_at DESC
LIMIT 100;
```

Logs are immutable and retained for 7 years.

## Deployment

### 1. Deploy Database Schema

```bash
# Apply GDPR schema
kubectl exec -it postgres-primary-0 -n data -- \
  psql -U postgres -d nexusgames -f /scripts/gdpr-database-schema.sql

# Verify tables
kubectl exec -it postgres-primary-0 -n data -- \
  psql -U postgres -d nexusgames -c "\dt gdpr_*"
```

### 2. Deploy GDPR Service

```bash
# Deploy service
kubectl apply -f infrastructure/compliance/gdpr/gdpr-service.yaml

# Verify deployment
kubectl get pods -n nexusgames-prod -l app=gdpr-service
kubectl logs -f deployment/gdpr-service -n nexusgames-prod
```

### 3. Configure Kafka Topics

```bash
# Create GDPR-specific topics
kubectl exec -it kafka-0 -n messaging -- kafka-topics --create \
  --bootstrap-server kafka:9092 \
  --topic compliance.gdpr-requests \
  --partitions 6 \
  --replication-factor 3

kubectl exec -it kafka-0 -n messaging -- kafka-topics --create \
  --bootstrap-server kafka:9092 \
  --topic compliance.consent-changes \
  --partitions 6 \
  --replication-factor 3
```

### 4. Test GDPR Endpoints

```bash
# Health check
curl https://api.nexusgames.io/api/v1/gdpr/health

# Test data export request
curl -X POST https://api.nexusgames.io/api/v1/gdpr/export \
  -H "Authorization: Bearer ${TEST_TOKEN}" \
  -d '{"email": "test@example.com", "format": "json"}'
```

## Legal Requirements Checklist

- ✅ **Article 13/14** - Privacy notice provided to users
- ✅ **Article 15** - Right to access implemented
- ✅ **Article 16** - Right to rectification implemented
- ✅ **Article 17** - Right to erasure implemented
- ✅ **Article 18** - Right to restriction implemented
- ✅ **Article 20** - Right to data portability implemented
- ✅ **Article 21** - Right to object implemented
- ✅ **Article 25** - Privacy by design (encryption, pseudonymization)
- ✅ **Article 30** - Record of processing activities
- ✅ **Article 32** - Security measures (encryption, access controls)
- ✅ **Article 33/34** - Data breach notification procedures
- ⬜ **Article 37** - DPO appointment (required if needed)
- ✅ **Article 44-50** - International transfers safeguards (if applicable)

## Best Practices

1. **Respond Quickly:** GDPR requests must be fulfilled within 30 days
2. **Verify Identity:** Always verify user identity before processing requests
3. **Document Everything:** Maintain audit trail of all privacy operations
4. **Encrypt Exports:** All data exports should be encrypted
5. **Secure Deletion:** Use cryptographic erasure where possible
6. **Regular Audits:** Monthly compliance audits recommended
7. **Staff Training:** Ensure all staff understand GDPR requirements
8. **Privacy Impact Assessments:** Conduct for new features
9. **Vendor Management:** Ensure third-party processors are GDPR compliant
10. **Incident Response:** Have breach response plan ready

## Support

For GDPR-related questions:
- **Email:** privacy@nexusgames.io
- **DPO:** dpo@nexusgames.io
- **Documentation:** https://docs.nexusgames.io/privacy

---

**Last Updated:** 2025-11-15
**Version:** 1.0.0
**Status:** Production Ready
