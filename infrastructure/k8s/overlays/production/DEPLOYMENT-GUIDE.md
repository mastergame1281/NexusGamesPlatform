# Production Deployment Guide

Complete guide for deploying NexusGames Platform to production Kubernetes environment.

## Quick Start

```bash
# 1. Validate configuration
./validate.sh

# 2. Deploy to production
./deploy.sh
```

## Prerequisites Checklist

### Azure Resources

- [ ] AKS production cluster (v1.27+) with 3+ availability zones
- [ ] Azure Key Vault (HSM-backed) created: `nexusgames-prod-kv`
- [ ] Azure Container Registry: `nexusgamesprod.azurecr.io`
- [ ] Azure Workload Identity configured
- [ ] Virtual Network with network security groups
- [ ] Azure Database for PostgreSQL (production tier)
- [ ] Azure Monitor and Log Analytics workspace

### Kubernetes Cluster Setup

- [ ] External Secrets Operator installed
- [ ] Metrics Server installed
- [ ] Cert-Manager installed (for TLS)
- [ ] Network policy enforcement enabled
- [ ] Pod Security Standards configured (Restricted)
- [ ] Velero installed (backup/restore)
- [ ] Prometheus Operator (optional, for metrics)

### Access and Permissions

- [ ] kubectl configured with production cluster context
- [ ] Azure CLI authenticated
- [ ] RBAC permissions for deployment
- [ ] ACR pull secrets configured
- [ ] Workload Identity permissions to Key Vault

## Configuration Steps

### 1. Azure Key Vault Setup

Create Key Vault and populate secrets:

```bash
# Create Key Vault with HSM
az keyvault create \
  --name nexusgames-prod-kv \
  --resource-group nexusgames-production-rg \
  --location eastus2 \
  --enable-purge-protection true \
  --enable-soft-delete true \
  --retention-days 90 \
  --sku premium

# Enable diagnostic logging
az monitor diagnostic-settings create \
  --name keyvault-diagnostics \
  --resource $(az keyvault show --name nexusgames-prod-kv --query id -o tsv) \
  --logs '[{"category":"AuditEvent","enabled":true}]' \
  --workspace $(az monitor log-analytics workspace show --name nexusgames-logs --resource-group nexusgames-production-rg --query id -o tsv)
```

### 2. Populate Secrets

#### Database Credentials

```bash
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name production-postgres-credentials \
  --value '{
    "username": "nexusgames_prod",
    "password": "STRONG_PASSWORD_HERE",
    "host": "nexusgames-prod-db.postgres.database.azure.com",
    "port": "5432",
    "database": "nexusgames_production"
  }'
```

#### JWT Keys

```bash
# Generate RSA key pair
openssl genrsa -out private.pem 4096
openssl rsa -in private.pem -pubout -out public.pem

# Store in Key Vault
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name production-jwt-signing-keys \
  --value "{
    \"privateKey\": \"$(cat private.pem | base64 -w 0)\",
    \"publicKey\": \"$(cat public.pem | base64 -w 0)\"
  }"

# Clean up local keys
rm private.pem public.pem
```

#### Money Matrix Encryption Keys (PCI DSS)

```bash
# Generate encryption keys (use HSM in production)
MASTER_KEY=$(openssl rand -base64 32)
DATA_KEY=$(openssl rand -base64 32)
KEK=$(openssl rand -base64 32)

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name production-money-matrix-encryption-keys \
  --value "{
    \"masterKey\": \"$MASTER_KEY\",
    \"dataEncryptionKey\": \"$DATA_KEY\",
    \"keyEncryptionKey\": \"$KEK\"
  }"
```

#### TLS Certificates

```bash
# Assuming you have cert.pem and key.pem from your CA
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name production-nexusgames-xyz-tls \
  --value "{
    \"tlsCert\": \"$(cat cert.pem | base64 -w 0)\",
    \"tlsKey\": \"$(cat key.pem | base64 -w 0)\"
  }"
```

### 3. Update Configuration Files

#### Update External Secrets

