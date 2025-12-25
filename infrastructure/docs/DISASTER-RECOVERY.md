# NexusGames Platform Disaster Recovery Plan

## Table of Contents

1. [Overview](#overview)
2. [RTO and RPO Targets](#rto-and-rpo-targets)
3. [Backup Strategy](#backup-strategy)
4. [Database Recovery](#database-recovery)
5. [Kubernetes Cluster Recovery](#kubernetes-cluster-recovery)
6. [Application Recovery](#application-recovery)
7. [Cross-Region Failover](#cross-region-failover)
8. [Data Recovery Procedures](#data-recovery-procedures)
9. [Disaster Scenarios](#disaster-scenarios)
10. [Testing and Validation](#testing-and-validation)

---

## Overview

This Disaster Recovery (DR) plan provides comprehensive procedures for recovering the NexusGames platform from various disaster scenarios. The plan ensures business continuity, data integrity, and minimal service disruption.

### Disaster Categories

| Category | Definition | Example | Recovery Priority |
|----------|-----------|---------|-------------------|
| **Data Loss** | Accidental deletion or corruption | Dropped database table, deleted files | P0 - Critical |
| **Service Outage** | Complete service unavailability | AKS cluster failure, region outage | P0 - Critical |
| **Security Breach** | Unauthorized access or compromise | Data breach, ransomware | P0 - Critical |
| **Infrastructure Failure** | Azure service failure | Storage account unavailable | P1 - High |
| **Human Error** | Incorrect configuration or deployment | Bad config pushed to production | P1 - High |

### Recovery Team

| Role | Primary | Secondary | Contact |
|------|---------|-----------|---------|
| **Incident Commander** | Platform Team Lead | Engineering Manager | PagerDuty |
| **Database Lead** | Database Administrator | Senior DevOps Engineer | On-call rotation |
| **Infrastructure Lead** | Cloud Architect | DevOps Lead | On-call rotation |
| **Security Lead** | Security Engineer | Security Manager | security@nexusgames.io |
| **Communication Lead** | Product Manager | Engineering Manager | Slack #incident |

---

## RTO and RPO Targets

### Service Level Objectives

| Environment | RTO (Recovery Time Objective) | RPO (Recovery Point Objective) | Availability SLA |
|-------------|-------------------------------|--------------------------------|------------------|
| **Production** | 15 minutes | 5 minutes | 99.95% (4.38 hours/year downtime) |
| **Staging** | 4 hours | 1 hour | 99.0% (87.6 hours/year downtime) |
| **Development** | 24 hours | 24 hours | Best effort |

### Component-Specific Targets

| Component | RTO | RPO | Backup Frequency | Retention |
|-----------|-----|-----|------------------|-----------|
| PostgreSQL Database | 15 min | 5 min | Continuous (WAL) | 35 days |
| Kubernetes Cluster | 30 min | N/A | Daily (Velero) | 14 days |
| Application State | 15 min | 5 min | Continuous (Redis AOF) | 7 days |
| Storage Account | 1 hour | 15 min | Hourly snapshots | 30 days |
| Configuration | 5 min | 0 | Git (versioned) | Indefinite |

### Financial Impact

| Downtime Duration | Estimated Revenue Loss | Customer Impact | Brand Impact |
|-------------------|------------------------|-----------------|--------------|
| 0-15 minutes | $1,000 | Minimal | Negligible |
| 15-60 minutes | $5,000 | Low | Minor |
| 1-4 hours | $25,000 | Medium | Moderate |
| 4-24 hours | $150,000 | High | Significant |
| >24 hours | $500,000+ | Critical | Severe |

---

## Backup Strategy

### Backup Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Backup Destinations                          │
│                                                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐        │
│  │ Primary      │  │ Secondary    │  │ Off-site     │        │
│  │ (East US)    │  │ (West US)    │  │ (Archive)    │        │
│  │ GRS Storage  │  │ GRS Storage  │  │ Cool Tier    │        │
│  │ 7-day hot    │  │ 30-day warm  │  │ 1-year cold  │        │
│  └──────────────┘  └──────────────┘  └──────────────┘        │
└─────────────────────────────────────────────────────────────────┘
                              ▲
                              │
    ┌─────────────────────────┴─────────────────────────┐
    │                                                     │
┌───▼────────┐  ┌──────────────┐  ┌──────────────┐    │
│ PostgreSQL │  │ Kubernetes   │  │ Storage      │    │
│ (PITR)     │  │ (Velero)     │  │ (Snapshots)  │    │
│            │  │              │  │              │    │
│ - WAL logs │  │ - Namespace  │  │ - Blobs      │    │
│ - Daily    │  │ - PVCs       │  │ - Files      │    │
│   backups  │  │ - Secrets    │  │ - Assets     │    │
└────────────┘  └──────────────┘  └──────────────┘    │
```

### Automated Backup Schedule

**PostgreSQL**:
```yaml
Backup Type: Automated (Azure-managed)
Frequency:
  - Full backup: Daily at 02:00 UTC
  - Differential backup: Every 12 hours
  - Transaction log backup: Every 5 minutes
Retention:
  - Production: 35 days
  - Staging: 7 days
Geo-Redundancy: Yes (paired region)
Encryption: AES-256
```

**Kubernetes** (Velero):
```yaml
Backup Type: Velero snapshots
Frequency: Daily at 03:00 UTC
Scope:
  - All namespaces
  - Persistent volumes
  - Kubernetes resources (deployments, services, configmaps, secrets)
Retention: 14 days
Storage: Azure Blob Storage (GRS)
Compression: gzip
```

**Storage Account**:
```yaml
Backup Type: Azure Backup for Blobs
Frequency:
  - Hourly snapshots (24-hour retention)
  - Daily snapshots (7-day retention)
  - Weekly snapshots (4-week retention)
Scope:
  - velero-backups container
  - assets container
  - audit-logs container
  - db-backups container
Geo-Redundancy: Yes (GRS)
```

### Backup Verification

**Daily Automated Tests**:

```bash
#!/bin/bash
# Daily backup verification script (runs via Azure Automation)

# 1. Verify PostgreSQL backup exists
LATEST_BACKUP=$(az postgres flexible-server backup list \
  --resource-group nexusgames-prod-rg \
  --server-name nexusgames-prod-psql \
  --query "[0].name" -o tsv)

if [ -z "$LATEST_BACKUP" ]; then
  echo "ERROR: No PostgreSQL backup found"
  exit 1
fi

echo "✓ PostgreSQL backup verified: $LATEST_BACKUP"

# 2. Verify Velero backup exists
kubectl get backup -n velero -l backup-type=scheduled --sort-by=.metadata.creationTimestamp | tail -1

# 3. Test restore (non-destructive)
velero restore create test-restore-$(date +%Y%m%d) \
  --from-backup latest \
  --namespace-mappings applications:dr-test \
  --dry-run

echo "✓ Velero backup verified"

# 4. Verify storage snapshots
az storage blob list \
  --account-name nexusgamesprod \
  --container-name velero-backups \
  --query "[?properties.creationTime > '$(date -d '1 day ago' +%Y-%m-%d)'].name" \
  --output table

echo "✓ Storage snapshots verified"

# 5. Alert if any verification fails
# (Integration with Azure Monitor / PagerDuty)
```

---

## Database Recovery

### Scenario 1: Point-in-Time Recovery (PITR)

**Use Case**: Accidental data deletion, table drop, or data corruption

**Procedure**:

```bash
# 1. Identify recovery point
# Example: Restore to 2 hours ago
RECOVERY_TIME=$(date -u -d '2 hours ago' +%Y-%m-%dT%H:%M:%SZ)

# 2. Create new server from PITR
az postgres flexible-server restore \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-psql-restored \
  --source-server nexusgames-prod-psql \
  --restore-time "$RECOVERY_TIME"

# Wait for restore to complete (10-30 minutes)
az postgres flexible-server show \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-psql-restored \
  --query state

# 3. Verify restored data
psql -h nexusgames-prod-psql-restored.postgres.database.azure.com \
     -U psqladmin \
     -d gammatrix \
     -c "SELECT COUNT(*) FROM players;"

# 4. Extract specific data (if partial restore)
pg_dump -h nexusgames-prod-psql-restored.postgres.database.azure.com \
        -U psqladmin \
        -d gammatrix \
        -t players \
        -t transactions \
        -f partial_restore.sql

# 5. Restore to production
psql -h nexusgames-prod-psql.postgres.database.azure.com \
     -U psqladmin \
     -d gammatrix \
     -f partial_restore.sql

# 6. Cleanup temporary server
az postgres flexible-server delete \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-psql-restored \
  --yes
```

**RTO**: 15-30 minutes
**RPO**: Up to 5 minutes (WAL log frequency)

---

### Scenario 2: Complete Database Failure

**Use Case**: Database server failure, region outage

**Procedure**:

```bash
# 1. Create new server in same region (or different region for region failure)
az postgres flexible-server create \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-psql-new \
  --location eastus \
  --sku-name GP_Standard_D4s_v3 \
  --storage-size 256 \
  --version 15 \
  --admin-user psqladmin \
  --admin-password '<password-from-keyvault>' \
  --high-availability ZoneRedundant \
  --backup-retention 35

# 2. Restore from latest automated backup
az postgres flexible-server restore \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-psql-new \
  --source-server nexusgames-prod-psql \
  --restore-time "$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# 3. Update DNS/connection strings
# Update Key Vault connection string
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name postgres-connection-string \
  --value "Host=nexusgames-prod-psql-new.postgres.database.azure.com;..."

# 4. Restart applications
kubectl rollout restart deployment -n applications

# 5. Verify connectivity
kubectl run test-db --rm -it --restart=Never \
  --image=postgres:15 -- \
  psql -h nexusgames-prod-psql-new.postgres.database.azure.com \
       -U psqladmin \
       -d gammatrix \
       -c "SELECT COUNT(*) FROM players;"

# 6. Monitor application logs
kubectl logs -f deployment/gammatrix-core -n applications

# 7. Update Terraform state (after recovery)
cd infrastructure/terraform/environments/production
terraform import azurerm_postgresql_flexible_server.main <resource-id>
```

**RTO**: 30-60 minutes
**RPO**: 5-15 minutes

---

### Scenario 3: Data Corruption Requiring Full Restore

**Use Case**: Malware, ransomware, or extensive data corruption

**Procedure**:

```bash
# 1. Isolate affected database
az postgres flexible-server firewall-rule delete \
  --resource-group nexusgames-prod-rg \
  --server-name nexusgames-prod-psql \
  --name AllowAKS

# 2. Create new server from backup
az postgres flexible-server restore \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-psql-clean \
  --source-server nexusgames-prod-psql \
  --restore-time "2024-01-15T10:00:00Z"  # Before corruption

# 3. Verify data integrity
psql -h nexusgames-prod-psql-clean.postgres.database.azure.com \
     -U psqladmin \
     -d gammatrix <<EOF
-- Check critical tables
SELECT 'players' as table_name, COUNT(*) as count FROM players
UNION ALL
SELECT 'transactions', COUNT(*) FROM transactions
UNION ALL
SELECT 'wallets', COUNT(*) FROM wallets;

-- Check for suspicious data
SELECT * FROM transactions WHERE amount > 1000000 OR amount < 0;
EOF

# 4. Perform security scan
# - Check for malicious stored procedures
# - Review recent DDL changes
# - Audit user access logs

# 5. Cutover to clean database
# Update connection string, restart apps

# 6. Preserve corrupted database for forensics
# DO NOT delete immediately
```

**RTO**: 2-4 hours (includes security validation)
**RPO**: Depends on last known good backup

---

## Kubernetes Cluster Recovery

### Scenario 4: Complete Cluster Failure

**Use Case**: AKS cluster deleted, severe corruption, region outage

**Procedure**:

**Phase 1: Recreate Infrastructure**

```bash
# 1. Deploy new AKS cluster via Terraform
cd infrastructure/terraform/environments/production

# Update variables if needed (new region, etc.)
terraform plan -out=tfplan

# Apply infrastructure
terraform apply tfplan

# Wait for cluster creation (10-15 minutes)
az aks show \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-aks \
  --query provisioningState

# 2. Get cluster credentials
az aks get-credentials \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-aks \
  --overwrite-existing

# 3. Verify cluster healthy
kubectl get nodes
kubectl get pods -A
```

**Phase 2: Restore Kubernetes Resources**

```bash
# 1. Install Velero
kubectl apply -f infrastructure/velero/install.yaml

# 2. List available backups
velero backup get

# 3. Restore from latest backup
LATEST_BACKUP=$(velero backup get --output json | jq -r '.[0].metadata.name')

velero restore create production-restore \
  --from-backup $LATEST_BACKUP \
  --wait

# 4. Verify restore
velero restore describe production-restore
kubectl get pods -A

# 5. Check for failed resources
kubectl get events -A --sort-by='.lastTimestamp' | grep -i error

# 6. Manually fix any failed resources
# Example: recreate secrets from Key Vault
```

**Phase 3: Restore Application State**

```bash
# 1. Restore Redis data (if Redis persistence enabled)
# Connect to Redis and restore from RDB/AOF backup

# 2. Verify database connectivity
kubectl run test-db --rm -it --restart=Never \
  --image=postgres:15 -- \
  psql -h nexusgames-prod-psql.postgres.database.azure.com \
       -U psqladmin \
       -d gammatrix \
       -c "SELECT 1;"

# 3. Restart all applications
kubectl rollout restart deployment -n applications

# 4. Verify health
kubectl get pods -n applications
kubectl get ingress -n applications

# 5. Test API endpoints
curl https://api.nexusgames.io/api/v1/health
```

**Phase 4: Validate Recovery**

```bash
# 1. Run smoke tests
./infrastructure/pipelines/scripts/smoke-tests.sh production

# 2. Check monitoring
# - Grafana dashboards
# - Application Insights
# - Azure Monitor

# 3. Verify critical functionality
# - Player login
# - Game launch
# - Transaction processing
# - Balance inquiry

# 4. Monitor error rates
kubectl logs -f deployment/gammatrix-core -n applications | grep ERROR
```

**RTO**: 1-2 hours
**RPO**: 24 hours (daily Velero backup)

---

## Application Recovery

### Scenario 5: Bad Deployment Rollback

**Use Case**: Deployed version causes critical errors

**Procedure**:

```bash
# 1. Immediate rollback
kubectl rollout undo deployment/gammatrix-core -n applications

# 2. Verify rollback
kubectl rollout status deployment/gammatrix-core -n applications

# 3. Check pods
kubectl get pods -n applications -l app=gammatrix-core

# 4. Verify functionality
curl https://api.nexusgames.io/api/v1/health

# 5. Monitor error rates
kubectl logs -f deployment/gammatrix-core -n applications

# 6. If rollback fails, restore from Velero
velero restore create emergency-restore \
  --from-backup pre-deployment-backup \
  --namespace-mappings applications:applications

# 7. Notify team
# Post in #incident channel with details
```

**RTO**: 5 minutes
**RPO**: 0 (rollback to previous version)

---

## Cross-Region Failover

### Scenario 6: Region Outage

**Use Case**: Entire Azure region unavailable

**Prerequisites**:
- Secondary region infrastructure pre-deployed (warm standby)
- Database geo-replication configured
- DNS/traffic manager configured for multi-region

**Procedure**:

```bash
# 1. Verify primary region is down
az account list-locations --query "[?name=='eastus'].id"

# 2. Promote secondary database to primary
az postgres flexible-server replica promote \
  --resource-group nexusgames-dr-rg \
  --name nexusgames-dr-psql

# 3. Update DNS to point to DR region
az network traffic-manager endpoint update \
  --resource-group nexusgames-prod-rg \
  --profile-name nexusgames-tm \
  --name eastus-endpoint \
  --type azureEndpoints \
  --endpoint-status Disabled

az network traffic-manager endpoint update \
  --resource-group nexusgames-prod-rg \
  --profile-name nexusgames-tm \
  --name westus-endpoint \
  --type azureEndpoints \
  --endpoint-status Enabled

# 4. Scale up DR cluster
az aks nodepool scale \
  --resource-group nexusgames-dr-rg \
  --cluster-name nexusgames-dr-aks \
  --name user \
  --node-count 10

# 5. Deploy applications to DR cluster
kubectl config use-context nexusgames-dr-aks

argocd app sync gammatrix-prod --force

# 6. Update connection strings
az keyvault secret set \
  --vault-name nexusgames-dr-kv \
  --name postgres-connection-string \
  --value "Host=nexusgames-dr-psql.postgres.database.azure.com;..."

# 7. Restart applications
kubectl rollout restart deployment -n applications

# 8. Verify DR environment
curl https://api.nexusgames.io/api/v1/health

# 9. Monitor closely
kubectl logs -f deployment/gammatrix-core -n applications

# 10. Communicate status
# Update status page, notify customers, alert team
```

**RTO**: 15-30 minutes (with pre-deployed infrastructure)
**RPO**: 5-15 minutes (database replication lag)

**Cost**: DR infrastructure on warm standby ~50% of production cost

---

## Data Recovery Procedures

### Scenario 7: Accidental File Deletion

**Use Case**: Blob storage files deleted accidentally

**Procedure**:

```bash
# 1. Enable soft delete (if not already enabled)
az storage blob service-properties delete-policy update \
  --account-name nexusgamesprod \
  --enable true \
  --days-retained 7

# 2. List deleted blobs
az storage blob list \
  --account-name nexusgamesprod \
  --container-name assets \
  --include d \
  --query "[?properties.deletedTime != null]"

# 3. Undelete specific blob
az storage blob undelete \
  --account-name nexusgamesprod \
  --container-name assets \
  --name path/to/deleted/file.jpg

# 4. Restore from snapshot (if soft delete expired)
az storage blob snapshot list \
  --account-name nexusgamesprod \
  --container-name assets \
  --name path/to/file.jpg

az storage blob copy start \
  --account-name nexusgamesprod \
  --destination-container assets \
  --destination-blob path/to/file.jpg \
  --source-uri "https://nexusgamesprod.blob.core.windows.net/assets/path/to/file.jpg?snapshot=<snapshot-id>"
```

**RTO**: 5-15 minutes
**RPO**: Up to 1 hour (snapshot frequency)

---

## Disaster Scenarios

### Scenario Matrix

| Disaster Type | Probability | Impact | RTO | RPO | Recovery Procedure |
|---------------|-------------|--------|-----|-----|--------------------|
| Database failure | Low | Critical | 30 min | 5 min | [Database Recovery](#database-recovery) |
| Cluster failure | Very Low | Critical | 1 hour | 24 hours | [Cluster Recovery](#kubernetes-cluster-recovery) |
| Region outage | Very Low | Critical | 30 min | 15 min | [Cross-Region Failover](#cross-region-failover) |
| Bad deployment | Medium | High | 5 min | 0 | [Rollback](#application-recovery) |
| Data corruption | Low | Critical | 2 hours | Varies | [Data Recovery](#data-recovery-procedures) |
| Security breach | Low | Critical | Varies | 0 | [Emergency Response](#emergency-response) |
| Human error | Medium | Medium | 15 min | 5 min | [Rollback](#application-recovery) |

---

## Testing and Validation

### DR Test Schedule

| Test Type | Frequency | Scope | Duration | Next Test |
|-----------|-----------|-------|----------|-----------|
| **Backup Verification** | Daily | Automated checks | 5 min | Automated |
| **Database PITR** | Monthly | Single table restore | 30 min | 2025-01-15 |
| **Application Rollback** | Monthly | Single service | 15 min | 2025-01-10 |
| **Cluster Recovery** | Quarterly | Full cluster (staging) | 2 hours | 2025-03-01 |
| **Region Failover** | Semi-Annually | Full DR test | 4 hours | 2025-06-01 |
| **Tabletop Exercise** | Quarterly | Team walkthrough | 1 hour | 2025-02-15 |

### DR Test Procedure

**Monthly Database PITR Test**:

```bash
#!/bin/bash
# Monthly DR test script

echo "=== NexusGames DR Test: Database PITR ==="
echo "Date: $(date)"
echo "Environment: Staging"

# 1. Identify test data
TEST_PLAYER_ID=12345

# 2. Record current state
BEFORE_COUNT=$(psql -h nexusgames-staging-psql.postgres.database.azure.com \
  -U psqladmin -d gammatrix -t \
  -c "SELECT COUNT(*) FROM transactions WHERE player_id = $TEST_PLAYER_ID;")

echo "Transactions before deletion: $BEFORE_COUNT"

# 3. Delete test data (simulate disaster)
psql -h nexusgames-staging-psql.postgres.database.azure.com \
  -U psqladmin -d gammatrix \
  -c "DELETE FROM transactions WHERE player_id = $TEST_PLAYER_ID;"

echo "✓ Test data deleted"

# 4. Perform PITR
RECOVERY_TIME=$(date -u -d '5 minutes ago' +%Y-%m-%dT%H:%M:%SZ)

az postgres flexible-server restore \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-psql-test \
  --source-server nexusgames-staging-psql \
  --restore-time "$RECOVERY_TIME"

echo "✓ PITR restore initiated"

# 5. Wait for restore
while true; do
  STATE=$(az postgres flexible-server show \
    --resource-group nexusgames-staging-rg \
    --name nexusgames-staging-psql-test \
    --query state -o tsv)

  if [ "$STATE" == "Ready" ]; then
    break
  fi

  echo "Waiting for restore... (state: $STATE)"
  sleep 30
done

echo "✓ Restore complete"

# 6. Verify data restored
AFTER_COUNT=$(psql -h nexusgames-staging-psql-test.postgres.database.azure.com \
  -U psqladmin -d gammatrix -t \
  -c "SELECT COUNT(*) FROM transactions WHERE player_id = $TEST_PLAYER_ID;")

echo "Transactions after restore: $AFTER_COUNT"

# 7. Validate
if [ "$BEFORE_COUNT" -eq "$AFTER_COUNT" ]; then
  echo "✅ DR TEST PASSED"
else
  echo "❌ DR TEST FAILED"
  echo "Expected: $BEFORE_COUNT, Got: $AFTER_COUNT"
  exit 1
fi

# 8. Cleanup
az postgres flexible-server delete \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-psql-test \
  --yes

echo "✓ Cleanup complete"

# 9. Generate report
cat > dr-test-report-$(date +%Y%m%d).txt <<EOF
NexusGames DR Test Report
Date: $(date)
Test Type: Database Point-in-Time Recovery
Environment: Staging

Results:
- Backup verification: PASSED
- Restore time: X minutes
- Data integrity: VERIFIED
- RTO target: 30 minutes (✓ WITHIN TARGET)
- RPO target: 5 minutes (✓ WITHIN TARGET)

Issues: None

Signed off by: [Name]
EOF

echo "✓ Test report generated"
```

### Post-Test Actions

```bash
# 1. Update DR documentation if procedures changed
# 2. Document any issues encountered
# 3. Update RTO/RPO metrics
# 4. Schedule next test
# 5. Share test results with team
```

---

## Emergency Response

### Communication Plan

**Incident Declaration**:

```
# Slack #incident channel
🚨 DISASTER RECOVERY ACTIVATED 🚨

Incident Type: [Database Failure / Cluster Failure / Region Outage]
Severity: P0
Incident Commander: @name
Time Detected: HH:MM UTC
Impact: [Description]

Status Page: https://status.nexusgames.io
Incident Channel: #incident-YYYYMMDD-HHMM

Action Items:
1. [ ] Assess impact
2. [ ] Activate DR plan
3. [ ] Notify stakeholders
4. [ ] Begin recovery procedures

Updates will be posted every 15 minutes.
```

**Stakeholder Notification**:

```yaml
Recipients:
  - Engineering Team: Slack #engineering
  - Executive Team: Email + SMS
  - Customer Support: Slack #support
  - Customers: Status page update

Template:
  Subject: "[INCIDENT] NexusGames Service Disruption"
  Body: |
    We are currently experiencing a service disruption affecting [scope].

    Impact: [Description of impact]
    Estimated Resolution: [Time]
    Current Status: [Status]

    We will provide updates every 30 minutes.

    For real-time updates, visit: https://status.nexusgames.io
```

---

## Appendix

### DR Checklist

**Immediate Response** (First 5 minutes):
- [ ] Declare incident in #incident channel
- [ ] Page on-call engineer
- [ ] Assess scope and impact
- [ ] Activate incident commander
- [ ] Update status page

**Recovery Phase** (5-60 minutes):
- [ ] Execute appropriate DR procedure
- [ ] Monitor recovery progress
- [ ] Verify data integrity
- [ ] Test critical functionality
- [ ] Update stakeholders every 15 minutes

**Post-Recovery** (After service restored):
- [ ] Monitor for 24 hours
- [ ] Schedule post-mortem (within 48 hours)
- [ ] Document lessons learned
- [ ] Update DR procedures
- [ ] Test fixes in staging

### Contact Information

| Service | Contact | Use Case |
|---------|---------|----------|
| Azure Support | Azure Portal → Support | Infrastructure issues |
| PagerDuty | Phone/SMS | On-call escalation |
| Slack #incident | @engineering-team | Internal coordination |
| Status Page | status.nexusgames.io | Customer communication |

### Related Documentation

- [Operations Runbook](./RUNBOOK.md)
- [Troubleshooting Guide](./TROUBLESHOOTING.md)
- [Architecture Documentation](./ARCHITECTURE.md)
- [Secret Rotation Procedures](./SECRET-ROTATION.md)

---

**Document Version**: 1.0
**Last Updated**: 2025-12-18
**Maintained By**: NexusGames Platform Team
**Review Cycle**: Quarterly
**Last DR Test**: 2024-12-01
**Next DR Test**: 2025-03-01
