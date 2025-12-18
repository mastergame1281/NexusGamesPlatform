# Velero Backup and Disaster Recovery

Complete Velero backup configuration for NexusGames iGaming platform with Azure Blob Storage integration.

## Overview

This configuration provides automated backup and disaster recovery capabilities for Kubernetes resources and persistent volumes using Velero with Azure integration.

## Components

### Velero Installation
- **Location**: `velero-install.yaml`
- Velero server deployment with Azure plugin
- Node-agent DaemonSet for volume backups
- Service for metrics monitoring
- Azure credentials management

### Backup Storage Locations
- **Primary**: `backup-locations/azure-blob.yaml` - Main Azure Blob Storage
- **Secondary**: `backup-locations/cross-region.yaml` - Cross-region DR storage

### Backup Schedules

#### Daily Backup
- **Schedule**: 2 AM UTC daily
- **Namespaces**: applications, gateway, monitoring, kafka, redis, postgres
- **Retention**: 7 days
- **Features**: Volume snapshots, application hooks

#### Weekly Full Backup
- **Schedule**: 1 AM UTC every Sunday
- **Scope**: All namespaces (full cluster)
- **Retention**: 30 days
- **Features**: Cluster resources, database hooks, cross-region replication

#### Hourly Critical Backup
- **Schedule**: Every hour at minute 30
- **Scope**: Critical services only
- **Retention**: 24 hours
- **Purpose**: Minimal data loss for critical workloads

#### Pre-Deploy Backup
- **Trigger**: Manual or CI/CD pipeline
- **Scope**: Application namespaces
- **Retention**: 48 hours
- **Purpose**: Fast rollback capability

### Restore Templates

#### Full Cluster Restore
```bash
kubectl apply -f restore-templates/full-cluster-restore.yaml
```
Restores entire cluster from backup including all namespaces and cluster resources.

#### Namespace Restore
```bash
kubectl apply -f restore-templates/namespace-restore.yaml
```
Restores specific namespace with all resources.

#### PVC-Only Restore
```bash
kubectl apply -f restore-templates/pvc-restore.yaml
```
Restores only persistent volumes and data.

## Installation

### Prerequisites
- Kubernetes cluster (AKS, EKS, GKE, or self-managed)
- Azure Subscription with Storage Account
- kubectl and kustomize installed
- Azure CLI (for credential setup)

### Step 1: Create Azure Resources

```bash
# Set variables
RESOURCE_GROUP="nexusgames-prod-rg"
STORAGE_ACCOUNT="nexusgamesbackups"
LOCATION="eastus"
CONTAINER_NAME="velero-backups"

# Create resource group
az group create --name $RESOURCE_GROUP --location $LOCATION

# Create storage account
az storage account create \
  --name $STORAGE_ACCOUNT \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION \
  --sku Standard_GRS \
  --encryption-services blob \
  --https-only true \
  --min-tls-version TLS1_2

# Create blob container
az storage container create \
  --name $CONTAINER_NAME \
  --account-name $STORAGE_ACCOUNT

# Create service principal for Velero
az ad sp create-for-rbac --name "velero-sp" --role Contributor \
  --scopes /subscriptions/{subscription-id}/resourceGroups/$RESOURCE_GROUP
```

### Step 2: Configure Azure Credentials

Update `azure-credentials.env` with actual values:

```bash
AZURE_SUBSCRIPTION_ID=<your-subscription-id>
AZURE_TENANT_ID=<your-tenant-id>
AZURE_CLIENT_ID=<service-principal-client-id>
AZURE_CLIENT_SECRET=<service-principal-secret>
AZURE_RESOURCE_GROUP=nexusgames-prod-rg
AZURE_CLOUD_NAME=AzurePublicCloud
```

### Step 3: Deploy Velero

```bash
# Apply with kustomize
kubectl apply -k infrastructure/k8s/base/backup/

# Verify deployment
kubectl get pods -n velero
kubectl get backupstoragelocation -n velero
kubectl get volumesnapshotlocation -n velero
```

### Step 4: Install Velero CLI (Optional)

```bash
# macOS
brew install velero

# Linux
wget https://github.com/vmware-tanzu/velero/releases/download/v1.13.0/velero-v1.13.0-linux-amd64.tar.gz
tar -xvf velero-v1.13.0-linux-amd64.tar.gz
sudo mv velero-v1.13.0-linux-amd64/velero /usr/local/bin/

# Windows
choco install velero
```

## Usage

### Manual Backup

```bash
# Backup specific namespace
velero backup create manual-backup \
  --include-namespaces applications \
  --storage-location azure-primary \
  --ttl 24h

# Backup with label selector
velero backup create critical-backup \
  --selector nexusgames.io/backup-priority=critical \
  --storage-location azure-primary

# Full cluster backup
velero backup create full-cluster-backup \
  --include-cluster-resources=true \
  --storage-location azure-primary \
  --ttl 720h
```

### Trigger Pre-Deploy Backup

