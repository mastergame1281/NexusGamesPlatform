# Velero Backup - Quick Start Guide

Get started with Velero backup for NexusGames platform in minutes.

## Prerequisites

- Kubernetes cluster running (AKS, EKS, GKE, or self-managed)
- Azure subscription with permissions to create resources
- kubectl installed and configured
- Azure CLI installed (`az`)
- Velero CLI installed (optional but recommended)

## Installation Steps

### 1. Automated Setup (Recommended)

Run the automated setup script:

```bash
cd infrastructure/k8s/base/backup/scripts
./setup-velero.sh
```

This script will:
- Create Azure Storage Account and containers
- Create DR storage in secondary region
- Create service principal for Velero
- Deploy Velero to Kubernetes
- Configure backup schedules
- Run a test backup

### 2. Manual Setup

If you prefer manual setup or need to customize:

#### Step 2.1: Create Azure Resources

```bash
# Set your variables
RESOURCE_GROUP="nexusgames-prod-rg"
STORAGE_ACCOUNT="nexusgamesbackups"
LOCATION="eastus"

# Create resource group
az group create --name $RESOURCE_GROUP --location $LOCATION

# Create storage account
az storage account create \
  --name $STORAGE_ACCOUNT \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION \
  --sku Standard_GRS \
  --encryption-services blob \
  --https-only true

# Create container
az storage container create \
  --name velero-backups \
  --account-name $STORAGE_ACCOUNT
```

#### Step 2.2: Create Service Principal

```bash
SUBSCRIPTION_ID=$(az account show --query id -o tsv)

az ad sp create-for-rbac \
  --name "velero-sp" \
  --role Contributor \
  --scopes /subscriptions/$SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP
```

Copy the output and update `azure-credentials.env`.

#### Step 2.3: Deploy to Kubernetes

```bash
# Update azure-credentials.env with your values
vim azure-credentials.env

# Deploy Velero
kubectl apply -k infrastructure/k8s/base/backup/
```

## Verify Installation

```bash
# Check Velero pods
kubectl get pods -n velero

# Check backup schedules
kubectl get schedule -n velero

# Check storage locations
kubectl get backupstoragelocation -n velero

# Run verification script
./scripts/verify-backups.sh
```

## First Backup

### Manual Backup

```bash
# Backup a specific namespace
velero backup create my-first-backup \
  --include-namespaces applications \
  --storage-location azure-primary

# Check backup status
velero backup get
velero backup describe my-first-backup
```

### Wait for Scheduled Backup

Scheduled backups run automatically:
- **Daily**: 2 AM UTC (applications, gateway, monitoring)
- **Weekly**: Sunday 1 AM UTC (full cluster)
- **Hourly**: Every hour (critical services only)

## First Restore

### Restore a Namespace

```bash
# List available backups
velero backup get

# Restore from backup
velero restore create my-restore \
  --from-backup daily-backup-20250118020000 \
  --include-namespaces applications

# Monitor restore
velero restore get
velero restore describe my-restore
```

### Restore Templates

Use pre-configured restore templates:

```bash
# Full cluster restore
kubectl apply -f restore-templates/full-cluster-restore.yaml
# Edit to specify backup name

# Namespace restore
kubectl apply -f restore-templates/namespace-restore.yaml

# PVC-only restore
kubectl apply -f restore-templates/pvc-restore.yaml
```

## Common Commands

### Backup Operations

```bash
# List all backups
velero backup get

# Describe backup
velero backup describe <backup-name> --details

# View backup logs
velero backup logs <backup-name>

# Delete backup
velero backup delete <backup-name>

# Create on-demand backup
velero backup create <name> --include-namespaces <namespace>
```

### Restore Operations

```bash
# List all restores
velero restore get

# Describe restore
velero restore describe <restore-name> --details

# View restore logs
velero restore logs <restore-name>

# Delete restore
velero restore delete <restore-name>
```

### Schedule Management

```bash
# List schedules
kubectl get schedule -n velero

# Pause schedule
kubectl patch schedule daily-backup -n velero \
  --type merge -p '{"spec":{"paused":true}}'

# Resume schedule
kubectl patch schedule daily-backup -n velero \
  --type merge -p '{"spec":{"paused":false}}'

# Describe schedule
kubectl describe schedule daily-backup -n velero
```

