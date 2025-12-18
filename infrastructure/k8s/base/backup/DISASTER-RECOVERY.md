# Disaster Recovery Playbook

Comprehensive disaster recovery procedures for NexusGames iGaming platform using Velero backups.

## Emergency Contacts

| Role | Contact | Phone | Email |
|------|---------|-------|-------|
| Platform Lead | John Doe | +1-555-0100 | john.doe@nexusgames.com |
| DevOps Lead | Jane Smith | +1-555-0101 | jane.smith@nexusgames.com |
| On-Call Engineer | PagerDuty | +1-555-0911 | oncall@nexusgames.com |
| Azure Support | Microsoft | +1-800-642-7676 | azure-support@microsoft.com |

## Disaster Scenarios

### Scenario 1: Single Pod Failure
**Severity**: Low
**Expected RTO**: < 5 minutes
**Expected RPO**: 0 (no data loss)

**Response**:
1. Kubernetes will automatically restart the pod
2. Monitor pod status: `kubectl get pods -n applications -w`
3. No backup restore needed

### Scenario 2: Single Namespace Corruption
**Severity**: Medium
**Expected RTO**: < 15 minutes
**Expected RPO**: < 24 hours

**Response**:
```bash
# 1. Identify the affected namespace
NAMESPACE="applications"

# 2. List recent backups
velero backup get | grep Completed | head -5

# 3. Select appropriate backup
BACKUP_NAME="daily-backup-20250118020000"

# 4. Create restore
velero restore create ${NAMESPACE}-restore \
  --from-backup ${BACKUP_NAME} \
  --include-namespaces ${NAMESPACE} \
  --wait

# 5. Verify restoration
kubectl get all -n ${NAMESPACE}
kubectl get pvc -n ${NAMESPACE}

# 6. Check application health
kubectl get pods -n ${NAMESPACE}
kubectl logs -n ${NAMESPACE} -l app.kubernetes.io/name=casino-engine --tail=50
```

### Scenario 3: Database Corruption
**Severity**: High
**Expected RTO**: < 30 minutes
**Expected RPO**: < 1 hour (if using hourly critical backup)

**Response**:
```bash
# 1. Stop application writes to database
kubectl scale deployment -n applications casino-engine --replicas=0
kubectl scale deployment -n applications money-matrix --replicas=0

# 2. List PostgreSQL backups
velero backup get --selector nexusgames.io/backup-type=hourly-critical

# 3. Select most recent backup
BACKUP_NAME="hourly-critical-backup-20250118100000"

# 4. Restore PostgreSQL PVCs
velero restore create postgres-data-restore \
  --from-backup ${BACKUP_NAME} \
  --include-namespaces postgres \
  --include-resources persistentvolumeclaims,persistentvolumes \
  --wait

# 5. Restart PostgreSQL pods
kubectl rollout restart statefulset -n postgres postgresql

# 6. Wait for PostgreSQL to be ready
kubectl wait --for=condition=ready pod -n postgres -l app.kubernetes.io/name=postgresql --timeout=5m

# 7. Verify database integrity
kubectl exec -n postgres postgresql-0 -- psql -U postgres -c "SELECT COUNT(*) FROM pg_tables;"

# 8. Restore application replicas
kubectl scale deployment -n applications casino-engine --replicas=3
kubectl scale deployment -n applications money-matrix --replicas=2

# 9. Monitor application recovery
kubectl get pods -n applications -w
```

### Scenario 4: Full Cluster Failure
**Severity**: Critical
**Expected RTO**: < 2 hours
**Expected RPO**: < 7 days