```bash
# Get Azure credentials
AZURE_CLIENT_ID=$(az identity show --name nexusgames-prod-identity --resource-group nexusgames-production-rg --query clientId -o tsv)
AZURE_TENANT_ID=$(az account show --query tenantId -o tsv)

# Update secrets/external-secrets.yaml
sed -i "s/AZURE_CLIENT_ID_PLACEHOLDER/$AZURE_CLIENT_ID/g" secrets/external-secrets.yaml
sed -i "s/AZURE_TENANT_ID_PLACEHOLDER/$AZURE_TENANT_ID/g" secrets/external-secrets.yaml
```

#### Update Image Tags

Update production image tags in `kustomization.yaml` with your latest stable versions:

```yaml
images:
  - name: nexusgamesstaging.azurecr.io/gammatrix-core
    newName: nexusgamesprod.azurecr.io/gammatrix-core
    newTag: v1.5.2-prod  # Update this
```

### 4. Network Configuration

#### Configure Azure Network Security Groups

```bash
# Create NSG rules for AKS
az network nsg rule create \
  --resource-group nexusgames-production-rg \
  --nsg-name nexusgames-prod-nsg \
  --name AllowHTTPS \
  --priority 100 \
  --destination-port-ranges 443 \
  --protocol Tcp \
  --access Allow

# Restrict database access to AKS subnet only
az postgres server firewall-rule create \
  --resource-group nexusgames-production-rg \
  --server-name nexusgames-prod-db \
  --name AllowAKS \
  --start-ip-address <AKS_SUBNET_START> \
  --end-ip-address <AKS_SUBNET_END>
```

## Deployment Process

### Pre-Deployment Validation

```bash
# 1. Run validation script
./validate.sh

# Expected output:
# ✓ All validations passed!
# Production configuration is ready for deployment.

# 2. Dry-run deployment
kubectl apply -k . --dry-run=server

# 3. Preview changes
kubectl diff -k .
```

### Production Deployment

```bash
# Deploy using automated script (recommended)
./deploy.sh

# Or manual deployment
kubectl apply -k .
```

### Post-Deployment Verification

```bash
# 1. Check pod status
kubectl get pods -n nexusgames-production

# 2. Verify all pods are running
kubectl get pods -n nexusgames-production --field-selector=status.phase!=Running

# 3. Check HPA status
kubectl get hpa -n nexusgames-production

# 4. Verify External Secrets sync
kubectl get externalsecrets -n nexusgames-production

# 5. Check network policies
kubectl get networkpolicies -n nexusgames-production

# 6. Test health endpoints
kubectl run -it --rm debug --image=curlimages/curl -n nexusgames-production -- \
  curl http://gammatrix-core:3000/health
```

## Monitoring and Alerts

### Setup Prometheus Monitoring

```bash
# Install Prometheus ServiceMonitors
kubectl apply -f monitoring/servicemonitors.yaml

# Verify metrics collection
kubectl port-forward -n monitoring svc/prometheus 9090:9090
# Open http://localhost:9090
```

### Configure Azure Monitor

```bash
# Enable Container Insights
az aks enable-addons \
  --addons monitoring \
  --name nexusgames-prod-aks \
  --resource-group nexusgames-production-rg \
  --workspace-resource-id $(az monitor log-analytics workspace show --name nexusgames-logs --resource-group nexusgames-production-rg --query id -o tsv)
```

### Setup Alerts

```yaml
# Example: High memory usage alert
apiVersion: v1
kind: ConfigMap
metadata:
  name: prometheus-alerts
data:
  alerts.yaml: |
    groups:
      - name: production
        rules:
          - alert: HighMemoryUsage
            expr: container_memory_usage_bytes{namespace="nexusgames-production"} > 1.5e9
            for: 5m
            annotations:
              summary: "High memory usage detected"
```

## Scaling Operations

### Manual Scaling

```bash
# Scale specific deployment
kubectl scale deployment gammatrix-core --replicas=5 -n nexusgames-production

# Update HPA limits
kubectl patch hpa gammatrix-core -n nexusgames-production -p '{"spec":{"maxReplicas":20}}'
```

### Cluster Autoscaling

Configure cluster autoscaler:

```bash
az aks update \
  --resource-group nexusgames-production-rg \
  --name nexusgames-prod-aks \
  --enable-cluster-autoscaler \
  --min-count 3 \
  --max-count 10
```

## Disaster Recovery

### Backup with Velero

```bash
# Create backup
velero backup create production-$(date +%Y%m%d-%H%M%S) \
  --include-namespaces nexusgames-production \
  --wait

# Verify backup
velero backup describe production-TIMESTAMP

# Schedule daily backups
velero schedule create daily-production \
  --schedule="0 2 * * *" \
  --include-namespaces nexusgames-production
```

### Database Backup

```bash
# Azure PostgreSQL automated backups are enabled by default
# Verify backup retention
az postgres server show \
  --resource-group nexusgames-production-rg \
  --name nexusgames-prod-db \
  --query "{backupRetention: storageProfile.backupRetentionDays}"
```

### Restore Procedures

```bash
# Restore from Velero backup
velero restore create --from-backup production-20250101-120000

# Restore database to point-in-time
az postgres server restore \
  --resource-group nexusgames-production-rg \
  --name nexusgames-prod-db-restored \
  --source-server nexusgames-prod-db \
  --restore-point-in-time "2025-01-01T12:00:00Z"
```

## Rolling Updates

### Zero-Downtime Deployment

```bash
# 1. Update image tag in kustomization.yaml
# 2. Apply changes
kubectl apply -k .

# 3. Monitor rollout
kubectl rollout status deployment/gammatrix-core -n nexusgames-production

# 4. Verify new version
kubectl get pods -n nexusgames-production -l app=gammatrix-core -o jsonpath='{.items[0].spec.containers[0].image}'
```

### Rollback

```bash
# Quick rollback to previous version
kubectl rollout undo deployment/gammatrix-core -n nexusgames-production

# Rollback to specific revision
kubectl rollout history deployment/gammatrix-core -n nexusgames-production
kubectl rollout undo deployment/gammatrix-core --to-revision=2 -n nexusgames-production
```

## Security Hardening

### Enable Pod Security Standards

```bash
kubectl label namespace nexusgames-production \
  pod-security.kubernetes.io/enforce=restricted \
  pod-security.kubernetes.io/audit=restricted \
  pod-security.kubernetes.io/warn=restricted
```

### Scan Images for Vulnerabilities

```bash
# Scan images with Azure Defender
az security assessment list \
  --assessed-resource-id $(az acr show --name nexusgamesprod --query id -o tsv)

# Or use Trivy
trivy image nexusgamesprod.azurecr.io/gammatrix-core:v1.5.2-prod
```

### Rotate Secrets

```bash
# Update secret in Key Vault
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name production-postgres-credentials \
  --value '{"username":"...","password":"NEW_PASSWORD"}'

# External Secrets will auto-sync based on refreshInterval
# Force immediate sync by deleting the secret
kubectl delete secret postgres-credentials -n nexusgames-production
# External Secrets Operator will recreate it immediately
```

## Performance Tuning

### Optimize Resource Allocation

```bash
# Analyze actual resource usage
kubectl top pods -n nexusgames-production --containers

# Update resource requests/limits in patches/resources.yaml
# Apply changes
kubectl apply -k .
```

### Database Connection Pooling

Update `configmaps/app-config.yaml`:

```yaml
database.yaml: |
  pool:
    min: 10
    max: 50  # Tune based on load
```

### Redis Cache Tuning

```yaml
redis.yaml: |
  pool:
    min: 5
    max: 20  # Tune based on connection usage
  options:
    maxMemoryPolicy: allkeys-lru  # Eviction policy
```

## Troubleshooting

### Common Issues

#### Pods Stuck in Pending

```bash
# Check events
kubectl describe pod <pod-name> -n nexusgames-production

# Common causes:
# - Insufficient resources
# - Anti-affinity rules preventing scheduling
# - PVC not bound

# Check node resources
kubectl top nodes
kubectl describe nodes
```

#### External Secrets Not Syncing

