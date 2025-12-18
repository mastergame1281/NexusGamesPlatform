# Staging Environment - Deployment Guide

## Quick Start

Deploy the complete staging environment with a single command:

```bash
kubectl apply -k infrastructure/k8s/overlays/staging
```

## Prerequisites

### 1. Cluster Access

Ensure you have access to the AKS cluster:

```bash
# Login to Azure
az login

# Get AKS credentials
az aks get-credentials \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Verify access
kubectl cluster-info
kubectl get nodes
```

### 2. External Secrets Operator

Install External Secrets Operator if not already installed:

```bash
# Add Helm repo
helm repo add external-secrets https://charts.external-secrets.io
helm repo update

# Install operator
helm install external-secrets \
  external-secrets/external-secrets \
  -n kube-system \
  --set installCRDs=true
```

### 3. Azure Key Vault Setup

Ensure Azure Key Vault is populated with required secrets:

```bash
# Set variables
KEY_VAULT_NAME="nexusgames-staging-kv"
RESOURCE_GROUP="nexusgames-staging-rg"

# Example: Add a secret
az keyvault secret set \
  --vault-name $KEY_VAULT_NAME \
  --name jwt-secret \
  --value "your-secure-jwt-secret-here"
```

Required secrets (see README.md for complete list):
- Database credentials (gammatrix-db-*, money-matrix-db-*, aggregator-db-*)
- JWT secrets (jwt-secret, jwt-refresh-secret)
- API keys (internal-api-key, payment-api-key)
- Game provider keys (pragmatic-api-key, evolution-api-key, etc.)

### 4. Workload Identity for External Secrets

Configure Azure Workload Identity:

```bash
# Create managed identity
az identity create \
  --name external-secrets-identity \
  --resource-group $RESOURCE_GROUP

# Get client ID
CLIENT_ID=$(az identity show \
  --name external-secrets-identity \
  --resource-group $RESOURCE_GROUP \
  --query clientId -o tsv)

# Grant Key Vault access
az keyvault set-policy \
  --name $KEY_VAULT_NAME \
  --object-id $(az identity show --name external-secrets-identity --resource-group $RESOURCE_GROUP --query principalId -o tsv) \
  --secret-permissions get list

# Annotate service account
kubectl annotate serviceaccount external-secrets-sa \
  -n kube-system \
  azure.workload.identity/client-id=$CLIENT_ID
```

## Deployment Steps

### Step 1: Preview Changes

Preview what will be deployed:

```bash
kubectl kustomize infrastructure/k8s/overlays/staging | less
```

Count resources:

```bash
kubectl kustomize infrastructure/k8s/overlays/staging | grep -c "^kind:"
```

### Step 2: Deploy Infrastructure Layer

Deploy in order to ensure dependencies are met:

```bash
# Deploy namespaces and storage
kubectl apply -k infrastructure/k8s/overlays/staging --prune -l tier=infrastructure

# Wait for namespaces
kubectl wait --for=condition=ready namespace applications gateway messaging data monitoring --timeout=60s
```

### Step 3: Deploy External Secrets

```bash
# Apply ClusterSecretStore
kubectl apply -f infrastructure/k8s/overlays/staging/secrets/external-secrets.yaml

# Wait for secrets to sync (may take 1-2 minutes)
watch kubectl get externalsecrets -A

# Verify secrets created
kubectl get secrets -n applications | grep -E "gammatrix|money-matrix|casino|jwt"
kubectl get secrets -n gateway | grep kong
```

### Step 4: Deploy Data Layer

```bash
# Deploy PostgreSQL, Redis
kubectl apply -k infrastructure/k8s/overlays/staging --prune -l tier=data

# Wait for data layer
kubectl wait --for=condition=available deployment/kong-postgres -n gateway --timeout=300s
```

### Step 5: Deploy Messaging Layer

```bash
# Deploy Kafka and Zookeeper
kubectl apply -k infrastructure/k8s/overlays/staging --prune -l tier=messaging

# Wait for messaging
kubectl wait --for=condition=available deployment/kafka -n messaging --timeout=300s
kubectl wait --for=condition=available deployment/zookeeper -n messaging --timeout=300s
```

### Step 6: Deploy Application Services

```bash
# Deploy all application services
kubectl apply -k infrastructure/k8s/overlays/staging

# Monitor rollout
kubectl get pods -n applications -w
```

### Step 7: Deploy Gateway

```bash
# Kong will automatically be deployed with the above command
# Verify Kong is running
kubectl wait --for=condition=available deployment/kong-gateway -n gateway --timeout=300s

# Check Kong status
kubectl exec -n gateway deployment/kong-gateway -- kong health
```

## Verification

### Check All Pods

```bash
# All namespaces
kubectl get pods -A | grep -E "applications|gateway|messaging"

# Specific namespace
kubectl get pods -n applications
kubectl get pods -n gateway
kubectl get pods -n messaging
```

### Check Services

```bash
kubectl get svc -n applications
kubectl get svc -n gateway
```

### Test Service Connectivity

```bash
# Port forward to test services
kubectl port-forward -n applications svc/gammatrix-core 8001:8001
curl http://localhost:8001/api/v1/health

kubectl port-forward -n gateway svc/kong-gateway 8000:8000
curl http://localhost:8000/
```

