# NexusGames Platform Secret Rotation Procedures

## Table of Contents

1. [Overview](#overview)
2. [Rotation Schedule](#rotation-schedule)
3. [Database Password Rotation](#database-password-rotation)
4. [JWT Secret Rotation](#jwt-secret-rotation)
5. [API Key Rotation](#api-key-rotation)
6. [Certificate Renewal](#certificate-renewal)
7. [Redis Password Rotation](#redis-password-rotation)
8. [Kafka Credentials Rotation](#kafka-credentials-rotation)
9. [Service Account Keys](#service-account-keys)
10. [Emergency Rotation](#emergency-rotation)

---

## Overview

Regular secret rotation is a critical security practice that limits the impact of credential compromise. This document provides step-by-step procedures for rotating all secrets in the NexusGames platform.

### Principles

1. **Defense in Depth**: Assume secrets will eventually be compromised
2. **Minimize Impact**: Regular rotation limits exposure window
3. **Zero Downtime**: All rotation procedures maintain service availability
4. **Audit Trail**: All rotations logged and documented
5. **Test First**: Always test rotation procedures in staging

### Secret Types

| Secret Type | Storage | Rotation Frequency | Complexity |
|-------------|---------|-------------------|------------|
| Database Passwords | Azure Key Vault | 90 days | High |
| JWT Secrets | Azure Key Vault | 90 days | Medium |
| API Keys | Azure Key Vault | 90 days | Medium |
| SSL Certificates | cert-manager | 60 days (auto) | Low |
| Service Principals | Azure AD | 180 days | High |
| Redis Passwords | Azure Key Vault | 90 days | Medium |
| Kafka SASL | Kubernetes Secrets | 90 days | Medium |

---

## Rotation Schedule

### Automated Rotation

| Secret | Automation | Trigger |
|--------|-----------|---------|
| SSL Certificates | cert-manager | 30 days before expiry |
| Service Principal | Azure AD | 160 days after creation |
| ACR Credentials | Azure | On-demand via webhook |

### Manual Rotation

| Secret | Schedule | Owner | Notification |
|--------|----------|-------|--------------|
| Database Passwords | Quarterly (90 days) | Platform Team | 14 days before |
| JWT Secrets | Quarterly (90 days) | Security Team | 14 days before |
| API Keys | Quarterly (90 days) | Platform Team | 14 days before |
| Redis Passwords | Quarterly (90 days) | Platform Team | 14 days before |

### Rotation Calendar

```
Q1 (January-March):
  - Week 1: Database passwords (staging)
  - Week 2: Database passwords (production)
  - Week 3: JWT secrets (staging)
  - Week 4: JWT secrets (production)

Q2 (April-June):
  - Week 1: API keys (staging)
  - Week 2: API keys (production)
  - Week 3: Redis passwords (staging)
  - Week 4: Redis passwords (production)

Q3 (July-September):
  - Repeat Q1 schedule

Q4 (October-December):
  - Repeat Q2 schedule
```

---

## Database Password Rotation

### Overview

PostgreSQL password rotation with zero downtime using a two-phase approach:
1. Add new password alongside old password
2. Update applications to use new password
3. Remove old password

**Duration**: ~30 minutes
**Downtime**: None (zero-downtime rotation)
**Risk**: Low (rollback available)

### Prerequisites

- [ ] Staging rotation tested successfully
- [ ] Maintenance window scheduled (optional but recommended)
- [ ] Database backup verified (last 24 hours)
- [ ] Rollback plan documented
- [ ] Change notification sent to team

### Phase 1: Generate and Store New Password

```bash
# 1. Generate strong password (32 characters)
NEW_PASSWORD=$(openssl rand -base64 32 | tr -d "=+/" | cut -c1-32)

# 2. Store in Key Vault with versioning
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name postgres-admin-password-new \
  --value "$NEW_PASSWORD" \
  --tags rotation-date=$(date +%Y-%m-%d) rotation-phase=pending

# 3. Verify secret stored
az keyvault secret show \
  --vault-name nexusgames-prod-kv \
  --name postgres-admin-password-new \
  --query value -o tsv

# 4. Document old password version (for rollback)
OLD_PASSWORD=$(az keyvault secret show \
  --vault-name nexusgames-prod-kv \
  --name postgres-admin-password \
  --query value -o tsv)

echo "Old password version: $(az keyvault secret show --vault-name nexusgames-prod-kv --name postgres-admin-password --query id)"
```

### Phase 2: Update Database Password

```bash
# 1. Connect to PostgreSQL via Bastion
az network bastion ssh \
  --name nexusgames-prod-bastion \
  --resource-group nexusgames-prod-rg \
  --target-resource-id <bastion-vm-id> \
  --auth-type ssh-key \
  --username azureuser

# 2. From Bastion, connect to PostgreSQL
psql -h nexusgames-prod-psql.postgres.database.azure.com \
     -U psqladmin \
     -d postgres

# 3. Update password
ALTER USER psqladmin WITH PASSWORD '<NEW_PASSWORD>';

# 4. Verify password works
\q
psql -h nexusgames-prod-psql.postgres.database.azure.com \
     -U psqladmin \
     -d postgres

# If successful, you'll see:
# postgres=>

# 5. Exit
\q
```

### Phase 3: Update Application Secrets

```bash
# 1. Update Key Vault secret (atomic swap)
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name postgres-admin-password \
  --value "$NEW_PASSWORD" \
  --tags rotation-date=$(date +%Y-%m-%d) rotation-phase=active

# 2. Delete temporary secret
az keyvault secret delete \
  --vault-name nexusgames-prod-kv \
  --name postgres-admin-password-new

# 3. Verify secret updated
az keyvault secret show \
  --vault-name nexusgames-prod-kv \
  --name postgres-admin-password \
  --query value -o tsv

# 4. Update connection string secret
NEW_CONN_STRING="Host=nexusgames-prod-psql.postgres.database.azure.com;Database=gammatrix;Username=psqladmin;Password=${NEW_PASSWORD};SSL Mode=Require;"

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name postgres-connection-string \
  --value "$NEW_CONN_STRING"
```

### Phase 4: Restart Applications

**Option A: Rolling Restart (Recommended)**

```bash
# Restart deployments one by one to pick up new secrets
for deployment in gammatrix-core bonus-engine casino-engine datahub; do
  echo "Restarting $deployment..."
  kubectl rollout restart deployment/$deployment -n applications

  # Wait for rollout to complete
  kubectl rollout status deployment/$deployment -n applications

  # Verify pods are healthy
  kubectl get pods -n applications -l app=$deployment

  # Check logs for database connection errors
  kubectl logs deployment/$deployment -n applications --tail=50 | grep -i "database\|error"

  # If no errors, proceed to next deployment
  echo "$deployment restarted successfully"
done
```

**Option B: Parallel Restart (Faster but higher risk)**

```bash
# Restart all deployments simultaneously
kubectl rollout restart deployment -n applications --selector tier=backend

# Monitor rollout status
kubectl get pods -n applications -w

# Check for errors
kubectl get events -n applications --sort-by='.lastTimestamp' | tail -20
```

### Phase 5: Verification

```bash
# 1. Verify all pods are running
kubectl get pods -n applications -l tier=backend

# 2. Test database connectivity
kubectl run test-db --rm -it --restart=Never \
  --image=postgres:15 \
  --env="PGPASSWORD=$NEW_PASSWORD" -- \
  psql -h nexusgames-prod-psql.postgres.database.azure.com \
       -U psqladmin \
       -d gammatrix \
       -c "SELECT 1;"

# Expected output: " ?column? \n----------\n        1"

# 3. Run health checks
for service in gammatrix-core bonus-engine casino-engine; do
  echo "Testing $service..."
  kubectl port-forward svc/$service 8001:8001 -n applications &
  sleep 2
  curl http://localhost:8001/api/v1/health
  kill %1
done

# 4. Monitor error logs for 15 minutes
kubectl logs -f deployment/gammatrix-core -n applications | grep -i "database\|error"

# 5. Check connection count
psql -h nexusgames-prod-psql.postgres.database.azure.com \
     -U psqladmin \
     -d gammatrix \
     -c "SELECT count(*) FROM pg_stat_activity WHERE usename = 'psqladmin';"
```

### Rollback Procedure

```bash
# If issues arise, rollback to old password

# 1. Restore old password in database
psql -h nexusgames-prod-psql.postgres.database.azure.com \
     -U psqladmin \
     -d postgres \
     -c "ALTER USER psqladmin WITH PASSWORD '<OLD_PASSWORD>';"

# 2. Restore old secret in Key Vault
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name postgres-admin-password \
  --value "$OLD_PASSWORD"

# 3. Restart applications
kubectl rollout restart deployment -n applications --selector tier=backend

# 4. Verify rollback successful
kubectl get pods -n applications
```

### Post-Rotation

```bash
# 1. Update documentation
echo "Database password rotated on $(date)" >> rotation-log.txt

# 2. Notify team
# Post in #ops-updates:
# ✅ PostgreSQL password rotation completed successfully
# Environment: Production
# Timestamp: $(date)
# Duration: X minutes
# Issues: None

# 3. Schedule next rotation (90 days)
# Add to calendar: $(date -d "+90 days")

# 4. Purge old Key Vault secrets (optional, after 30 days)
az keyvault secret list-deleted --vault-name nexusgames-prod-kv
az keyvault secret purge --name postgres-admin-password-old --vault-name nexusgames-prod-kv
```

---

## JWT Secret Rotation

### Overview

JWT secret rotation requires a transition period where both old and new secrets are valid to prevent user logouts.

**Duration**: ~1 hour
**Downtime**: None
**Risk**: Medium (user sessions affected if not done correctly)

### Two-Key Rotation Strategy

JWT tokens can be verified with multiple keys, allowing smooth transitions:
1. Add new key alongside old key
2. Start signing with new key
3. Continue verifying with both keys (7-day grace period)
4. Remove old key after grace period

### Phase 1: Generate New JWT Secret

```bash
# 1. Generate new secret (64 bytes)
NEW_JWT_SECRET=$(openssl rand -base64 64 | tr -d "\n")

# 2. Store in Key Vault
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name jwt-secret-new \
  --value "$NEW_JWT_SECRET" \
  --tags rotation-date=$(date +%Y-%m-%d) rotation-phase=transition

# 3. Generate new refresh token secret
NEW_JWT_REFRESH_SECRET=$(openssl rand -base64 64 | tr -d "\n")

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name jwt-refresh-secret-new \
  --value "$NEW_JWT_REFRESH_SECRET" \
  --tags rotation-date=$(date +%Y-%m-%d) rotation-phase=transition
```

### Phase 2: Update Application Configuration

**Update SecretProviderClass** to mount both secrets:

```yaml
# Edit SecretProviderClass
kubectl edit secretproviderclass gammatrix-secrets -n applications

# Add new secrets
spec:
  parameters:
    objects: |
      array:
        - objectName: jwt-secret
          objectType: secret
          objectAlias: JWT_SECRET_OLD
        - objectName: jwt-secret-new
          objectType: secret
          objectAlias: JWT_SECRET_NEW
        - objectName: jwt-refresh-secret
          objectType: secret
          objectAlias: JWT_REFRESH_SECRET_OLD
        - objectName: jwt-refresh-secret-new
          objectType: secret
          objectAlias: JWT_REFRESH_SECRET_NEW
```

**Update Deployment** to use both secrets:

```yaml
# Edit deployment
kubectl edit deployment gammatrix-core -n applications

# Update environment variables
env:
- name: JWT_SECRET
  value: "<will use new secret>"
- name: JWT_SECRET_OLD
  value: "<will verify with old secret>"
- name: JWT_VERIFICATION_KEYS
  value: "JWT_SECRET,JWT_SECRET_OLD"  # Verify with both
```

**Update Application Code** (if not already implemented):

```typescript
// jwt.service.ts
import * as jwt from 'jsonwebtoken';

export class JwtService {
  private readonly signingKey: string;
  private readonly verificationKeys: string[];

  constructor() {
    this.signingKey = process.env.JWT_SECRET_NEW || process.env.JWT_SECRET;
    this.verificationKeys = [
      process.env.JWT_SECRET_NEW,
      process.env.JWT_SECRET  // Old key for verification only
    ].filter(Boolean);
  }

  sign(payload: any): string {
    return jwt.sign(payload, this.signingKey, { expiresIn: '15m' });
  }

  verify(token: string): any {
    let lastError;

    // Try verifying with each key
    for (const key of this.verificationKeys) {
      try {
        return jwt.verify(token, key);
      } catch (error) {
        lastError = error;
        continue;
      }
    }

    throw lastError;  // All keys failed
  }
}
```

### Phase 3: Deploy Updated Configuration

```bash
# 1. Restart deployment to pick up both secrets
kubectl rollout restart deployment/gammatrix-core -n applications

# 2. Verify deployment
kubectl rollout status deployment/gammatrix-core -n applications

# 3. Test authentication with old token
OLD_TOKEN="<existing-user-token>"
curl -H "Authorization: Bearer $OLD_TOKEN" \
  https://api.nexusgames.io/api/v1/players/me

# Expected: 200 OK (old token still works)

# 4. Test authentication with new token (login to get new token)
curl -X POST https://api.nexusgames.io/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'

# Extract token and test
NEW_TOKEN="<new-token-from-response>"
curl -H "Authorization: Bearer $NEW_TOKEN" \
  https://api.nexusgames.io/api/v1/players/me

# Expected: 200 OK (new token works)
```

### Phase 4: Grace Period (7 Days)

```bash
# Monitor for token verification errors
kubectl logs deployment/gammatrix-core -n applications | grep "JWT\|token"

# Check metrics for authentication failures
# Grafana Dashboard: Authentication Metrics
# - Token verification failures
# - Login success rate
# - Token refresh rate

# Wait 7 days for all old tokens to expire naturally
# JWT token expiry: 15 minutes (access token)
# Refresh token expiry: 7 days
```

### Phase 5: Remove Old Secret

**After 7-day grace period:**

```bash
# 1. Update Key Vault (make new secret primary)
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name jwt-secret \
  --value "$NEW_JWT_SECRET"

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name jwt-refresh-secret \
  --value "$NEW_JWT_REFRESH_SECRET"

# 2. Delete temporary secrets
az keyvault secret delete \
  --vault-name nexusgames-prod-kv \
  --name jwt-secret-new

az keyvault secret delete \
  --vault-name nexusgames-prod-kv \
  --name jwt-refresh-secret-new

# 3. Update SecretProviderClass (remove old secrets)
kubectl edit secretproviderclass gammatrix-secrets -n applications

# 4. Update Deployment (remove old secret env vars)
kubectl edit deployment gammatrix-core -n applications

# 5. Restart deployment
kubectl rollout restart deployment/gammatrix-core -n applications
```

### Verification

```bash
# 1. Test authentication
curl -X POST https://api.nexusgames.io/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'

# 2. Verify token works
curl -H "Authorization: Bearer <token>" \
  https://api.nexusgames.io/api/v1/players/me

# 3. Monitor error rates
kubectl logs deployment/gammatrix-core -n applications | grep -i "error\|fail"

# 4. Check authentication metrics (should be normal)
```

---

## API Key Rotation

### Overview

Rotate API keys used for internal service-to-service authentication and external integrations.

**Duration**: ~20 minutes per key
**Downtime**: None (with overlap strategy)
**Risk**: Low

### Internal API Keys

**Keys to Rotate**:
- Internal service API key
- Partner integration keys
- Gaming provider keys
- Payment gateway keys

### Rotation Procedure

```bash
# 1. Generate new API key
NEW_API_KEY=$(uuidgen | tr '[:upper:]' '[:lower:]')

# 2. Store in Key Vault with temporary name
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name internal-api-key-new \
  --value "$NEW_API_KEY"

# 3. Update application to accept both keys
# Add to SecretProviderClass
kubectl edit secretproviderclass gammatrix-secrets -n applications

# 4. Update deployment to use both keys
kubectl edit deployment gammatrix-core -n applications

env:
- name: INTERNAL_API_KEY
  valueFrom:
    secretKeyRef:
      name: internal-service-secrets
      key: internal-api-key
- name: INTERNAL_API_KEY_NEW
  valueFrom:
    secretKeyRef:
      name: internal-service-secrets
      key: internal-api-key-new

# 5. Update API key validation logic
# (Accept both keys during transition)

# 6. Restart services
kubectl rollout restart deployment/gammatrix-core -n applications

# 7. Update external integrations to use new key
# (Contact external partners, update configs)

# 8. Wait for grace period (7 days)

# 9. Remove old key
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name internal-api-key \
  --value "$NEW_API_KEY"

# 10. Remove temporary secret
az keyvault secret delete \
  --vault-name nexusgames-prod-kv \
  --name internal-api-key-new

# 11. Update application to use single key
kubectl rollout restart deployment/gammatrix-core -n applications
```

---

## Certificate Renewal

### Overview

SSL/TLS certificates are automatically renewed by cert-manager 30 days before expiry.

### Automated Renewal

**cert-manager Configuration**:

```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: devops@nexusgames.io
    privateKeySecretRef:
      name: letsencrypt-prod
    solvers:
    - http01:
        ingress:
          class: nginx
```

### Manual Certificate Renewal

**If automatic renewal fails:**

```bash
# 1. Check certificate status
kubectl get certificate -A

# 2. Check cert-manager logs
kubectl logs deployment/cert-manager -n cert-manager

# 3. Force certificate renewal
kubectl delete certificate nexusgames-tls -n applications

# cert-manager will recreate automatically

# 4. Monitor renewal
kubectl get certificaterequest -n applications -w

# 5. Verify new certificate
kubectl get certificate nexusgames-tls -n applications -o yaml

# 6. Test HTTPS endpoint
curl -v https://api.nexusgames.io/api/v1/health
```

### Certificate Monitoring

```bash
# Set up alert 30 days before expiry
# Azure Monitor Alert Rule:
# - Metric: Certificate expiry
# - Condition: < 30 days
# - Action: Email + PagerDuty
```

**See**: [TROUBLESHOOTING.md - Certificate Expiry](./TROUBLESHOOTING.md#issue-12-ssl-certificate-expiring-soon)

---

## Redis Password Rotation

```bash
# 1. Generate new password
NEW_REDIS_PASSWORD=$(openssl rand -base64 32)

# 2. Update Azure Redis Cache (if using Azure Redis)
az redis update \
  --name nexusgames-prod-redis \
  --resource-group nexusgames-prod-rg \
  --set redisConfiguration.requirePass=true

# 3. Store new password in Key Vault
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name redis-password \
  --value "$NEW_REDIS_PASSWORD"

# 4. Restart applications
kubectl rollout restart deployment -n applications --selector uses-redis=true

# 5. Verify connectivity
kubectl run test-redis --rm -it --restart=Never \
  --image=redis:7 \
  --env="REDISCLI_AUTH=$NEW_REDIS_PASSWORD" -- \
  redis-cli -h redis.gateway.svc.cluster.local PING
```

---

## Kafka Credentials Rotation

```bash
# 1. Generate new SASL credentials
NEW_KAFKA_USERNAME="nexusgames-prod-$(date +%s)"
NEW_KAFKA_PASSWORD=$(openssl rand -base64 32)

# 2. Create new Kafka user (if using SASL/SCRAM)
kubectl exec -it kafka-0 -n messaging -- \
  kafka-configs.sh --bootstrap-server localhost:9092 \
  --alter --add-config "SCRAM-SHA-512=[password=$NEW_KAFKA_PASSWORD]" \
  --entity-type users --entity-name $NEW_KAFKA_USERNAME

# 3. Update application configuration
kubectl edit secret kafka-credentials -n applications

# 4. Restart consumers
kubectl rollout restart deployment -n applications --selector uses-kafka=true

# 5. Verify connectivity
kubectl exec -it deployment/analytics-platform -n applications -- \
  kafka-console-consumer.sh \
  --bootstrap-server kafka:9092 \
  --topic transactions \
  --group test-group \
  --max-messages 1

# 6. Delete old user after grace period
kubectl exec -it kafka-0 -n messaging -- \
  kafka-configs.sh --bootstrap-server localhost:9092 \
  --alter --delete-config "SCRAM-SHA-512" \
  --entity-type users --entity-name <old-username>
```

---

## Service Account Keys

### Azure Service Principal Rotation

```bash
# 1. List current service principals
az ad sp list --display-name "nexusgames-*" --output table

# 2. Create new client secret
az ad sp credential reset \
  --id <service-principal-id> \
  --append \
  --years 1

# Output: New client secret

# 3. Update Key Vault
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name service-principal-secret-new \
  --value "<new-client-secret>"

# 4. Update application configuration
# (Similar to other rotation procedures)

# 5. Wait for grace period (30 days)

# 6. Delete old credential
az ad sp credential delete \
  --id <service-principal-id> \
  --key-id <old-key-id>
```

---

## Emergency Rotation

### When to Perform Emergency Rotation

- Secret leaked in logs or source code
- Compromised team member account
- Security incident detected
- Regulatory requirement

### Emergency Procedure

```bash
# 1. IMMEDIATE: Revoke compromised secret
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name <compromised-secret> \
  --value "REVOKED-$(date +%s)"

# 2. Generate new secret
NEW_SECRET=$(openssl rand -base64 32)

# 3. Update Key Vault
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name <secret-name> \
  --value "$NEW_SECRET"

# 4. Emergency restart of all affected services
kubectl rollout restart deployment -n applications

# 5. Monitor for issues
kubectl get pods -A -w

# 6. Notify security team
# Subject: URGENT - Secret Rotation Due to Security Incident
# Body: Compromised secret rotated. Environment: Production. Time: $(date)

# 7. Incident post-mortem
# - Document what was compromised
# - How it was discovered
# - Impact assessment
# - Remediation steps taken
# - Preventive measures
```

---

## Appendix

### Rotation Checklist

**Pre-Rotation**:
- [ ] Test procedure in staging
- [ ] Schedule maintenance window
- [ ] Verify backup exists
- [ ] Document rollback plan
- [ ] Notify team (14 days notice)

**During Rotation**:
- [ ] Generate new secret
- [ ] Store in Key Vault
- [ ] Update application configuration
- [ ] Restart services (rolling restart)
- [ ] Verify health checks pass
- [ ] Monitor for errors (15 minutes)

**Post-Rotation**:
- [ ] Document completion
- [ ] Update runbooks if procedure changed
- [ ] Schedule next rotation (90 days)
- [ ] Archive old secrets (30-day retention)
- [ ] Post-rotation notification to team

### Secret Complexity Requirements

| Secret Type | Min Length | Requirements |
|-------------|-----------|--------------|
| Database Password | 32 chars | Upper, lower, number, special |
| JWT Secret | 64 bytes | Base64-encoded random |
| API Key | 32 chars | UUID or random hex |
| Service Principal | N/A | Auto-generated by Azure |
| TLS Private Key | 2048-bit | RSA or ECDSA |

### Related Documentation

- [Operations Runbook](./RUNBOOK.md)
- [Troubleshooting Guide](./TROUBLESHOOTING.md)
- [Architecture Documentation](./ARCHITECTURE.md)

---

**Document Version**: 1.0
**Last Updated**: 2025-12-18
**Maintained By**: NexusGames Security Team
**Review Cycle**: Quarterly
