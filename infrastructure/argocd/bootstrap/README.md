# Production ArgoCD Bootstrap

Instructions for bootstrapping ArgoCD in the production AKS cluster.

## Prerequisites

- Azure CLI authenticated
- kubectl installed
- Access to production AKS cluster
- ArgoCD CLI installed (optional, for CLI operations)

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

## Step 3: Apply Custom ArgoCD Configuration

Apply custom RBAC, notifications, and ingress configuration:

```bash
kubectl apply -f infrastructure/argocd/install-argocd.yaml
```

This configures:
- Repository connection to NexusGamesPlatform
- RBAC roles (org-admin, developer, deployer, readonly)
- Slack/email notifications
- ArgoCD ingress at argocd.nexusgames.io

## Step 4: Get Admin Password

```bash
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d
```

## Step 5: Access ArgoCD UI

```bash
kubectl port-forward svc/argocd-server -n argocd 8080:443
# Open https://localhost:8080
# Username: admin
# Password: (from Step 4)
```

## Step 6: Deploy Applications (App-of-Apps Pattern)

The simplest approach uses the App-of-Apps pattern which deploys everything automatically:

```bash
# Deploy root application - this will automatically deploy:
# - External Secrets Operator (from argocd/shared/)
# - Shared Config (from argocd/environments/prod/)
# - Kong Gateway (from argocd/environments/prod/)
# - Prometheus, Loki, Ingress (from argocd/environments/prod/)
kubectl apply -f infrastructure/argocd/app-of-apps.yaml
```

### Alternative: Manual Deployment (if needed)

If you need more control, deploy applications individually in this order:

```bash
# 1. External Secrets Operator (for Key Vault sync)
kubectl apply -f infrastructure/argocd/shared/external-secrets-operator.yaml

# Wait for External Secrets Operator to be ready
kubectl wait --for=condition=available --timeout=300s deployment/external-secrets -n external-secrets

# 2. Shared Config (creates ServiceAccount and syncs secrets)
kubectl apply -f infrastructure/argocd/environments/prod/shared-config.yaml

# Wait for secrets to sync
kubectl wait --for=condition=Ready externalsecret/nexusgames-shared-secrets -n applications --timeout=120s

# 3. Infrastructure (Kafka, Redis)
kubectl apply -f infrastructure/argocd/applicationsets/nexusgames-infra.yaml

# 4. Backend Services
kubectl apply -f infrastructure/argocd/applicationsets/nexusgames-services.yaml

# 5. Kong Gateway
kubectl apply -f infrastructure/argocd/environments/prod/kong-gateway.yaml

# 6. Monitoring (optional)
kubectl apply -f infrastructure/argocd/environments/prod/prometheus.yaml
kubectl apply -f infrastructure/argocd/environments/prod/loki.yaml
```

## Step 7: Verify Deployment

```bash
# Check all ArgoCD applications
kubectl get applications -n argocd

# Or with ArgoCD CLI
argocd app list

# Check pods in applications namespace
kubectl get pods -n applications

# Check pods in infrastructure namespace
kubectl get pods -n infrastructure

# Check External Secrets
kubectl get externalsecrets -n applications

# Check ClusterSecretStore
kubectl get clustersecretstore
```

## File Structure Reference

```
infrastructure/argocd/
├── app-of-apps.yaml              # Root application (deploys everything)
├── install-argocd.yaml           # Custom ArgoCD config (RBAC, notifications)
├── applicationsets/
│   ├── nexusgames-infra.yaml     # Kafka, Redis
│   ├── nexusgames-services.yaml  # Backend microservices
│   ├── frontend-apps.yaml        # Frontend applications
│   └── tenant-domains.yaml       # Multi-tenant domain routing
├── environments/
│   ├── prod/
│   │   ├── shared-config.yaml    # ServiceAccount, ExternalSecrets
│   │   ├── kong-gateway.yaml     # API Gateway
│   │   ├── prometheus.yaml       # Monitoring
│   │   ├── loki.yaml             # Log aggregation
│   │   └── ingress.yaml          # Ingress controller
│   └── staging/
│       └── ...                   # Staging environment configs
├── shared/
│   └── external-secrets-operator.yaml  # ESO Helm chart
└── bootstrap/
    └── README.md                 # This file
```

## Troubleshooting

### External Secrets not syncing
```bash
kubectl describe externalsecret nexusgames-shared-secrets -n applications
kubectl logs -n external-secrets -l app.kubernetes.io/name=external-secrets

# Check ClusterSecretStore status
kubectl describe clustersecretstore azure-keyvault
```

### Pods not starting
```bash
kubectl describe pod <pod-name> -n applications
kubectl logs <pod-name> -n applications

# Check if secrets exist
kubectl get secrets -n applications
```

### ArgoCD sync issues
```bash
# Check application status
kubectl get application <app-name> -n argocd -o yaml

# Force sync with ArgoCD CLI
argocd app sync <app-name> --force

# Refresh application
argocd app refresh <app-name>
```

### Workload Identity issues
```bash
# Verify federated credential on service account
kubectl get sa -n applications -o yaml

# Check pod identity labels
kubectl get pods -n applications -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.metadata.labels.azure\.workload\.identity/use}{"\n"}{end}'
```
