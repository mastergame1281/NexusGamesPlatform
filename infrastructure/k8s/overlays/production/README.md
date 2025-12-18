# Production Environment - Kustomize Overlay

Production deployment configuration for NexusGames iGaming Platform with high availability, PCI DSS compliance, and enterprise-grade security.

## Overview

This production overlay implements:

- High Availability: Minimum 2-3 replicas per service
- Auto-scaling: HPA with CPU/memory metrics (2-10 pods)
- Pod Disruption Budgets: maxUnavailable: 1
- Anti-affinity: Zone and node distribution
- Network Policies: Micro-segmentation and isolation
- External Secrets: Azure Key Vault (HSM-backed)
- Production Resources: Optimized CPU/memory allocation
- PCI DSS Compliance: Network isolation and encryption

## Directory Structure

```
production/
├── kustomization.yaml              # Main overlay configuration
├── namespace.yaml                  # Production namespace
├── README.md                       # This file
├── patches/
│   ├── replicas.yaml              # HA replica configuration (2-3 pods)
│   ├── resources.yaml             # Production resource limits
│   ├── hpa.yaml                   # Horizontal Pod Autoscaler (2-10 pods)
│   ├── pdb.yaml                   # Pod Disruption Budgets
│   ├── affinity.yaml              # Anti-affinity rules
│   └── env-config.yaml            # Production environment variables
├── configmaps/
│   ├── kong-config.yaml           # Kong Gateway production config
│   └── app-config.yaml            # Application runtime config
├── secrets/
│   └── external-secrets.yaml      # Azure Key Vault integration
└── policies/
    └── network-policies.yaml      # Network security policies
```

## Prerequisites

### Required Tools

- kubectl v1.27+
- kustomize v5.0+
- Azure CLI (for Key Vault setup)

### Required Azure Resources

1. Azure Kubernetes Service (AKS) production cluster
2. Azure Key Vault with HSM backing
3. Azure Container Registry (ACR) - nexusgamesprod.azurecr.io
4. Azure Workload Identity configured
5. External Secrets Operator installed

### Cluster Requirements

- Kubernetes v1.27+
- Minimum 3 availability zones
- Node pools with at least 8 vCPU, 16GB RAM
- Network policies enabled
- Pod Security Standards: Restricted
- Metrics Server installed
- Cert-Manager for TLS (optional)

## Configuration

### 1. External Secrets Setup

Update Azure credentials in `secrets/external-secrets.yaml`:

```bash
# Replace placeholders with actual values
sed -i 's/AZURE_CLIENT_ID_PLACEHOLDER/your-client-id/g' secrets/external-secrets.yaml
sed -i 's/AZURE_TENANT_ID_PLACEHOLDER/your-tenant-id/g' secrets/external-secrets.yaml
```

### 2. Azure Key Vault Secrets

Populate Azure Key Vault with required secrets:

```bash
# Database credentials
az keyvault secret set --vault-name nexusgames-prod-kv \
  --name production-postgres-credentials \
  --value '{"username":"...", "password":"...", "host":"...", "port":"5432", "database":"nexusgames"}'

# JWT signing keys
az keyvault secret set --vault-name nexusgames-prod-kv \
  --name production-jwt-signing-keys \
  --value '{"privateKey":"...", "publicKey":"..."}'

# Money Matrix encryption keys (PCI DSS)
az keyvault secret set --vault-name nexusgames-prod-kv \
  --name production-money-matrix-encryption-keys \
  --value '{"masterKey":"...", "dataEncryptionKey":"...", "keyEncryptionKey":"..."}'

# TLS certificates
az keyvault secret set --vault-name nexusgames-prod-kv \
  --name production-nexusgames-xyz-tls \
  --value '{"tlsCert":"...", "tlsKey":"..."}'
```

### 3. Update Image Tags

Update production image tags in `kustomization.yaml`:

