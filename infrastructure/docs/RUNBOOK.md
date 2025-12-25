# NexusGames Platform Operations Runbook

## Table of Contents

1. [Overview](#overview)
2. [Common Operations](#common-operations)
3. [Deployment Procedures](#deployment-procedures)
4. [Scaling Operations](#scaling-operations)
5. [Database Operations](#database-operations)
6. [Secret Management](#secret-management)
7. [Backup and Restore](#backup-and-restore)
8. [Monitoring and Alerts](#monitoring-and-alerts)
9. [Incident Response](#incident-response)
10. [Maintenance Procedures](#maintenance-procedures)

---

## Overview

This runbook provides step-by-step procedures for common operational tasks on the NexusGames platform. All commands assume you have:

- Azure CLI authenticated: `az login`
- kubectl configured: `az aks get-credentials`
- Appropriate RBAC permissions
- Access to Azure Portal

**Emergency Contacts**:
- On-Call Engineer: PagerDuty auto-escalates
- Platform Team: #ops-emergency (Slack)
- Azure Support: Via Azure Portal (Premier Support)

---

## Common Operations

### 1. Deploy to Staging

**Prerequisites**:
- Code merged to `staging` branch
- CI/CD pipeline passed all tests
- Docker images pushed to ACR

**Procedure**:

```bash
# 1. Verify current deployment
kubectl config use-context nexusgames-staging-aks
kubectl get deployments -n applications

# 2. Check ArgoCD sync status
kubectl get applications -n argocd

# 3. Manual sync if needed (ArgoCD auto-syncs every 3 minutes)
argocd app sync gammatrix-staging --force

# 4. Watch rollout status
kubectl rollout status deployment/gammatrix-core -n applications

# 5. Verify pods are healthy
kubectl get pods -n applications -l app=gammatrix-core

# 6. Check logs for errors
kubectl logs -f deployment/gammatrix-core -n applications --tail=100

# 7. Run smoke tests
curl -X GET https://staging-api.nexusgames.io/api/v1/health
```

**Expected Result**:
- All pods in `Running` state
- Health check returns `200 OK`
- No error logs in last 5 minutes

**Rollback on Failure**:
```bash
# Roll back to previous version
kubectl rollout undo deployment/gammatrix-core -n applications

# Verify rollback
kubectl rollout status deployment/gammatrix-core -n applications
```

**Approval**: Not required for staging

---

### 2. Deploy to Production

**Prerequisites**:
- Successfully deployed to staging for 24+ hours
- Integration tests passed in staging
- Change request approved by CAB
- Deployment window scheduled (Sunday 03:00-05:00 SGT)

**Pre-Deployment Checklist**:
- [ ] Verify all pods healthy in staging
- [ ] Review recent error logs (last 24 hours)
- [ ] Check database backup completed successfully
- [ ] Verify rollback plan documented
- [ ] Notify stakeholders in #production-deploys

**Procedure**:

```bash
# 1. Switch to production context
kubectl config use-context nexusgames-prod-aks

# 2. Create backup of current deployment
kubectl get deployment gammatrix-core -n applications -o yaml > gammatrix-core-backup.yaml

# 3. Verify current state
kubectl get deployments -n applications
kubectl get pods -n applications

# 4. Check ArgoCD sync status
kubectl get application gammatrix-prod -n argocd

# 5. Trigger canary deployment (10% traffic)
kubectl apply -f infrastructure/istio/virtual-services/gammatrix-canary-10.yaml

# 6. Monitor canary metrics for 15 minutes
# - Error rate < 0.1%
# - P95 latency < 200ms
# - No critical alerts

# 7. If canary healthy, increase to 50%
kubectl apply -f infrastructure/istio/virtual-services/gammatrix-canary-50.yaml

# 8. Monitor for 15 minutes

# 9. If healthy, promote to 100%
kubectl apply -f infrastructure/istio/virtual-services/gammatrix-canary-100.yaml

# 10. Verify full deployment
kubectl get pods -n applications -l app=gammatrix-core,version=v2

# 11. Run production smoke tests
./infrastructure/pipelines/scripts/smoke-tests.sh production
```

**Post-Deployment Verification**:

```bash
# Check pod health
kubectl get pods -n applications -l app=gammatrix-core

# Verify all replicas ready
kubectl get deployment gammatrix-core -n applications

# Check error rate
kubectl logs -f deployment/gammatrix-core -n applications | grep ERROR

# Monitor Grafana dashboard
# https://grafana.nexusgames.io/d/production-overview
```

**Approval**: Required (Change Advisory Board)

**Rollback on Failure**:
```bash
# Immediate rollback to previous version
kubectl rollout undo deployment/gammatrix-core -n applications

# Or restore from backup
kubectl apply -f gammatrix-core-backup.yaml

# Revert Istio traffic routing
kubectl apply -f infrastructure/istio/virtual-services/gammatrix-stable.yaml

# Verify rollback
kubectl rollout status deployment/gammatrix-core -n applications
```

---

### 3. Scale Services Manually

**When to Scale**:
- Anticipated traffic spike (marketing campaign, event)
- Black Friday / high-traffic periods
- Performance degradation observed

**Horizontal Scaling** (add more pods):

```bash
# Scale up gammatrix-core to 10 replicas
kubectl scale deployment gammatrix-core --replicas=10 -n applications

# Verify scaling
kubectl get pods -n applications -l app=gammatrix-core

# Watch rollout
kubectl rollout status deployment/gammatrix-core -n applications
```

**Update HPA Limits** (for sustained load):

```bash
# Edit HPA
kubectl edit hpa gammatrix-core-hpa -n applications

# Change maxReplicas value
spec:
  maxReplicas: 30  # Increase from 20 to 30

# Verify HPA updated
kubectl get hpa gammatrix-core-hpa -n applications
```

**Vertical Scaling** (increase pod resources):

```bash
# Edit deployment
kubectl edit deployment gammatrix-core -n applications

# Update resources
spec:
  template:
    spec:
      containers:
      - name: gammatrix-core
        resources:
          requests:
            cpu: 2000m      # Increase from 1000m
            memory: 4Gi     # Increase from 2Gi
          limits:
            cpu: 4000m
            memory: 8Gi

# Apply changes (triggers rolling restart)
kubectl rollout status deployment/gammatrix-core -n applications
```

**Scale Down** (after traffic spike):

```bash
# Scale down to normal levels
kubectl scale deployment gammatrix-core --replicas=3 -n applications

# Or revert HPA changes
kubectl apply -f infrastructure/k8s/base/agents/gammatrix-core-hpa.yaml
```

**Cluster Scaling** (add more nodes):

```bash
# Scale AKS node pool
az aks nodepool scale \
  --resource-group nexusgames-prod-rg \
  --cluster-name nexusgames-prod-aks \
  --name user \
  --node-count 10

# Verify nodes
kubectl get nodes
```

---

### 4. Stop/Start Staging Environment (Cost Savings)

**Stop Staging** (after business hours):

```bash
# Stop AKS cluster (all workloads stopped)
az aks stop \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Verify stopped
az aks show \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --query powerState.code

# Expected output: "Stopped"
```

**Start Staging** (before work hours):

```bash
# Start AKS cluster
az aks start \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Wait for cluster to be ready (3-5 minutes)
az aks show \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --query powerState.code

# Expected output: "Running"

# Verify pods restarted
kubectl get pods -A

# Check service health
kubectl get svc -n applications
```

**Cost Savings**: ~60% reduction during stopped hours

**Recommended Schedule**:
- Stop: Monday-Friday 8:00 PM UTC (after work)
- Start: Monday-Friday 7:00 AM UTC (before work)
- Weekend: Stopped (unless testing required)

**Automation** (Azure Automation Account):

```powershell
# Stop runbook (runs at 8:00 PM UTC Mon-Fri)
az aks stop --resource-group nexusgames-staging-rg --name nexusgames-staging-aks

# Start runbook (runs at 7:00 AM UTC Mon-Fri)
az aks start --resource-group nexusgames-staging-rg --name nexusgames-staging-aks
```

---

### 5. View Logs

**Pod Logs**:

```bash
# Follow logs for a specific pod
kubectl logs -f <pod-name> -n applications

# View logs for all pods of a deployment
kubectl logs -f deployment/gammatrix-core -n applications

# Last 100 lines
kubectl logs deployment/gammatrix-core -n applications --tail=100

# Logs since 1 hour ago
kubectl logs deployment/gammatrix-core -n applications --since=1h

# Filter for errors
kubectl logs deployment/gammatrix-core -n applications | grep ERROR

# Multiple containers in a pod
kubectl logs <pod-name> -c <container-name> -n applications
```

**Application Logs** (Azure Log Analytics):

```bash
# Query via Azure CLI
az monitor log-analytics query \
  --workspace <workspace-id> \
  --analytics-query "
    ContainerLog
    | where TimeGenerated > ago(1h)
    | where ContainerName == 'gammatrix-core'
    | where LogLevel == 'ERROR'
    | project TimeGenerated, Message
  " \
  --output table
```

**KQL Query Examples** (Azure Portal → Log Analytics):

```kusto
// Error logs in last hour
ContainerLog
| where TimeGenerated > ago(1h)
| where ContainerName == "gammatrix-core"
| where LogEntry contains "ERROR"
| project TimeGenerated, LogEntry
| order by TimeGenerated desc

// Top 10 errors
ContainerLog
| where TimeGenerated > ago(24h)
| where LogLevel == "ERROR"
| summarize Count = count() by ErrorMessage = tostring(parse_json(LogEntry).message)
| top 10 by Count desc

// Request latency over time
ContainerLog
| where TimeGenerated > ago(1h)
| where LogEntry contains "request_duration"
| extend duration = toint(parse_json(LogEntry).duration)
| summarize P95 = percentile(duration, 95), P99 = percentile(duration, 99) by bin(TimeGenerated, 5m)
| render timechart
```

**Istio Access Logs**:

```bash
# Ingress gateway logs
kubectl logs -f deployment/istio-ingressgateway -n istio-system

# Envoy sidecar logs
kubectl logs <pod-name> -c istio-proxy -n applications
```

---

### 6. Connect to Database (via Bastion)

**Prerequisites**:
- Azure Bastion deployed
- Database firewall allows Bastion subnet
- PostgreSQL admin credentials from Key Vault

**Procedure**:

```bash
# 1. Get database admin password from Key Vault
az keyvault secret show \
  --vault-name nexusgames-staging-kv \
  --name postgres-admin-password \
  --query value -o tsv

# 2. Connect to Bastion via Azure Portal
# Navigate to: Azure Portal → Bastion → Connect

# 3. From Bastion host, connect to PostgreSQL
psql -h nexusgames-staging-psql.postgres.database.azure.com \
     -U psqladmin \
     -d gammatrix

# 4. Run queries
\l                    # List databases
\c gammatrix          # Connect to database
\dt                   # List tables
SELECT COUNT(*) FROM players;

# 5. Exit
\q
```

**Alternative: Port Forwarding via Jump Host**:

```bash
# 1. SSH to jump host via Bastion (if configured)
az network bastion ssh \
  --name nexusgames-staging-bastion \
  --resource-group nexusgames-staging-rg \
  --target-resource-id <jump-host-vm-id> \
  --auth-type ssh-key \
  --username azureuser \
  --ssh-key ~/.ssh/id_rsa

# 2. From jump host, create SSH tunnel
ssh -L 5432:nexusgames-staging-psql.postgres.database.azure.com:5432 azureuser@jump-host

# 3. From local machine, connect via tunnel
psql -h localhost -p 5432 -U psqladmin -d gammatrix
```

**Read-Only Access** (for developers):

```bash
# Connect to read replica
psql -h nexusgames-staging-psql-replica.postgres.database.azure.com \
     -U psqladmin \
     -d gammatrix

# Grant read-only permissions
GRANT CONNECT ON DATABASE gammatrix TO readonly_user;
GRANT USAGE ON SCHEMA public TO readonly_user;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO readonly_user;
```

**Security Note**: Never expose database publicly. Always use Bastion or VPN.

---

## Deployment Procedures

### ArgoCD Deployment Workflow

**Check Sync Status**:

```bash
# List all applications
argocd app list

# Get application details
argocd app get gammatrix-staging

# Check sync status
argocd app get gammatrix-staging --show-operation
```

**Manual Sync**:

```bash
# Sync application
argocd app sync gammatrix-staging

# Sync with prune (delete removed resources)
argocd app sync gammatrix-staging --prune

# Sync with force (recreate resources)
argocd app sync gammatrix-staging --force
```

**Rollback Deployment**:

```bash
# List deployment history
argocd app history gammatrix-staging

# Rollback to specific revision
argocd app rollback gammatrix-staging <revision-id>
```

**Troubleshoot Sync Issues**:

```bash
# Get sync errors
argocd app get gammatrix-staging --show-operation

# Refresh app (re-fetch from Git)
argocd app get gammatrix-staging --refresh

# Delete and recreate app (last resort)
argocd app delete gammatrix-staging
argocd app create -f infrastructure/argocd/applications/gammatrix-staging.yaml
```

---

### Helm Deployment

**List Helm Releases**:

```bash
# List all releases
helm list -A

# Get release details
helm get values gammatrix-core -n applications

# Get release history
helm history gammatrix-core -n applications
```

**Deploy/Upgrade Release**:

```bash
# Install new release
helm install gammatrix-core infrastructure/helm/nexusgames-service \
  -f infrastructure/helm/services/gammatrix-core-values.yaml \
  -n applications

# Upgrade existing release
helm upgrade gammatrix-core infrastructure/helm/nexusgames-service \
  -f infrastructure/helm/services/gammatrix-core-values.yaml \
  -n applications

# Upgrade with dry-run (verify changes)
helm upgrade gammatrix-core infrastructure/helm/nexusgames-service \
  -f infrastructure/helm/services/gammatrix-core-values.yaml \
  -n applications \
  --dry-run --debug
```

**Rollback Helm Release**:

```bash
# Rollback to previous version
helm rollback gammatrix-core -n applications

# Rollback to specific revision
helm rollback gammatrix-core <revision> -n applications

# Verify rollback
helm history gammatrix-core -n applications
```

---

### Kustomize Deployment

**Build and Preview**:

```bash
# Build manifests for staging
cd infrastructure/k8s/overlays/staging
kustomize build .

# Preview differences
kustomize build . | kubectl diff -f -
```

**Apply Kustomize Overlays**:

```bash
# Apply staging overlay
cd infrastructure/k8s/overlays/staging
kustomize build . | kubectl apply -f -

# Apply production overlay
cd infrastructure/k8s/overlays/production
kustomize build . | kubectl apply -f -
```

---

## Scaling Operations

### Auto-Scaling Metrics

**Check HPA Status**:

```bash
# List all HPAs
kubectl get hpa -A

# Get detailed HPA info
kubectl describe hpa gammatrix-core-hpa -n applications

# Watch HPA in real-time
kubectl get hpa gammatrix-core-hpa -n applications --watch
```

**Adjust HPA Thresholds**:

```bash
# Edit HPA configuration
kubectl edit hpa gammatrix-core-hpa -n applications

# Change target CPU utilization
spec:
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 60  # Lower threshold = scale up earlier
```

**Disable Auto-Scaling** (for maintenance):

```bash
# Delete HPA (keeps current replica count)
kubectl delete hpa gammatrix-core-hpa -n applications

# Re-enable auto-scaling
kubectl apply -f infrastructure/k8s/base/agents/gammatrix-core-hpa.yaml
```

---

### Cluster Node Scaling

**Check Node Status**:

```bash
# List nodes
kubectl get nodes

# Node resource usage
kubectl top nodes

# Node details
kubectl describe node <node-name>
```

**Manual Node Pool Scaling**:

```bash
# Scale user node pool
az aks nodepool scale \
  --resource-group nexusgames-prod-rg \
  --cluster-name nexusgames-prod-aks \
  --name user \
  --node-count 8

# Verify scaling
az aks nodepool show \
  --resource-group nexusgames-prod-rg \
  --cluster-name nexusgames-prod-aks \
  --name user \
  --query count
```

**Cordon/Drain Node** (for maintenance):

```bash
# Cordon node (prevent new pods)
kubectl cordon <node-name>

# Drain node (evict all pods)
kubectl drain <node-name> \
  --ignore-daemonsets \
  --delete-emptydir-data \
  --grace-period=120

# Verify node drained
kubectl get pods -o wide | grep <node-name>

# Uncordon after maintenance
kubectl uncordon <node-name>
```

---

## Database Operations

### Database Backup Verification

**Check Backup Status**:

```bash
# List backups
az postgres flexible-server backup list \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-psql

# Get latest backup details
az postgres flexible-server backup show \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-psql \
  --backup-name <backup-name>
```

**Manual Backup Trigger**:

```bash
# Azure Portal: PostgreSQL → Backup and Restore → Backup Now

# Or via CLI (not directly supported, use pg_dump)
kubectl run postgres-backup --rm -it --restart=Never \
  --image=postgres:15 -- \
  pg_dump -h <db-host> -U psqladmin -d gammatrix > backup.sql
```

---

### Database Performance Tuning

**Check Connection Count**:

```sql
-- Current connections
SELECT count(*) FROM pg_stat_activity;

-- Connections by database
SELECT datname, count(*)
FROM pg_stat_activity
GROUP BY datname
ORDER BY count DESC;

-- Long-running queries
SELECT pid, now() - pg_stat_activity.query_start AS duration, query
FROM pg_stat_activity
WHERE state = 'active'
  AND now() - pg_stat_activity.query_start > interval '5 minutes'
ORDER BY duration DESC;
```

**Kill Long-Running Query**:

```sql
-- Identify query PID
SELECT pid, query FROM pg_stat_activity WHERE state = 'active';

-- Terminate query
SELECT pg_terminate_backend(<pid>);
```

**Check Index Usage**:

```sql
-- Unused indexes
SELECT schemaname, tablename, indexname
FROM pg_stat_user_indexes
WHERE idx_scan = 0
ORDER BY schemaname, tablename;

-- Missing indexes (queries doing sequential scans)
SELECT schemaname, tablename, seq_scan, seq_tup_read, idx_scan
FROM pg_stat_user_tables
WHERE seq_scan > 1000 AND idx_scan = 0
ORDER BY seq_tup_read DESC;
```

---

### Database Migration

**Run Migrations** (via TypeORM):

```bash
# Run pending migrations
kubectl exec -it deployment/gammatrix-core -n applications -- \
  npm run migration:run

# Revert last migration
kubectl exec -it deployment/gammatrix-core -n applications -- \
  npm run migration:revert

# Show migration status
kubectl exec -it deployment/gammatrix-core -n applications -- \
  npm run migration:show
```

**Manual Migration Execution**:

```bash
# Connect to database
psql -h <db-host> -U psqladmin -d gammatrix

# Run migration script
\i migrations/1234567890-add-new-column.sql

# Verify changes
\d+ players
```

---

## Secret Management

### Rotate Secrets

**See**: [SECRET-ROTATION.md](./SECRET-ROTATION.md) for detailed procedures

**Quick Reference**:

```bash
# Update secret in Key Vault
az keyvault secret set \
  --vault-name nexusgames-staging-kv \
  --name jwt-secret \
  --value "<new-secret-value>"

# Restart pods to pick up new secret (via CSI driver)
kubectl rollout restart deployment/gammatrix-core -n applications

# Verify new secret loaded
kubectl exec -it deployment/gammatrix-core -n applications -- \
  env | grep JWT_SECRET
```

---

### Create New Secret

**Add to Key Vault**:

```bash
# Create secret
az keyvault secret set \
  --vault-name nexusgames-staging-kv \
  --name new-api-key \
  --value "<api-key-value>"

# Grant pod access (via workload identity)
az keyvault set-policy \
  --name nexusgames-staging-kv \
  --object-id <pod-identity-object-id> \
  --secret-permissions get list
```

**Update SecretProviderClass**:

```yaml
# Edit SecretProviderClass
kubectl edit secretproviderclass gammatrix-secrets -n applications

# Add new secret
spec:
  parameters:
    objects: |
      array:
        - objectName: new-api-key
          objectType: secret
```

**Restart Pods**:

```bash
kubectl rollout restart deployment/gammatrix-core -n applications
```

---

## Backup and Restore

### Create Manual Backup

**Database Backup**:

```bash
# Create backup via pg_dump
kubectl run postgres-backup --rm -it --restart=Never \
  --image=postgres:15 \
  --env="PGPASSWORD=<password>" -- \
  pg_dump -h <db-host> -U psqladmin -d gammatrix -F c -f /tmp/backup.dump

# Or via Azure CLI
az postgres flexible-server backup create \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-psql \
  --backup-name manual-backup-$(date +%Y%m%d)
```

**Kubernetes Resources Backup** (Velero):

```bash
# Backup entire namespace
velero backup create gammatrix-backup \
  --include-namespaces applications \
  --wait

# Backup specific resources
velero backup create secrets-backup \
  --include-resources secrets,configmaps \
  --include-namespaces applications

# Check backup status
velero backup describe gammatrix-backup
```

---

### Restore from Backup

**Restore Database**:

```bash
# Via pg_restore
kubectl run postgres-restore --rm -it --restart=Never \
  --image=postgres:15 \
  --env="PGPASSWORD=<password>" -- \
  pg_restore -h <db-host> -U psqladmin -d gammatrix -F c /tmp/backup.dump

# Via Azure Point-in-Time Restore
az postgres flexible-server restore \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-psql-restored \
  --source-server nexusgames-staging-psql \
  --restore-time "2024-01-15T10:30:00Z"
```

**Restore Kubernetes Resources**:

```bash
# Restore from Velero backup
velero restore create --from-backup gammatrix-backup

# Check restore status
velero restore describe <restore-name>
```

**See**: [DISASTER-RECOVERY.md](./DISASTER-RECOVERY.md) for full DR procedures

---

## Monitoring and Alerts

### Check System Health

**Cluster Health**:

```bash
# Component status
kubectl get componentstatuses

# Node status
kubectl get nodes

# Pod status across all namespaces
kubectl get pods -A | grep -v Running

# Events (last 1 hour)
kubectl get events -A --sort-by='.lastTimestamp' | tail -20
```

**Application Health**:

```bash
# Check health endpoints
curl https://staging-api.nexusgames.io/api/v1/health

# Check individual service health
kubectl port-forward svc/gammatrix-core 8001:8001 -n applications
curl http://localhost:8001/api/v1/health
```

---

### View Metrics

**Prometheus Queries**:

```bash
# Port forward to Prometheus
kubectl port-forward svc/prometheus-server 9090:9090 -n monitoring

# Access UI at http://localhost:9090

# Sample queries:
# - Request rate: rate(http_requests_total[5m])
# - Error rate: rate(http_requests_total{status=~"5.."}[5m])
# - P95 latency: histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))
```

**Grafana Dashboards**:

```bash
# Port forward to Grafana
kubectl port-forward svc/grafana 3000:3000 -n monitoring

# Access UI at http://localhost:3000
# Default credentials: admin/admin (change on first login)
```

---

### Acknowledge Alerts

**PagerDuty**:

1. Receive alert via PagerDuty (SMS/call)
2. Log in to PagerDuty web/mobile app
3. Acknowledge incident
4. Investigate root cause
5. Resolve issue
6. Mark incident as resolved
7. Document post-mortem

**Slack Alerts**:

1. Alert posted to #ops-alerts
2. React with 👀 to acknowledge
3. Investigate and resolve
4. Reply in thread with resolution details

---

## Incident Response

### Severity Definitions

| Severity | Definition | Response Time | Example |
|----------|------------|---------------|---------|
| **P0 - Critical** | Platform down, revenue impacting | 15 minutes | Database unavailable, all APIs returning 500 |
| **P1 - High** | Major feature broken | 1 hour | Payment processing failing, login broken |
| **P2 - Medium** | Minor feature degraded | 4 hours | Slow response times, bonus allocation delayed |
| **P3 - Low** | Cosmetic issue, no user impact | 24 hours | Log noise, non-critical monitoring gaps |

---

### Incident Response Workflow

**1. Detection**:
- Alert triggered (PagerDuty, Slack, Azure Monitor)
- User report (#support channel)
- Manual discovery

**2. Triage** (5 minutes):
```bash
# Quick health check
kubectl get pods -A | grep -v Running
kubectl top nodes
kubectl get events -A --sort-by='.lastTimestamp' | tail -20

# Check Grafana for anomalies
# Check error logs
kubectl logs deployment/gammatrix-core -n applications --tail=100 | grep ERROR
```

**3. Escalation**:
- P0: Page on-call + escalate to team lead immediately
- P1: Page on-call, notify team in #ops-emergency
- P2: Create ticket, assign to on-call
- P3: Create ticket, handle during business hours

**4. Communication**:
```
# Slack template for #ops-emergency
🚨 Incident: [Brief description]
Severity: P0/P1/P2/P3
Status: Investigating / Mitigating / Resolved
Impact: [User-facing impact]
ETA: [Expected resolution time]
On-call: @engineer-name
Incident Channel: #incident-YYYYMMDD-description
```

**5. Mitigation**:
- Follow runbook procedures
- Document all commands executed
- Update incident channel with progress

**6. Resolution**:
- Verify issue resolved
- Update status page
- Notify stakeholders
- Mark PagerDuty incident resolved

**7. Post-Mortem** (P0/P1 only):
- Schedule post-mortem meeting (within 48 hours)
- Document timeline, root cause, action items
- Publish to #ops-postmortems

---

### Common Incident Scenarios

**Scenario 1: Pod CrashLoopBackOff**

```bash
# 1. Check pod status
kubectl get pods -n applications | grep CrashLoop

# 2. Get pod logs
kubectl logs <pod-name> -n applications --previous

# 3. Describe pod for events
kubectl describe pod <pod-name> -n applications

# 4. Common causes:
#    - Missing secret/config
#    - Database connection failure
#    - OOM (Out of Memory)
#    - Liveness probe failure

# 5. Fix and redeploy
kubectl rollout restart deployment/<deployment-name> -n applications
```

**Scenario 2: High Latency**

```bash
# 1. Check pod resource usage
kubectl top pods -n applications

# 2. Check node resource usage
kubectl top nodes

# 3. Check database performance
# (see Database Operations section)

# 4. Scale horizontally if needed
kubectl scale deployment/gammatrix-core --replicas=10 -n applications

# 5. Check Istio service mesh issues
kubectl logs deployment/istio-ingressgateway -n istio-system
```

**Scenario 3: Database Connection Failures**

```bash
# 1. Check connection count
psql -h <db-host> -U psqladmin -d gammatrix -c "SELECT count(*) FROM pg_stat_activity;"

# 2. Check if database is reachable
kubectl run test-db --rm -it --restart=Never \
  --image=postgres:15 -- \
  psql -h <db-host> -U psqladmin -d gammatrix -c "SELECT 1;"

# 3. Check network policy
kubectl describe networkpolicy -n applications

# 4. Check PgBouncer logs
kubectl logs deployment/gammatrix-core -c pgbouncer -n applications

# 5. Restart PgBouncer or increase pool size
```

---

## Maintenance Procedures

### Kubernetes Version Upgrade

**Prerequisites**:
- Review [AKS release notes](https://github.com/Azure/AKS/releases)
- Test in staging first
- Schedule maintenance window

**Procedure**:

```bash
# 1. Check available upgrades
az aks get-upgrades \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# 2. Upgrade control plane
az aks upgrade \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --kubernetes-version 1.29.0 \
  --control-plane-only

# 3. Upgrade node pools (one at a time)
az aks nodepool upgrade \
  --resource-group nexusgames-staging-rg \
  --cluster-name nexusgames-staging-aks \
  --name system \
  --kubernetes-version 1.29.0

az aks nodepool upgrade \
  --resource-group nexusgames-staging-rg \
  --cluster-name nexusgames-staging-aks \
  --name user \
  --kubernetes-version 1.29.0

# 4. Verify upgrade
kubectl get nodes
kubectl get pods -A
```

---

### Certificate Renewal

**Let's Encrypt Certificates** (cert-manager auto-renews):

```bash
# Check certificate expiry
kubectl get certificate -A

# Check cert-manager logs
kubectl logs deployment/cert-manager -n cert-manager

# Force renewal (if needed)
kubectl delete certificate <cert-name> -n <namespace>
# cert-manager will recreate automatically
```

**Azure Service Certificates** (auto-managed by Azure):
- No manual action required
- Azure rotates certificates automatically

---

### Terraform State Maintenance

**Lock State** (before manual changes):

```bash
cd infrastructure/terraform/environments/staging
terraform init
terraform state lock
```

**Unlock State** (if locked due to crash):

```bash
# Get lock ID from error message
terraform force-unlock <lock-id>
```

**Backup State**:

```bash
# State is backed up automatically to Azure Storage
# Manual backup:
terraform state pull > terraform.tfstate.backup
```

---

## Appendix

### Useful Aliases

```bash
# Add to ~/.bashrc or ~/.zshrc

# kubectl aliases
alias k='kubectl'
alias kgp='kubectl get pods'
alias kgs='kubectl get svc'
alias kgd='kubectl get deployments'
alias kga='kubectl get all'
alias kdp='kubectl describe pod'
alias kl='kubectl logs -f'
alias kx='kubectl exec -it'

# Context switching
alias kc='kubectl config use-context'
alias kc-staging='kubectl config use-context nexusgames-staging-aks'
alias kc-prod='kubectl config use-context nexusgames-prod-aks'

# Namespace switching
alias kn='kubectl config set-context --current --namespace'
```

---

### Emergency Contacts

| Role | Contact | Escalation |
|------|---------|------------|
| On-Call Engineer | PagerDuty | Automatic |
| Platform Team Lead | @john.doe (Slack) | P0/P1 only |
| Engineering Manager | @jane.smith (Slack) | P0 only |
| Azure Support | Azure Portal | P0 only |
| Security Team | security@nexusgames.io | Security incidents |

---

### Related Documentation

- [Architecture Documentation](./ARCHITECTURE.md)
- [Troubleshooting Guide](./TROUBLESHOOTING.md)
- [Secret Rotation Procedures](./SECRET-ROTATION.md)
- [Disaster Recovery Plan](./DISASTER-RECOVERY.md)
- [Cost Optimization Strategies](./COST-OPTIMIZATION.md)

---

**Document Version**: 1.0
**Last Updated**: 2025-12-18
**Maintained By**: NexusGames Platform Team
**Review Cycle**: Monthly