### Storage Locations

```bash
# List storage locations
velero backup-location get

# Check location status
kubectl get backupstoragelocation -n velero -o yaml

# Set default storage location
kubectl patch backupstoragelocation azure-primary -n velero \
  --type merge -p '{"spec":{"default":true}}'
```

## Monitoring

### Check Backup Health

```bash
# Run verification script
./scripts/verify-backups.sh

# Check failed backups
kubectl get backup -n velero | grep Failed

# View Velero logs
kubectl logs -n velero deployment/velero
```

### Prometheus Metrics

Velero exposes metrics on port 8085:

```bash
# Port forward to access metrics
kubectl port-forward -n velero svc/velero 8085:8085

# Access metrics at http://localhost:8085/metrics
curl http://localhost:8085/metrics
```

### Grafana Dashboard

Import Velero dashboard from Grafana.com:
- Dashboard ID: 11055

## Troubleshooting

### Backup Fails

```bash
# Check Velero logs
kubectl logs -n velero deployment/velero --tail=100

# Check backup status
velero backup describe <backup-name> --details

# Verify storage location
kubectl get backupstoragelocation -n velero
```

### Restore Issues

```bash
# Check restore status
velero restore describe <restore-name> --details

# View restore warnings
velero restore logs <restore-name> | grep -i warn

# Check pod events
kubectl get events -n <namespace> --sort-by='.lastTimestamp'
```

### Azure Connection Issues

```bash
# Verify credentials
kubectl get secret azure-credentials -n velero -o yaml

# Test Azure connectivity
az storage account list --resource-group nexusgames-prod-rg

# Check service principal permissions
az role assignment list --assignee <client-id>
```

## Best Practices

### 1. Test Restores Regularly

```bash
# Monthly restore test
velero restore create test-$(date +%Y%m) \
  --from-backup weekly-full-backup-latest \
  --namespace-mappings applications=test-restore

# Verify and cleanup
kubectl get all -n test-restore
kubectl delete namespace test-restore
```

### 2. Monitor Backup Success Rate

```bash
# Check backup statistics
kubectl get backup -n velero -o json | \
  jq -r '.items | group_by(.status.phase) | .[] | {phase: .[0].status.phase, count: length}'
```

### 3. Label Critical Resources

```bash
# Label for hourly critical backup
kubectl label deployment casino-engine \
  nexusgames.io/backup-priority=critical

# Label to exclude from backup
kubectl label configmap temp-data \
  nexusgames.io/backup-exclude=true
```

### 4. Configure Retention

Adjust TTL in schedules:
- Daily: 7 days (168h)
- Weekly: 30 days (720h)
- Pre-deploy: 48 hours (48h)

### 5. Use Pre-Deploy Backups

Trigger before production deployments:

```bash
# In CI/CD pipeline
velero backup create pre-deploy-$(git rev-parse --short HEAD) \
  --include-namespaces applications,gateway \
  --ttl 48h \
  --wait
```

## Next Steps

1. Review full documentation: [README.md](./README.md)
2. Study disaster recovery procedures: [DISASTER-RECOVERY.md](./DISASTER-RECOVERY.md)
3. Schedule quarterly DR drills
4. Integrate with monitoring and alerting
5. Document your restore procedures
6. Train team on backup/restore operations

## Support Resources

- **Documentation**: [Velero Official Docs](https://velero.io/docs/v1.13/)
- **Community**: [Velero Slack](https://kubernetes.slack.com/messages/velero)
- **Issues**: [GitHub Issues](https://github.com/vmware-tanzu/velero/issues)
- **Platform Ops**: platform-ops@nexusgames.com

## Quick Reference Card

| Task | Command |
|------|---------|
| Create backup | `velero backup create <name> --include-namespaces <ns>` |
| List backups | `velero backup get` |
| Restore backup | `velero restore create --from-backup <name>` |
| Check status | `velero backup/restore get` |
| View logs | `velero backup/restore logs <name>` |
| Pause schedule | `kubectl patch schedule <name> -n velero -p '{"spec":{"paused":true}}'` |
| Check health | `./scripts/verify-backups.sh` |

---

**Ready to get started?** Run `./scripts/setup-velero.sh` to begin!
