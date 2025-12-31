# Production ArgoCD Bootstrap

Instructions for bootstrapping ArgoCD in the production AKS cluster.

## Prerequisites

- Azure CLI authenticated
- kubectl installed
- Access to production AKS cluster

## Step 1: Get Cluster Credentials

```bash
az aks get-credentials \
  --resource-group nexusgames-production-rg \
  --name nexusgames-prod-aks \
  --admin
```

## Step 2: Install ArgoCD

```bash
# Create namespace
kubectl create namespace argocd

# Install ArgoCD
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

# Wait for ArgoCD to be ready
kubectl wait --for=condition=available --timeout=300s deployment/argocd-server -n argocd
```

## Step 3: Get Admin Password

```bash
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d
```

## Step 4: Access ArgoCD UI

```bash
kubectl port-forward svc/argocd-server -n argocd 8080:443
# Open https://localhost:8080
# Username: admin
# Password: (from Step 3)
```

## Step 5: Configure Repository (if private)

```bash
argocd login localhost:8080 --insecure
argocd repo add https://github.com/hasansg1980/NexusGamesPlatform.git \
  --username <github-username> \
  --password <github-token>
```

## Step 6: Apply Applications

Order matters - apply in this sequence:

```bash
# 1. External Secrets Operator (for Key Vault sync)
kubectl apply -f infrastructure/argocd/applications/external-secrets-operator.yaml

# 2. Shared Config (creates ServiceAccount and syncs secrets)
kubectl apply -f infrastructure/argocd/applications/prod-shared-config.yaml

# Wait for secrets to sync
kubectl wait --for=condition=Ready externalsecret/nexusgames-shared-secrets -n applications --timeout=120s

# 3. Infrastructure (Kafka, Redis)
kubectl apply -f infrastructure/argocd/applicationsets/nexusgames-infra.yaml

# 4. Backend Services
kubectl apply -f infrastructure/argocd/applicationsets/nexusgames-services.yaml

# 5. Kong Gateway
kubectl apply -f infrastructure/argocd/applications/kong-gateway-prod.yaml
```

## Step 7: Verify Deployment

```bash
# Check all ArgoCD applications
argocd app list

# Check pods
kubectl get pods -n applications
kubectl get pods -n infrastructure

# Check External Secrets
kubectl get externalsecrets -n applications
```

## Troubleshooting

### External Secrets not syncing
```bash
kubectl describe externalsecret nexusgames-shared-secrets -n applications
kubectl logs -n external-secrets -l app.kubernetes.io/name=external-secrets
```

### Pods not starting
```bash
kubectl describe pod <pod-name> -n applications
kubectl logs <pod-name> -n applications
```

### ArgoCD sync issues
```bash
argocd app get <app-name>
argocd app sync <app-name> --force
```