```bash
# Check External Secret status
kubectl describe externalsecret <name> -n nexusgames-production

# Common issues:
# - Azure permissions not configured
# - Key Vault secret doesn't exist
# - Workload Identity not working

# Check External Secrets Operator logs
kubectl logs -n external-secrets-system -l app.kubernetes.io/name=external-secrets
```

#### Network Policy Blocking Traffic

```bash
# Temporarily disable for testing (DON'T DO THIS IN PRODUCTION)
kubectl delete networkpolicy <policy-name> -n nexusgames-production

# Test connectivity
kubectl run -it --rm debug --image=nicolaka/netshoot -n nexusgames-production -- /bin/bash
curl http://gammatrix-core:3000/health

# Re-apply network policies
kubectl apply -k .
```

## Compliance and Auditing

### PCI DSS Compliance Checks

```bash
# Run compliance validation
./validate.sh

# Verify network isolation for Money Matrix
kubectl get networkpolicy money-matrix-ingress -n nexusgames-production -o yaml

# Check encryption settings
kubectl get deployment money-matrix -n nexusgames-production -o yaml | grep ENCRYPTION

# Review audit logs
kubectl logs -n nexusgames-production -l app=money-matrix | grep AUDIT
```

### Generate Compliance Report

```bash
# Export all security configurations
kubectl get networkpolicies -n nexusgames-production -o yaml > compliance-report-networkpolicies.yaml
kubectl get psp -o yaml > compliance-report-psp.yaml
kubectl get externalsecrets -n nexusgames-production -o yaml > compliance-report-secrets.yaml
```

## Cost Optimization

### Resource Right-Sizing

```bash
# Analyze resource usage over 7 days
kubectl top pods -n nexusgames-production --containers

# Use Vertical Pod Autoscaler recommendations
kubectl describe vpa <vpa-name> -n nexusgames-production
```

### Spot Instances

```bash
# Add spot instance node pool
az aks nodepool add \
  --resource-group nexusgames-production-rg \
  --cluster-name nexusgames-prod-aks \
  --name spotpool \
  --priority Spot \
  --eviction-policy Delete \
  --spot-max-price -1 \
  --node-count 3 \
  --min-count 1 \
  --max-count 10 \
  --enable-cluster-autoscaler
```

## Maintenance Windows

### Planned Maintenance

```bash
# 1. Notify users of maintenance window
# 2. Create backup
velero backup create pre-maintenance-$(date +%Y%m%d)

# 3. Scale down non-critical services
kubectl scale deployment analytics-platform --replicas=1 -n nexusgames-production

# 4. Perform maintenance
kubectl apply -k .

# 5. Verify deployment
./validate.sh

# 6. Scale back up
kubectl scale deployment analytics-platform --replicas=2 -n nexusgames-production
```

## Emergency Procedures

### Complete Service Outage

```bash
# 1. Check cluster health
kubectl get nodes
kubectl get pods --all-namespaces

# 2. Check Azure service health
az monitor activity-log list --max-events 10

# 3. Restore from backup if needed
velero restore create --from-backup <latest-backup>

# 4. Failover to DR region (if configured)
# Update DNS to point to DR cluster
```

### Data Breach Response

```bash
# 1. Isolate affected services
kubectl scale deployment <affected-service> --replicas=0 -n nexusgames-production

# 2. Apply emergency network policies
kubectl apply -f emergency-lockdown-networkpolicy.yaml

# 3. Rotate all secrets
# See "Rotate Secrets" section

# 4. Audit logs
kubectl logs -n nexusgames-production --since=24h > incident-logs.txt
```

## Support and Escalation

- **Platform Team**: platform@nexusgames.io
- **Security Team**: security@nexusgames.io
- **On-Call**: +1-XXX-XXX-XXXX
- **Slack**: #production-ops
- **PagerDuty**: https://nexusgames.pagerduty.com

## Additional Resources

- [Kubernetes Production Best Practices](https://kubernetes.io/docs/setup/best-practices/)
- [Azure AKS Best Practices](https://learn.microsoft.com/en-us/azure/aks/best-practices)
- [PCI DSS Requirements](https://www.pcisecuritystandards.org/)
- [External Secrets Operator Docs](https://external-secrets.io/)
