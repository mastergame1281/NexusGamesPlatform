# Frontend Operations Guide

## Monitoring

### Check Deployment Status

```bash
# Check all frontend pods
kubectl get pods -n applications | grep -E "(admin-portal|player-portal|partner-portal|white-label)"

# Check specific application
kubectl get pods -n applications -l app.kubernetes.io/name=admin-portal

# View logs
kubectl logs -n applications -l app.kubernetes.io/name=admin-portal --tail=100
```

### Check ArgoCD Sync Status

```bash
# List all frontend applications
kubectl get applications -n argocd | grep -E "(admin-portal|player-portal|partner-portal|white-label)"

# Check specific app status
kubectl get application -n argocd admin-portal-staging -o yaml
```

### Check Image Versions

```bash
# Staging ACR
az acr repository show-tags --name nexusgamesstagingacr --repository admin-portal --orderby time_desc --top 10

# Production ACR
az acr repository show-tags --name nexusgamesprodacr --repository admin-portal --orderby time_desc --top 10
```

### Check Certificates

```bash
# List all certificates
kubectl get certificates -n applications

# Check specific certificate
kubectl describe certificate admin-portal-staging-tls -n applications

# Check certificate expiry
kubectl get certificate -n applications -o custom-columns=NAME:.metadata.name,READY:.status.conditions[0].status,EXPIRY:.status.notAfter
```

## Rollback Procedures

### Rollback via ArgoCD UI

1. Open ArgoCD UI: `https://argocd.nexusgames.xyz`
2. Find the application (e.g., `admin-portal-staging`)
3. Click "History and Rollback"
4. Select previous revision
5. Click "Rollback"

### Rollback via ArgoCD CLI

```bash
# List application history
argocd app history admin-portal-staging

# Rollback to specific revision
argocd app rollback admin-portal-staging <revision-id>

# Rollback to previous revision
argocd app rollback admin-portal-staging
```

### Manual Image Rollback

```bash
# Update image tag in ArgoCD application
kubectl patch application admin-portal-staging -n argocd --type=json \
  -p='[{"op": "replace", "path": "/spec/source/helm/values", "value": "image:\n  tag: staging-abc1234"}]'
```

## Troubleshooting

### Pods in ImagePullBackOff

```bash
# Check image exists in ACR
az acr repository show-tags --name nexusgamesstagingacr --repository admin-portal

# Check pod events
kubectl describe pod <pod-name> -n applications

# Verify image pull secret
kubectl get secret -n applications
```

### Certificate Issues

```bash
# Check cert-manager logs
kubectl logs -n cert-manager -l app=cert-manager

# Delete and recreate certificate
kubectl delete certificate admin-portal-staging-tls -n applications
kubectl apply -f infrastructure/helm/frontend-app/templates/certificate.yaml

# Manual certificate request
kubectl describe certificaterequest -n applications
```

### Ingress Not Working

```bash
# Check ingress controller
kubectl get pods -n ingress-nginx

# Check ingress resource
kubectl describe ingress -n applications

# Check ingress controller logs
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx
```

## Performance Monitoring

### Resource Usage

```bash
# Check pod resource usage
kubectl top pods -n applications | grep -E "(admin-portal|player-portal|partner-portal|white-label)"

# Check HPA status
kubectl get hpa -n applications
```

### Scaling

```bash
# Manual scale (temporary)
kubectl scale deployment admin-portal -n applications --replicas=5

# Update HPA limits (permanent)
# Edit values in infrastructure/argocd/applicationsets/frontend-apps.yaml
```