**Response**:
```bash
# 1. Provision new Kubernetes cluster
# Use infrastructure-as-code (Terraform) to create new AKS cluster

# 2. Install Velero in new cluster
kubectl apply -k infrastructure/k8s/base/backup/

# 3. Verify access to backup storage
velero backup-location get

# 4. List available backups
velero backup get

# 5. Select most recent weekly full backup
BACKUP_NAME="weekly-full-backup-20250118010000"

# 6. Restore entire cluster
velero restore create full-cluster-restore \
  --from-backup ${BACKUP_NAME} \
  --wait

# 7. Monitor restore progress
velero restore describe full-cluster-restore --details
velero restore logs full-cluster-restore

# 8. Verify all namespaces restored
kubectl get namespaces

# 9. Check critical services
kubectl get pods -n applications
kubectl get pods -n gateway
kubectl get pods -n postgres
kubectl get pods -n redis
kubectl get pods -n kafka

# 10. Verify data integrity
./scripts/verify-data-integrity.sh

# 11. Update DNS to point to new cluster
# Update DNS records or load balancer configuration

# 12. Enable traffic to new cluster
kubectl patch svc -n gateway api-gateway -p '{"spec":{"externalTrafficPolicy":"Cluster"}}'

# 13. Monitor application metrics
kubectl port-forward -n monitoring svc/grafana 3000:3000
# Visit http://localhost:3000 and check dashboards
```

### Scenario 5: Cross-Region Disaster Recovery
**Severity**: Critical
**Expected RTO**: < 4 hours
**Expected RPO**: < 7 days

**Response**:
```bash
# 1. Activate DR region
AZURE_LOCATION="westus2"  # Secondary region

# 2. Provision DR cluster
cd infrastructure/terraform/dr
terraform apply -var="location=${AZURE_LOCATION}"

# 3. Install Velero with secondary storage location
kubectl apply -k infrastructure/k8s/base/backup/
kubectl apply -f infrastructure/k8s/base/backup/backup-locations/cross-region.yaml

# 4. Verify access to DR storage
velero backup-location get azure-secondary

# 5. List cross-region backups
velero backup get --storage-location azure-secondary

# 6. Select most recent cross-region backup
BACKUP_NAME="weekly-cross-region-backup-20250118030000"

# 7. Restore from cross-region backup
velero restore create dr-restore \
  --from-backup ${BACKUP_NAME} \
  --storage-location azure-secondary \
  --wait

# 8. Update configuration for DR region
kubectl patch configmap -n applications app-config \
  --patch '{"data":{"REGION":"westus2","DR_MODE":"true"}}'

# 9. Scale up critical services first
kubectl scale deployment -n applications casino-engine --replicas=3
kubectl scale deployment -n gateway api-gateway --replicas=2

# 10. Verify database connectivity
kubectl exec -n postgres postgresql-0 -- pg_isready

# 11. Run data integrity checks
./scripts/verify-data-integrity.sh --region dr

# 12. Update global load balancer
az network traffic-manager endpoint update \
  --name primary-endpoint \
  --profile-name nexusgames-global \
  --resource-group nexusgames-global-rg \
  --type azureEndpoints \
  --endpoint-status Disabled

az network traffic-manager endpoint update \
  --name dr-endpoint \
  --profile-name nexusgames-global \
  --resource-group nexusgames-global-rg \
  --type azureEndpoints \
  --endpoint-status Enabled

# 13. Monitor traffic switchover
watch -n 5 'kubectl top pods -n applications'

# 14. Notify stakeholders
./scripts/send-dr-notification.sh --status activated
```

## Pre-Flight Checklist

Before disaster recovery:
- [ ] Confirm backup storage is accessible
- [ ] Verify backup completeness and integrity
- [ ] Ensure DR cluster is provisioned (for cross-region)
- [ ] Confirm Azure credentials are valid
- [ ] Check network connectivity to backup storage
- [ ] Verify DNS/load balancer configuration
- [ ] Alert stakeholders about maintenance window

## Post-Recovery Checklist