### Check Logs

```bash
# Check logs for specific service
kubectl logs -n applications deployment/gammatrix-core --tail=100 -f

# Check logs for all pods in namespace
kubectl logs -n applications -l environment=staging --tail=50
```

### Check External Secrets Sync

```bash
# Check External Secret status
kubectl describe externalsecret gammatrix-core-db-secret -n applications

# Verify secret data (base64 encoded)
kubectl get secret gammatrix-core-db-secret -n applications -o yaml
```

## Troubleshooting

### Pods Stuck in Pending

```bash
# Check events
kubectl get events -n applications --sort-by='.lastTimestamp'

# Describe pod
kubectl describe pod <pod-name> -n applications

# Common issues:
# - Insufficient resources: Scale down or increase node pool
# - Image pull errors: Check ACR credentials
# - PVC not bound: Check storage class
```

### Pods Stuck in CrashLoopBackOff

```bash
# Check logs
kubectl logs <pod-name> -n applications --previous

# Common issues:
# - Database connection failures: Check secrets and DB connectivity
# - Missing environment variables: Verify configmaps
# - Application startup errors: Check application logs
```

### External Secrets Not Syncing

```bash
# Check ClusterSecretStore
kubectl get clustersecretstore azure-keyvault -o yaml

# Check ExternalSecret status
kubectl describe externalsecret <secret-name> -n applications

# Common issues:
# - Workload Identity not configured: Set up managed identity
# - Key Vault permissions: Grant secret read access
# - Secret not in Key Vault: Add required secrets
```

### Service Not Accessible

```bash
# Check service endpoints
kubectl get endpoints <service-name> -n applications

# Check if pods are ready
kubectl get pods -n applications -l app=<service-name>

# Test from within cluster
kubectl run -it --rm debug --image=busybox --restart=Never -- \
  wget -O- http://<service-name>.applications.svc.cluster.local:8001/health
```

## Scaling

### Scale Individual Service

```bash
# Temporarily scale up
kubectl scale deployment gammatrix-core -n applications --replicas=3

# Verify
kubectl get deployment gammatrix-core -n applications
```

### Scale All Services

```bash
# Edit kustomization.yaml replicas patch
# Then reapply
kubectl apply -k infrastructure/k8s/overlays/staging
```

## Updating

### Update Single Service

```bash
# Update image tag in kustomization.yaml
# Then apply
kubectl apply -k infrastructure/k8s/overlays/staging

# Monitor rollout
kubectl rollout status deployment/gammatrix-core -n applications

# Rollback if needed
kubectl rollout undo deployment/gammatrix-core -n applications
```

### Update All Services

```bash
# Update all image tags in kustomization.yaml
# Apply changes
kubectl apply -k infrastructure/k8s/overlays/staging

# Monitor all rollouts
kubectl get deployments -n applications -w
```

## Cleanup

### Delete Specific Service

```bash
kubectl delete deployment <service-name> -n applications
kubectl delete service <service-name> -n applications
```

### Delete Entire Staging Environment

```bash
# Delete all resources
kubectl delete -k infrastructure/k8s/overlays/staging

# Verify deletion
kubectl get all -n applications
kubectl get all -n gateway
kubectl get all -n messaging
```

### Preserve Data (Optional)

If you want to keep PVCs:

```bash
# Delete resources but exclude PVCs
kubectl delete -k infrastructure/k8s/overlays/staging --ignore-not-found=true \
  --prune --all --prune-whitelist=core/v1/PersistentVolumeClaim=false
```

## ArgoCD Deployment (Recommended)

For GitOps-based deployment, use ArgoCD:

```yaml
# argocd-application.yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: nexusgames-staging
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/your-org/nexusgames-platform
    targetRevision: staging
    path: infrastructure/k8s/overlays/staging
  destination:
    server: https://kubernetes.default.svc
    namespace: applications
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
    retry:
      limit: 5
      backoff:
        duration: 5s
        factor: 2
        maxDuration: 3m
```

Apply:

```bash
kubectl apply -f argocd-application.yaml
argocd app get nexusgames-staging
argocd app sync nexusgames-staging
```

## Monitoring

### Resource Usage

```bash
# CPU and Memory usage
kubectl top nodes
kubectl top pods -n applications
kubectl top pods -n gateway
```

### Pod Status Over Time

```bash
# Watch pod status
watch kubectl get pods -n applications

# Get events
kubectl get events -n applications --watch
```

## Best Practices

1. **Always test with `kubectl kustomize` before applying**
2. **Use `--dry-run=client` to preview changes**
3. **Monitor logs during deployment**
4. **Verify health endpoints after deployment**
5. **Use ArgoCD for production workflows**
6. **Keep secrets in Azure Key Vault, not in Git**
7. **Document any manual changes immediately**
8. **Use resource requests/limits appropriately**
9. **Test database connectivity before deploying apps**
10. **Have a rollback plan ready**

## Support

For issues:
- Check troubleshooting section above
- Review logs: `kubectl logs -n applications <pod-name>`
- Check events: `kubectl get events -n applications`
- Contact DevOps team
- See platform documentation in `/docs`