```bash
# Unpause the schedule
kubectl patch schedule pre-deploy-backup -n velero \
  --type merge -p '{"spec":{"paused":false}}'

# Wait for backup to complete
velero backup wait pre-deploy-backup-$(date +%Y%m%d%H%M%S)

# Pause again
kubectl patch schedule pre-deploy-backup -n velero \
  --type merge -p '{"spec":{"paused":true}}'
```

### List Backups

```bash
# List all backups
velero backup get

# Get backup details
velero backup describe <backup-name>

# Check backup logs
velero backup logs <backup-name>
```

### Restore Operations

#### Full Cluster Restore

```bash
# List available backups
velero backup get

# Restore from specific backup
velero restore create full-restore \
  --from-backup weekly-full-backup-20250101010000

# Monitor restore progress
velero restore get
velero restore describe full-restore
velero restore logs full-restore
```

#### Namespace Restore

```bash
# Restore specific namespace
velero restore create app-restore \
  --from-backup daily-backup-20250118020000 \
  --include-namespaces applications

# Restore with label selector
velero restore create gateway-restore \
  --from-backup daily-backup-20250118020000 \
  --selector app.kubernetes.io/name=api-gateway
```

#### PVC Restore

```bash
# Restore only PVCs
velero restore create pvc-restore \
  --from-backup daily-backup-20250118020000 \
  --include-resources persistentvolumeclaims,persistentvolumes \
  --include-namespaces postgres
```

### Disaster Recovery Scenario

```bash
# 1. List backups from secondary region
velero backup get --storage-location azure-secondary

# 2. Restore from cross-region backup
velero restore create dr-restore \
  --from-backup weekly-cross-region-backup-20250101030000 \
  --wait

# 3. Verify restored resources
kubectl get all -A

# 4. Check application health
kubectl get pods -n applications
kubectl get svc -n gateway
```

## Monitoring

### Check Backup Status

```bash
# Check scheduled backups
kubectl get schedule -n velero

# Check backup storage locations
kubectl get backupstoragelocation -n velero

# View backup metrics
kubectl port-forward -n velero svc/velero 8085:8085
# Visit http://localhost:8085/metrics
```

### Prometheus Metrics

Velero exposes metrics on port 8085:
- `velero_backup_total` - Total number of backups
- `velero_backup_success_total` - Successful backups
- `velero_backup_failure_total` - Failed backups
- `velero_backup_duration_seconds` - Backup duration
- `velero_restore_total` - Total restores
- `velero_restore_success_total` - Successful restores

### Grafana Dashboard

Import Velero dashboard (ID: 11055) from Grafana.com

## Backup Hooks

### PostgreSQL Backup Hook

Automatically runs `pg_dump` before backup:

```yaml
pre:
  - exec:
      command:
        - /bin/bash
        - -c
        - pg_dump -U postgres -d nexusgames > /tmp/backup.sql
      container: postgresql
      timeout: 5m
      onError: Fail
```

### Redis Backup Hook

Triggers Redis BGSAVE before backup:

```yaml
pre:
  - exec:
      command:
        - /bin/sh
        - -c
        - redis-cli BGSAVE && sleep 5
      container: redis
      timeout: 2m
      onError: Continue
```

## Retention Policies

| Backup Type | Schedule | Retention | Purpose |
|-------------|----------|-----------|---------|
| Hourly Critical | Every hour | 24 hours | Minimal data loss |
| Daily | 2 AM daily | 7 days | Regular recovery |
| Weekly Full | Sunday 1 AM | 30 days | Long-term recovery |
| Cross-Region | Sunday 3 AM | 30 days | Disaster recovery |
| Pre-Deploy | Manual | 48 hours | Fast rollback |

## Recovery Time Objectives (RTO)

| Scenario | RTO Target | Backup Source |
|----------|------------|---------------|
| Single pod failure | < 5 minutes | N/A (self-healing) |
| Single namespace | < 15 minutes | Daily backup |
| Full application tier | < 30 minutes | Daily backup |
| Full cluster | < 2 hours | Weekly backup |
| Cross-region DR | < 4 hours | Cross-region backup |

## Recovery Point Objectives (RPO)

| Data Type | RPO Target | Backup Frequency |
|-----------|------------|------------------|
| Critical services | 1 hour | Hourly backup |
| Application data | 24 hours | Daily backup |
| Configuration | 7 days | Weekly backup |
| Full cluster | 7 days | Weekly backup |

## Best Practices

### 1. Test Restores Regularly

```bash
# Monthly restore test
velero restore create test-restore-$(date +%Y%m) \
  --from-backup weekly-full-backup-latest \
  --namespace-mappings applications=applications-test

# Verify restored resources
kubectl get all -n applications-test

# Cleanup test namespace
kubectl delete namespace applications-test
```

### 2. Monitor Backup Health

```bash
# Check for failed backups
velero backup get | grep -i failed

# Check backup logs
velero backup logs <failed-backup-name>

# Describe backup for details
velero backup describe <backup-name> --details
```

### 3. Validate Backup Storage

```bash
# Check storage location status
kubectl get backupstoragelocation -n velero -o yaml

# Test connectivity to Azure storage
az storage container list --account-name nexusgamesbackups
```