After disaster recovery:
- [ ] Verify all pods are running
- [ ] Check application health endpoints
- [ ] Verify database connectivity and data integrity
- [ ] Test critical user flows
- [ ] Monitor error rates and latency
- [ ] Verify monitoring and alerting is functional
- [ ] Check log aggregation is working
- [ ] Update runbook with lessons learned
- [ ] Schedule post-mortem meeting
- [ ] Resume normal backup schedule

## Verification Scripts

### Data Integrity Check

```bash
#!/bin/bash
# verify-data-integrity.sh

set -e

echo "Verifying PostgreSQL data integrity..."
kubectl exec -n postgres postgresql-0 -- psql -U postgres -d nexusgames -c "
  SELECT
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
  FROM pg_tables
  WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
  ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC
  LIMIT 10;
"

echo "Verifying Redis connectivity..."
kubectl exec -n redis redis-0 -- redis-cli PING

echo "Checking Kafka topics..."
kubectl exec -n kafka kafka-0 -- kafka-topics.sh --bootstrap-server localhost:9092 --list

echo "Verifying application endpoints..."
kubectl run curl-test --image=curlimages/curl:latest --rm -i --restart=Never -- \
  curl -s http://api-gateway.gateway.svc.cluster.local/health

echo "All integrity checks passed!"
```

### Application Health Check

```bash
#!/bin/bash
# check-application-health.sh

set -e

NAMESPACES=("applications" "gateway" "postgres" "redis" "kafka")

for ns in "${NAMESPACES[@]}"; do
  echo "Checking namespace: $ns"

  # Check pod status
  NOT_RUNNING=$(kubectl get pods -n $ns --field-selector=status.phase!=Running --no-headers 2>/dev/null | wc -l)
  if [ $NOT_RUNNING -gt 0 ]; then
    echo "WARNING: $NOT_RUNNING pods not running in $ns"
    kubectl get pods -n $ns --field-selector=status.phase!=Running
  else
    echo "All pods running in $ns"
  fi

  # Check PVC status
  NOT_BOUND=$(kubectl get pvc -n $ns --field-selector=status.phase!=Bound --no-headers 2>/dev/null | wc -l)
  if [ $NOT_BOUND -gt 0 ]; then
    echo "WARNING: $NOT_BOUND PVCs not bound in $ns"
    kubectl get pvc -n $ns --field-selector=status.phase!=Bound
  fi

  echo "---"
done

echo "Health check complete!"
```

## Rollback Procedures

### Rollback from Failed Restore

```bash
# 1. Delete failed restore
velero restore delete failed-restore

# 2. Clean up partially restored resources
kubectl delete namespace restored-namespace --grace-period=0 --force

# 3. Try restore from previous backup
velero backup get | grep Completed
PREVIOUS_BACKUP="daily-backup-20250117020000"

velero restore create retry-restore \
  --from-backup ${PREVIOUS_BACKUP} \
  --include-namespaces applications

# 4. Monitor new restore
velero restore logs retry-restore -f
```

### Rollback from Production Deployment

```bash
# Use pre-deploy backup created by CI/CD
COMMIT_SHA="abc123"
BACKUP_NAME="pre-deploy-backup-${COMMIT_SHA}"

# Restore previous state
velero restore create rollback-restore \
  --from-backup ${BACKUP_NAME} \
  --include-namespaces applications,gateway \
  --wait

# Verify rollback
kubectl get pods -n applications
kubectl rollout status deployment -n applications casino-engine
```

## Communication Templates

### Incident Notification

```
Subject: [P1 INCIDENT] Platform Disaster Recovery in Progress

Team,

A disaster recovery event has been initiated for the NexusGames platform.

Incident Details:
- Severity: Critical
- Impact: Full platform unavailable
- DR Procedure: Cross-region failover
- Expected RTO: 4 hours
- Started: 2025-01-18 10:30 UTC

Current Status:
- DR cluster provisioned
- Backup restoration in progress
- ETA for service restoration: 14:30 UTC

Next Update: In 30 minutes

Platform Ops Team
```

