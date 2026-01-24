# Linode Production Environment

ArgoCD configuration for NexusGames Platform on Linode LKE.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Cloudflare                                │
│                   (CDN, DDoS, DNS)                               │
└─────────────────────────────┬───────────────────────────────────┘
                              │ HTTPS
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Linode NodeBalancer                           │
│                    (via Kong Service)                            │
└─────────────────────────────┬───────────────────────────────────┘
                              │
┌─────────────────────────────▼───────────────────────────────────┐
│                    LKE Cluster                                   │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Kong Gateway │  │ Applications │  │ ArgoCD       │          │
│  │ (Ingress)    │  │ (15+ svcs)   │  │ (GitOps)     │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Redis        │  │ Sealed       │  │ Cert-Manager │          │
│  │ (In-cluster) │  │ Secrets      │  │ (TLS)        │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────┐
│ Linode Managed  │
│ PostgreSQL (HA) │
└─────────────────┘
```

## Components

| Application | Description | Sync Wave |
|-------------|-------------|-----------|
| sealed-secrets | Secret management controller | -3 |
| cert-manager | TLS certificate management | -3 |
| cert-manager-issuers | Let's Encrypt ClusterIssuers | -2 |
| redis | In-cluster Redis (HA) | -2 |
| shared-config | Shared ConfigMaps | -1 |
| kong-gateway | API Gateway with NodeBalancer | 0 |
| platform-services | All NexusGames microservices | 0 |
| ingress | Ingress rules and TLS | 1 |

## Deployment Order

ArgoCD sync waves ensure correct deployment order:

1. **Wave -3**: Infrastructure (sealed-secrets, cert-manager)
2. **Wave -2**: Dependencies (cert-issuers, redis)
3. **Wave -1**: Configuration (shared-config)
4. **Wave 0**: Applications (kong, services)
5. **Wave 1**: Routing (ingress)

## Key Differences from Azure

| Component | Azure (prod) | Linode (prod-linode) |
|-----------|--------------|----------------------|
| Secrets | Azure Key Vault + External Secrets | Sealed Secrets |
| Redis | Azure Redis Cache | In-cluster Redis (Bitnami) |
| Load Balancer | Azure LB | Linode NodeBalancer |
| Storage Class | managed-csi | linode-block-storage-retain |
| Identity | Workload Identity | Service Account |
| Database | Azure PostgreSQL | Linode Managed DB |

## Setup Instructions

### 1. Bootstrap ArgoCD

```bash
# Install ArgoCD
kubectl create namespace argocd
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

# Get admin password
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d
```

### 2. Deploy App-of-Apps

```bash
kubectl apply -f app-of-apps.yaml
```

### 3. Create Sealed Secrets

See `sealed-secrets/README.md` for instructions on creating encrypted secrets.

### 4. Verify Deployment

```bash
# Check ArgoCD apps
argocd app list

# Check pods
kubectl get pods -n applications
kubectl get pods -n redis
kubectl get pods -n cert-manager

# Check services
kubectl get svc -n applications
```

## Updating Services

1. Push changes to `prod` branch
2. ArgoCD auto-syncs within 3 minutes
3. Or trigger manual sync: `argocd app sync <app-name>`

## Rollback

```bash
# View history
argocd app history <app-name>

# Rollback to specific revision
argocd app rollback <app-name> <revision>
```

## Troubleshooting

### Check ArgoCD Sync Status
```bash
argocd app get <app-name>
argocd app logs <app-name>
```

### Check Pod Logs
```bash
kubectl logs -n applications -l app.kubernetes.io/name=<service-name>
```

### Check Sealed Secrets
```bash
kubectl get sealedsecrets -n applications
kubectl logs -n kube-system -l app.kubernetes.io/name=sealed-secrets
```

### Check NodeBalancer
```bash
kubectl get svc -n applications kong-gateway-kong-proxy
# External IP should be assigned
```