### 4. Automate Pre-Deploy Backups

Add to CI/CD pipeline:

```yaml
# GitLab CI example
before_deploy:
  script:
    - velero backup create pre-deploy-$(CI_COMMIT_SHORT_SHA) \
        --include-namespaces applications,gateway \
        --wait
```

### 5. Use Labels for Selective Backup

```yaml
# Label critical resources
kubectl label deployment casino-engine \
  nexusgames.io/backup-priority=critical

# Label for exclusion
kubectl label configmap temp-config \
  nexusgames.io/backup-exclude=true
```

## Troubleshooting

### Backup Failures

```bash
# Check Velero pod logs
kubectl logs -n velero deployment/velero

# Check node-agent logs
kubectl logs -n velero daemonset/node-agent

# Verify Azure credentials
kubectl get secret azure-credentials -n velero -o yaml

# Test Azure connectivity
kubectl run -it --rm test-azure --image=mcr.microsoft.com/azure-cli \
  --restart=Never -- az storage account list
```

### Restore Issues

```bash
# Check restore status
velero restore describe <restore-name> --details

# View restore warnings
velero restore logs <restore-name> | grep -i warn

# Check for partial failures
kubectl get restore <restore-name> -n velero -o yaml
```

### Volume Snapshot Issues

```bash
# Check snapshot status
kubectl get volumesnapshot -A

# Verify snapshot classes
kubectl get volumesnapshotclass

# Check CSI driver
kubectl get csidrivers
```

## Security Considerations

### 1. Encrypt Backups at Rest

Azure Storage encryption is enabled by default. For additional security:

```bash
# Enable customer-managed keys
az storage account update \
  --name nexusgamesbackups \
  --resource-group nexusgames-prod-rg \
  --encryption-key-source Microsoft.Keyvault \
  --encryption-key-vault https://nexusgames-kv.vault.azure.net/ \
  --encryption-key-name velero-backup-key
```

### 2. Restrict Access with RBAC

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: velero-restore-operator
  namespace: applications
rules:
  - apiGroups: ["velero.io"]
    resources: ["restores"]
    verbs: ["create", "get", "list"]
```

### 3. Enable Azure Private Endpoint

```bash
# Create private endpoint for storage account
az network private-endpoint create \
  --name velero-storage-pe \
  --resource-group nexusgames-prod-rg \
  --vnet-name nexusgames-vnet \
  --subnet private-endpoints \
  --private-connection-resource-id /subscriptions/{sub-id}/resourceGroups/nexusgames-prod-rg/providers/Microsoft.Storage/storageAccounts/nexusgamesbackups \
  --connection-name velero-storage-connection \
  --group-id blob
```

### 4. Audit Backup Operations

```bash
# Enable Azure diagnostic logs
az monitor diagnostic-settings create \
  --name velero-backup-audit \
  --resource /subscriptions/{sub-id}/resourceGroups/nexusgames-prod-rg/providers/Microsoft.Storage/storageAccounts/nexusgamesbackups \
  --logs '[{"category":"StorageRead","enabled":true},{"category":"StorageWrite","enabled":true}]' \
  --workspace /subscriptions/{sub-id}/resourceGroups/nexusgames-prod-rg/providers/Microsoft.OperationalInsights/workspaces/nexusgames-logs
```

## Cost Optimization

### Storage Tiering

```bash
# Configure lifecycle management for old backups
az storage account management-policy create \
  --account-name nexusgamesbackups \
  --policy @lifecycle-policy.json
```

lifecycle-policy.json:
```json
{
  "rules": [
    {
      "enabled": true,
      "name": "move-old-backups-to-cool",
      "type": "Lifecycle",
      "definition": {
        "actions": {
          "baseBlob": {
            "tierToCool": {
              "daysAfterModificationGreaterThan": 30
            },
            "tierToArchive": {
              "daysAfterModificationGreaterThan": 90
            },
            "delete": {
              "daysAfterModificationGreaterThan": 365
            }
          }
        },
        "filters": {
          "blobTypes": ["blockBlob"],
          "prefixMatch": ["velero-backups/"]
        }
      }
    }
  ]
}
```

## Integration with GitOps

### ArgoCD Integration

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: velero-backup
  namespace: argocd
spec:
  project: platform
  source:
    repoURL: https://github.com/nexusgames/platform
    targetRevision: main
    path: infrastructure/k8s/base/backup
  destination:
    server: https://kubernetes.default.svc
    namespace: velero
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
```

## References

- [Velero Documentation](https://velero.io/docs/v1.13/)
- [Azure Blob Storage Plugin](https://github.com/vmware-tanzu/velero-plugin-for-microsoft-azure)
- [Velero Best Practices](https://velero.io/docs/v1.13/best-practices/)
- [Disaster Recovery Planning](https://velero.io/docs/v1.13/disaster-case/)

## Support

For issues or questions:
- Platform Ops: platform-ops@nexusgames.com
- Documentation: https://docs.nexusgames.io/backup
- Slack: #platform-ops