### Recovery Complete Notification

```
Subject: [RESOLVED] Platform Disaster Recovery Complete

Team,

The disaster recovery procedure has been completed successfully.

Recovery Summary:
- DR Duration: 3h 45m
- Services Restored: All
- Data Loss: None (RPO: 0)
- Current Region: westus2 (DR)

Post-Recovery Actions:
- Monitoring active in DR region
- Performance metrics nominal
- Post-mortem scheduled for 2025-01-19

Platform Ops Team
```

## Lessons Learned Template

After each DR event, document lessons learned:

```markdown
## Incident Post-Mortem

**Date**: 2025-01-18
**Duration**: 3h 45m
**Severity**: Critical

### What Happened
[Describe the incident]

### Timeline
- 10:30 UTC - Incident detected
- 10:35 UTC - DR procedure initiated
- 11:00 UTC - DR cluster provisioned
- 12:30 UTC - Backup restore completed
- 13:45 UTC - Services verified healthy
- 14:15 UTC - Traffic switched to DR region

### What Went Well
- Backup restoration completed faster than expected
- Cross-region backup accessible without issues
- Team response time was excellent

### What Could Be Improved
- DR cluster provisioning took longer than expected
- Some manual steps could be automated
- Communication to stakeholders could be more frequent

### Action Items
- [ ] Automate DR cluster provisioning (Owner: DevOps, Due: 2025-02-01)
- [ ] Create runbook for faster DNS updates (Owner: NetOps, Due: 2025-02-15)
- [ ] Conduct quarterly DR drills (Owner: Platform, Due: 2025-04-01)

### Root Cause
[Describe root cause if known]

### Prevention
[Steps to prevent recurrence]
```

## Testing and Drills

### Monthly DR Drill Schedule

```bash
#!/bin/bash
# monthly-dr-drill.sh

# Run on first Saturday of each month

echo "Starting monthly DR drill..."

# 1. Create test backup
velero backup create dr-drill-$(date +%Y%m) \
  --include-namespaces applications \
  --storage-location azure-primary

# 2. Wait for backup to complete
velero backup wait dr-drill-$(date +%Y%m)

# 3. Create temporary namespace for restore test
kubectl create namespace dr-drill-test

# 4. Restore to test namespace
velero restore create dr-drill-restore-$(date +%Y%m) \
  --from-backup dr-drill-$(date +%Y%m) \
  --namespace-mappings applications=dr-drill-test \
  --wait

# 5. Verify restored resources
kubectl get all -n dr-drill-test

# 6. Run health checks
./verify-data-integrity.sh --namespace dr-drill-test

# 7. Clean up
kubectl delete namespace dr-drill-test
velero backup delete dr-drill-$(date +%Y%m) --confirm

echo "DR drill completed successfully!"
```

## Compliance and Audit

### Backup Audit Log

Maintain audit log of all backup/restore operations:

```bash
# Generate monthly backup report
velero backup get --output json | \
  jq -r '["Backup","Status","Created","Expiration"],
         (.items[] | [.metadata.name, .status.phase, .status.startTimestamp, .status.expiration]) |
         @csv' > backup-audit-$(date +%Y-%m).csv
```

### Compliance Checklist

- [ ] Daily backups completing successfully
- [ ] Weekly backups retained for 30 days
- [ ] Cross-region backups up to date
- [ ] Backup encryption enabled
- [ ] Access logs reviewed monthly
- [ ] DR drill completed quarterly
- [ ] Backup storage costs reviewed
- [ ] Documentation up to date

## References

- [Main Backup README](./README.md)
- [Velero Documentation](https://velero.io/docs/v1.13/)
- [Azure Disaster Recovery Guide](https://docs.microsoft.com/en-us/azure/site-recovery/)
- [Kubernetes Disaster Recovery Best Practices](https://kubernetes.io/docs/tasks/administer-cluster/disaster-recovery/)
