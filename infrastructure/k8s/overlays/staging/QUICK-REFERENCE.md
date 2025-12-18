# Staging Environment - Quick Reference

## One-Line Commands

### Deploy
```bash
kubectl apply -k infrastructure/k8s/overlays/staging
```

### Preview
```bash
kubectl kustomize infrastructure/k8s/overlays/staging | less
```

### Status
```bash
kubectl get pods -n applications && kubectl get pods -n gateway && kubectl get pods -n messaging
```

### Health Check
```bash
kubectl get pods -A | grep -E "applications|gateway|messaging" | grep -v Running
```

### Logs
```bash
kubectl logs -n applications -l environment=staging --tail=50 -f
```

### Delete
```bash
kubectl delete -k infrastructure/k8s/overlays/staging
```

## Common Operations

### Check External Secrets
```bash
kubectl get externalsecrets -A
kubectl describe externalsecret gammatrix-core-db-secret -n applications
```

### Port Forward Services
```bash
# GammaMatrix Core
kubectl port-forward -n applications svc/gammatrix-core 8001:8001

# Kong Gateway
kubectl port-forward -n gateway svc/kong-gateway 8000:8000

# Kafka
kubectl port-forward -n messaging svc/kafka 9092:9092
```

### Scale Service
```bash
kubectl scale deployment gammatrix-core -n applications --replicas=2
```

### Restart Service
```bash
kubectl rollout restart deployment/gammatrix-core -n applications
```

### Get Service Logs
```bash
kubectl logs -n applications deployment/gammatrix-core --tail=100 -f
```

### Exec into Pod
```bash
kubectl exec -it -n applications deployment/gammatrix-core -- /bin/sh
```

### Check Resource Usage
```bash
kubectl top nodes
kubectl top pods -n applications
```

## Troubleshooting

### Pod Not Starting
```bash
kubectl describe pod <pod-name> -n applications
kubectl logs <pod-name> -n applications --previous
```

### Service Not Accessible
```bash
kubectl get endpoints <service-name> -n applications
kubectl run -it --rm debug --image=busybox --restart=Never -- wget -O- http://<service>.applications.svc.cluster.local:8001/health
```

### Secret Not Syncing
```bash
kubectl describe externalsecret <secret-name> -n applications
kubectl get clustersecretstore azure-keyvault -o yaml
```

### Check Events
```bash
kubectl get events -n applications --sort-by='.lastTimestamp' | tail -20
```

## ArgoCD

### Sync Application
```bash
argocd app sync nexusgames-staging
```

### Get Status
```bash
argocd app get nexusgames-staging
```

### View Diff
```bash
argocd app diff nexusgames-staging
```

### Rollback
```bash
argocd app rollback nexusgames-staging <revision>
```

## Useful Aliases

Add to `.bashrc` or `.zshrc`:

```bash
alias k='kubectl'
alias kgs='kubectl get svc -n applications'
alias kgp='kubectl get pods -n applications'
alias kgpa='kubectl get pods -A'
alias klf='kubectl logs -f'
alias kdesc='kubectl describe'
alias kpf='kubectl port-forward'
alias kx='kubectl exec -it'

# Staging specific
alias k-staging='kubectl -n applications'
alias k-gateway='kubectl -n gateway'
alias k-messaging='kubectl -n messaging'
alias k-logs-staging='kubectl logs -n applications -l environment=staging --tail=100 -f'
```

## Resource Locations

- Base: `infrastructure/k8s/base/`
- Staging: `infrastructure/k8s/overlays/staging/`
- Patches: `infrastructure/k8s/overlays/staging/patches/`
- Secrets: `infrastructure/k8s/overlays/staging/secrets/`
- ConfigMaps: `infrastructure/k8s/overlays/staging/configmaps/`

## Important URLs

- API: https://api.staging.nexusgames.xyz
- Frontend: https://staging.nexusgames.xyz
- Admin: https://admin.staging.nexusgames.xyz
- Kong Admin: http://kong-admin.staging.nexusgames.xyz:8001

## Key Vault Secrets

### Database Credentials
- `gammatrix-db-*`
- `money-matrix-db-*`
- `aggregator-db-*`

### Authentication
- `jwt-secret`
- `jwt-refresh-secret`
- `internal-api-key`

### Payment & Gaming
- `payment-api-key`
- `pragmatic-api-key`
- `evolution-api-key`
- `softswiss-api-key`

## Resource Limits

| Service | CPU Request | Memory Request | CPU Limit | Memory Limit |
|---------|------------|----------------|-----------|--------------|
| Kong | 250m | 512Mi | 1000m | 1Gi |
| Core Services | 150m | 512Mi | 500m | 1Gi |
| Standard Services | 100m | 256Mi | 400m | 512Mi |
| Kafka | 250m | 512Mi | 1000m | 1Gi |

## Health Check Endpoints

- `/health` - Basic health check
- `/api/v1/health` - Detailed health with dependencies
- `/metrics` - Prometheus metrics (port 9090)

## Emergency Procedures

### All Pods Failing
```bash
# Check cluster resources
kubectl describe nodes
kubectl top nodes

# Check events
kubectl get events -A --sort-by='.lastTimestamp' | tail -50

# Check if secrets synced
kubectl get externalsecrets -A
```

### Database Connection Issues
```bash
# Check database secrets
kubectl get secret gammatrix-core-db-secret -n applications -o yaml

# Test connectivity from pod
kubectl exec -it -n applications deployment/gammatrix-core -- sh
# Inside pod:
# ping <db-host>
# nc -zv <db-host> 5432
```

### Kong Not Routing
```bash
# Check Kong health
kubectl exec -n gateway deployment/kong-gateway -- kong health

# Check Kong routes
kubectl get configmap kong-routes-config -n gateway -o yaml

# Port forward and test
kubectl port-forward -n gateway svc/kong-gateway 8001:8001
curl http://localhost:8001/status
```

## Support Contacts

- **Platform Team**: platform@nexusgames.com
- **DevOps Team**: devops@nexusgames.com
- **On-Call**: Use PagerDuty or check team wiki

## Documentation

- Full Guide: `README.md`
- Deployment: `DEPLOYMENT-GUIDE.md`
- Summary: `SUMMARY.md`
- Validation: `VALIDATION-REPORT.md`