```yaml
images:
  - name: nexusgamesstaging.azurecr.io/gammatrix-core
    newName: nexusgamesprod.azurecr.io/gammatrix-core
    newTag: v1.5.2-prod  # Update with your production tag
```

### 4. Review Resource Allocation

Adjust CPU/memory in `patches/resources.yaml` based on actual production load:

```yaml
resources:
  requests:
    cpu: 500m      # Guaranteed minimum
    memory: 1Gi
  limits:
    cpu: 2000m     # Maximum allowed
    memory: 2Gi
```

## Deployment

### Validate Configuration

```bash
# Preview generated manifests
kubectl kustomize infrastructure/k8s/overlays/production

# Validate with dry-run
kubectl apply -k infrastructure/k8s/overlays/production --dry-run=client

# Server-side validation
kubectl apply -k infrastructure/k8s/overlays/production --dry-run=server
```

### Deploy to Production

```bash
# Apply production configuration
kubectl apply -k infrastructure/k8s/overlays/production

# Watch deployment progress
kubectl get pods -n nexusgames-production -w

# Check deployment status
kubectl rollout status deployment -n nexusgames-production
```

### Verify Deployment

```bash
# Check all pods are running
kubectl get pods -n nexusgames-production

# Verify HPA configuration
kubectl get hpa -n nexusgames-production

# Check PDB status
kubectl get pdb -n nexusgames-production

# Verify network policies
kubectl get networkpolicies -n nexusgames-production

# Check External Secrets sync status
kubectl get externalsecrets -n nexusgames-production
```

## High Availability Configuration

### Replica Counts

| Service | Min Replicas | Max Replicas | Reason |
|---------|--------------|--------------|---------|
| kong-gateway | 3 | 15 | Critical API gateway |
| gammatrix-core | 3 | 15 | Core orchestration |
| auth-service | 3 | 12 | Authentication critical |
| money-matrix | 3 | 15 | Financial transactions (PCI) |
| session-service | 3 | 20 | High traffic |
| Standard services | 2 | 10 | General availability |

### Auto-scaling Triggers

- CPU utilization: 70%
- Memory utilization: 75-80%
- Scale-up: 100% increase in 30s
- Scale-down: 50% decrease in 5m

### Pod Disruption Budgets

- Critical services: minAvailable: 2
- Standard services: maxUnavailable: 1
- Zookeeper: minAvailable: 2 (quorum requirement)

## Security Configuration

### Network Policies

Default deny-all with explicit allow rules:

- Kong Gateway: Internet ingress allowed
- Money Matrix: Restricted to authorized services only (PCI DSS)
- Provider Integration: External HTTPS egress allowed
- All services: DNS resolution allowed

### Pod Security

- Security Context: Non-root user, read-only root filesystem
- Pod Security Standards: Restricted
- Network Policies: Default deny
- Secret Management: External Secrets with Azure Key Vault HSM

### Encryption

- TLS/SSL: All external and internal communication
- Database: SSL connections required
- Kafka: SASL/SSL authentication
- Secrets: HSM-backed Azure Key Vault
- At-rest: Azure Disk Encryption

## Monitoring and Observability

### Metrics

- Prometheus metrics exposed on :9090/metrics
- Custom business metrics configured
- HPA metrics: CPU, Memory
- External metrics: Custom application metrics

### Logging

- Format: JSON structured logs
- Level: info (production)
- Output: stdout (collected by Azure Monitor)
- Audit logs: All financial transactions
- Sensitive data: Excluded from logs

### Tracing

- OpenTelemetry enabled
- Sample rate: 100% (compliance requirement)
- Exporter: OTLP to Azure Monitor

## Disaster Recovery

### Backup Strategy

- Velero: Automated backup every 6 hours
- Database: Azure PostgreSQL automated backups
- Secrets: Azure Key Vault soft-delete enabled
- Retention: 30 days

### Recovery Procedures

```bash
# Restore from Velero backup
velero restore create --from-backup production-backup-20250101

# Verify restoration
kubectl get pods -n nexusgames-production
```

## Maintenance

### Rolling Updates

```bash
# Update image tag in kustomization.yaml
# Apply changes
kubectl apply -k infrastructure/k8s/overlays/production

# Monitor rollout
kubectl rollout status deployment/gammatrix-core -n nexusgames-production

# Rollback if needed
kubectl rollout undo deployment/gammatrix-core -n nexusgames-production
```

### Scaling

```bash
# Manual scaling (overrides HPA)
kubectl scale deployment gammatrix-core --replicas=5 -n nexusgames-production

# Update HPA limits
kubectl edit hpa gammatrix-core -n nexusgames-production
```

### Certificate Rotation

```bash
# Update TLS certificate in Key Vault
az keyvault secret set --vault-name nexusgames-prod-kv \
  --name production-nexusgames-xyz-tls \
  --value '{"tlsCert":"new-cert", "tlsKey":"new-key"}'

# External Secrets will auto-sync within refresh interval
kubectl get externalsecrets tls-certificates -n gateway -o yaml
```

## Troubleshooting

### Pods Not Starting

```bash
# Check pod status
kubectl describe pod <pod-name> -n nexusgames-production

# Check events
kubectl get events -n nexusgames-production --sort-by='.lastTimestamp'

# Check resource constraints
kubectl top nodes
kubectl top pods -n nexusgames-production
```

### HPA Not Scaling

```bash
# Check HPA status
kubectl describe hpa <hpa-name> -n nexusgames-production

# Verify metrics server
kubectl top nodes

# Check resource metrics
kubectl get --raw /apis/metrics.k8s.io/v1beta1/nodes
```

### Network Policy Issues

```bash
# Test connectivity
kubectl run -it --rm debug --image=nicolaka/netshoot -n nexusgames-production -- /bin/bash

# Inside pod, test connection
curl http://gammatrix-core:3000/health

# Check network policy logs
kubectl logs -n kube-system -l k8s-app=cilium
```

### External Secrets Not Syncing

```bash
# Check External Secret status
kubectl describe externalsecret <secret-name> -n nexusgames-production

# Verify SecretStore
kubectl describe secretstore azure-keyvault-production -n nexusgames-production

# Check External Secrets Operator logs
kubectl logs -n external-secrets-system -l app.kubernetes.io/name=external-secrets
```

## PCI DSS Compliance

### Network Segmentation

- Money Matrix: Isolated network policy
- Database: Separate financial database
- Audit logging: All transactions logged to Kafka

### Encryption Requirements

- In-transit: TLS 1.2+ only
- At-rest: Azure Disk Encryption + application-level encryption
- Key management: HSM-backed Azure Key Vault
- Key rotation: Every 90 days

### Access Control

- RBAC: Least privilege access
- Service accounts: Dedicated per service
- Network policies: Deny-all default
- Audit logs: All access logged

## Cost Optimization

### Resource Requests

- Requests set to actual usage (not over-provisioned)
- Limits set to prevent resource starvation
- HPA prevents over-scaling

### Node Utilization

- Anti-affinity ensures even distribution
- No wasted capacity from unbalanced scheduling

### Autoscaling

- Conservative scale-down (5m stabilization)
- Aggressive scale-up (30s stabilization)
- Prevents thrashing

## Support

For production issues:

1. Check runbooks in docs/runbooks/
2. Review monitoring dashboards
3. Contact DevOps on-call: devops-oncall@nexusgames.io
4. Escalate to Platform Team for critical issues

## References

- [Kustomize Documentation](https://kubectl.docs.kubernetes.io/references/kustomize/)
- [External Secrets Operator](https://external-secrets.io/)
- [Azure Workload Identity](https://azure.github.io/azure-workload-identity/)
- [PCI DSS Requirements](https://www.pcisecuritystandards.org/)
