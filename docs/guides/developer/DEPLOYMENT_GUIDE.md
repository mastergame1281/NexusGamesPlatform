# NexusGames Infrastructure Deployment Guide

## Prerequisites

### Required Tools
```bash
# kubectl (Kubernetes CLI)
curl -LO "https://dl.k8s.io/release/v1.29.0/bin/linux/amd64/kubectl"
chmod +x kubectl && sudo mv kubectl /usr/local/bin/

# Helm (Kubernetes package manager)
curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash

# ArgoCD CLI (GitOps)
curl -sSL -o argocd https://github.com/argoproj/argo-cd/releases/download/v2.10.0/argocd-linux-amd64
chmod +x argocd && sudo mv argocd /usr/local/bin/

# cert-manager (SSL/TLS automation)
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.14.0/cert-manager.yaml
```

### Cloud Provider Setup

#### AWS EKS
```bash
# Install eksctl
curl --silent --location "https://github.com/weaveworks/eksctl/releases/latest/download/eksctl_$(uname -s)_amd64.tar.gz" | tar xz -C /tmp
sudo mv /tmp/eksctl /usr/local/bin

# Create EKS cluster
eksctl create cluster \
  --name nexusgames-prod \
  --version 1.29 \
  --region us-east-1 \
  --nodegroup-name standard-workers \
  --node-type m5.2xlarge \
  --nodes 3 \
  --nodes-min 3 \
  --nodes-max 20 \
  --managed \
  --with-oidc \
  --ssh-access \
  --ssh-public-key ~/.ssh/id_rsa.pub
```

#### GCP GKE
```bash
# Create GKE cluster
gcloud container clusters create nexusgames-prod \
  --region us-central1 \
  --machine-type n2-standard-8 \
  --num-nodes 3 \
  --enable-autoscaling \
  --min-nodes 3 \
  --max-nodes 20 \
  --enable-autorepair \
  --enable-autoupgrade \
  --cluster-version 1.29
```

#### Azure AKS
```bash
# Create AKS cluster
az aks create \
  --resource-group nexusgames-rg \
  --name nexusgames-prod \
  --node-count 3 \
  --node-vm-size Standard_D8s_v3 \
  --enable-cluster-autoscaler \
  --min-count 3 \
  --max-count 20 \
  --kubernetes-version 1.29.0 \
  --network-plugin azure \
  --enable-managed-identity
```

---

## Step 1: Configure kubectl Context

```bash
# Verify cluster connection
kubectl cluster-info
kubectl get nodes

# Create a separate context for production
kubectl config set-context nexusgames-prod \
  --cluster=your-cluster-name \
  --user=your-user-name \
  --namespace=nexusgames-prod
```

---

## Step 2: Create Secrets

### PostgreSQL Credentials
```bash
kubectl create secret generic postgres-credentials \
  --from-literal=username=nexusgames \
  --from-literal=password='YOUR_STRONG_PASSWORD' \
  --from-literal=replication-password='YOUR_REPLICATION_PASSWORD' \
  --from-literal=connection-string='postgresql://nexusgames:YOUR_STRONG_PASSWORD@postgres.data.svc.cluster.local:5432/nexusgames' \
  --from-literal=casino-db-url='postgresql://nexusgames:YOUR_STRONG_PASSWORD@postgres.data.svc.cluster.local:5432/casino' \
  --from-literal=money-db-url='postgresql://nexusgames:YOUR_STRONG_PASSWORD@postgres.data.svc.cluster.local:5432/money' \
  --namespace=data
```

### Redis Credentials
```bash
kubectl create secret generic redis-credentials \
  --from-literal=password='YOUR_REDIS_PASSWORD' \
  --from-literal=connection-string='redis://:YOUR_REDIS_PASSWORD@redis.data.svc.cluster.local:6379' \
  --namespace=data
```

### AWS Credentials (for backups)
```bash
kubectl create secret generic aws-credentials \
  --from-literal=access-key-id='YOUR_AWS_ACCESS_KEY' \
  --from-literal=secret-access-key='YOUR_AWS_SECRET_KEY' \
  --namespace=data
```

### Application Secrets
```bash
kubectl create secret generic game-provider-keys \
  --from-literal=api-key='YOUR_GAME_PROVIDER_API_KEY' \
  --namespace=nexusgames-prod

kubectl create secret generic payment-gateway-keys \
  --from-literal=api-key='YOUR_PAYMENT_GATEWAY_KEY' \
  --namespace=nexusgames-prod

kubectl create secret generic encryption-keys \
  --from-literal=master-key='YOUR_ENCRYPTION_MASTER_KEY' \
  --namespace=nexusgames-prod
```

---

## Step 3: Deploy Infrastructure

### 3.1 Create Namespaces
```bash
kubectl apply -f infrastructure/kubernetes/namespaces/namespaces.yaml
kubectl apply -f infrastructure/kubernetes/namespaces/resource-quotas.yaml
```

### 3.2 Create Storage Classes
```bash
kubectl apply -f infrastructure/kubernetes/storage/storage-classes.yaml
```

### 3.3 Deploy Network Policies
```bash
kubectl apply -f infrastructure/kubernetes/networking/network-policies.yaml
```

### 3.4 Deploy Data Layer

#### PostgreSQL
```bash
# Create PostgreSQL init scripts
kubectl create configmap postgres-init-scripts \
  --from-file=infrastructure/postgres/init-multiple-databases.sh \
  --namespace=data

# Deploy PostgreSQL HA
kubectl apply -f infrastructure/kubernetes/data/postgres/postgresql-ha.yaml

# Wait for PostgreSQL to be ready
kubectl wait --for=condition=ready pod -l app=postgres,role=primary -n data --timeout=300s

# Deploy PgBouncer
kubectl apply -f infrastructure/kubernetes/data/postgres/pgbouncer.yaml

# Deploy backup CronJob
kubectl apply -f infrastructure/kubernetes/data/postgres/backup-cronjob.yaml
```

#### Redis Sentinel
```bash
kubectl apply -f infrastructure/kubernetes/data/redis/redis-sentinel.yaml

# Wait for Redis to be ready
kubectl wait --for=condition=ready pod -l app=redis -n data --timeout=300s
```

### 3.5 Deploy NGINX Ingress Controller
```bash
# Create ingress-nginx namespace
kubectl create namespace ingress-nginx

# Install NGINX Ingress
helm upgrade --install ingress-nginx ingress-nginx \
  --repo https://kubernetes.github.io/ingress-nginx \
  --namespace ingress-nginx \
  --set controller.metrics.enabled=true \
  --set controller.podAnnotations."prometheus\.io/scrape"=true \
  --set controller.podAnnotations."prometheus\.io/port"=10254
```

### 3.6 Install cert-manager (if not already installed)
```bash
# Install cert-manager
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.14.0/cert-manager.yaml

# Wait for cert-manager
kubectl wait --for=condition=ready pod -l app.kubernetes.io/instance=cert-manager -n cert-manager --timeout=300s

# Apply ClusterIssuers
kubectl apply -f infrastructure/kubernetes/networking/ingress.yaml
```

---

## Step 4: Deploy Microservices

### 4.1 Using kubectl (Base Manifests)
```bash
# Deploy GamMatrix Core
kubectl apply -f infrastructure/kubernetes/base/gammatrix-core.yaml

# Deploy Casino Engine
kubectl apply -f infrastructure/kubernetes/base/casino-engine.yaml

# Deploy Money Matrix
kubectl apply -f infrastructure/kubernetes/base/money-matrix.yaml

# Verify deployments
kubectl get deployments -n nexusgames-prod
kubectl get pods -n nexusgames-prod
kubectl get hpa -n nexusgames-prod
```

### 4.2 Using Helm (Recommended)

First, create values files for each service:

**values-gammatrix.yaml:**
```yaml
image:
  repository: ghcr.io/nexusgames/gammatrix-core
  tag: latest

replicaCount: 3

service:
  port: 8001
  targetPort: 8001

ingress:
  enabled: true
  hosts:
    - host: api.nexusgames.io
      paths:
        - path: /api/v1/core
          pathType: Prefix

env:
  - name: AGENT_NAME
    value: gammatrix-core
  - name: API_PORT
    value: "8001"

envFrom:
  - secretRef:
      name: postgres-credentials
  - secretRef:
      name: redis-credentials
```

Deploy with Helm:
```bash
# Install GamMatrix Core
helm install gammatrix-core infrastructure/helm/nexusgames-service \
  --namespace nexusgames-prod \
  --values values-gammatrix.yaml

# Install Casino Engine
helm install casino-engine infrastructure/helm/nexusgames-service \
  --namespace nexusgames-prod \
  --values values-casino.yaml

# Install Money Matrix
helm install money-matrix infrastructure/helm/nexusgames-service \
  --namespace nexusgames-prod \
  --values values-money.yaml
```

---

## Step 5: Configure Ingress & DNS

### 5.1 Get LoadBalancer IP
```bash
kubectl get svc -n ingress-nginx
# Note the EXTERNAL-IP of ingress-nginx-controller
```

### 5.2 Configure DNS
Point your domains to the LoadBalancer IP:
```
A    api.nexusgames.io        -> EXTERNAL-IP
A    ws.nexusgames.io         -> EXTERNAL-IP
A    nexusgames.io            -> EXTERNAL-IP
CNAME www.nexusgames.io       -> nexusgames.io
```

### 5.3 Apply Ingress
```bash
kubectl apply -f infrastructure/kubernetes/networking/ingress.yaml

# Wait for certificates
kubectl get certificate -n nexusgames-prod --watch
```

---

## Step 6: Verify Deployment

### Health Checks
```bash
# Check all pods are running
kubectl get pods --all-namespaces

# Check services
kubectl get svc -n nexusgames-prod
kubectl get svc -n data

# Check ingress
kubectl get ingress -n nexusgames-prod

# Check certificates
kubectl get certificate -n nexusgames-prod
```

### Test Endpoints
```bash
# Health check
curl https://api.nexusgames.io/api/v1/core/health

# Metrics
curl https://api.nexusgames.io/api/v1/core/metrics

# Database connection
kubectl exec -n data postgres-primary-0 -- psql -U nexusgames -c "SELECT 1"

# Redis connection
kubectl exec -n data redis-0 -- redis-cli -a YOUR_REDIS_PASSWORD ping
```

### Check Logs
```bash
# Service logs
kubectl logs -n nexusgames-prod -l app=gammatrix-core --tail=100 -f

# Database logs
kubectl logs -n data -l app=postgres,role=primary --tail=100 -f

# Redis logs
kubectl logs -n data -l app=redis --tail=100 -f
```

---

## Step 7: Set Up CI/CD

### 7.1 Configure GitHub Secrets
```bash
# Repository secrets needed:
# - KUBE_CONFIG_DEV
# - KUBE_CONFIG_STAGING
# - KUBE_CONFIG_PROD
# - ARGOCD_SERVER
# - ARGOCD_AUTH_TOKEN
# - SONAR_TOKEN
# - SONAR_HOST_URL
# - SLACK_WEBHOOK
# - COSIGN_KEY
```

### 7.2 Push to Trigger CI
```bash
git add .
git commit -m "feat: initial infrastructure setup"
git push origin develop

# CI will automatically run on push
```

---

## Step 8: Monitoring Setup (Week 2)

### Install Prometheus Stack
```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

helm install prometheus prometheus-community/kube-prometheus-stack \
  --namespace monitoring \
  --create-namespace \
  --set prometheus.prometheusSpec.retention=30d \
  --set prometheus.prometheusSpec.storageSpec.volumeClaimTemplate.spec.resources.requests.storage=200Gi
```

### Install Grafana Dashboards
```bash
# Access Grafana
kubectl port-forward -n monitoring svc/prometheus-grafana 3000:80

# Default credentials: admin / prom-operator
# Import dashboard IDs: 1860, 6417, 7362, 9628
```

---

## Scaling Operations

### Manual Scaling
```bash
# Scale a deployment
kubectl scale deployment/gammatrix-core --replicas=10 -n nexusgames-prod

# Scale HPA limits
kubectl patch hpa gammatrix-core-hpa -n nexusgames-prod \
  -p '{"spec":{"minReplicas":5,"maxReplicas":100}}'
```

### Node Scaling
```bash
# AWS EKS
eksctl scale nodegroup --cluster=nexusgames-prod --name=standard-workers --nodes=10

# GCP GKE
gcloud container clusters resize nexusgames-prod --num-nodes=10 --region=us-central1

# Azure AKS
az aks nodepool scale \
  --resource-group nexusgames-rg \
  --cluster-name nexusgames-prod \
  --name nodepool1 \
  --node-count 10
```

---

## Backup & Restore

### Manual Backup
```bash
# Trigger manual PostgreSQL backup
kubectl create job --from=cronjob/postgres-backup manual-backup-$(date +%Y%m%d-%H%M%S) -n data
```

### Restore from Backup
```bash
# List available backups
aws s3 ls s3://nexusgames-backups/postgres/

# Update restore job with backup file name
# Edit: infrastructure/kubernetes/data/postgres/backup-cronjob.yaml
# Update BACKUP_FILE environment variable

# Run restore
kubectl apply -f infrastructure/kubernetes/data/postgres/backup-cronjob.yaml
kubectl create job postgres-restore-$(date +%Y%m%d) --from=job/postgres-restore -n data
```

---

## Troubleshooting

### Pod not starting
```bash
# Describe pod
kubectl describe pod POD_NAME -n NAMESPACE

# Check events
kubectl get events -n NAMESPACE --sort-by='.lastTimestamp'

# Check logs
kubectl logs POD_NAME -n NAMESPACE --previous
```

### Service not accessible
```bash
# Check service endpoints
kubectl get endpoints SERVICE_NAME -n NAMESPACE

# Check network policies
kubectl get networkpolicies -n NAMESPACE

# Test from another pod
kubectl run test-pod --rm -it --image=busybox -n NAMESPACE -- sh
wget -O- http://SERVICE_NAME:PORT
```

### Database connection issues
```bash
# Check PostgreSQL status
kubectl exec -n data postgres-primary-0 -- psql -U nexusgames -c "SELECT 1"

# Check replication
kubectl exec -n data postgres-primary-0 -- psql -U nexusgames -c "SELECT * FROM pg_stat_replication"

# Check PgBouncer
kubectl logs -n data -l app=pgbouncer --tail=100
```

---

## Useful Commands

```bash
# Get all resources in a namespace
kubectl get all -n nexusgames-prod

# Watch pod status
kubectl get pods -n nexusgames-prod --watch

# Get resource usage
kubectl top nodes
kubectl top pods -n nexusgames-prod

# Restart deployment (rolling restart)
kubectl rollout restart deployment/gammatrix-core -n nexusgames-prod

# Check rollout status
kubectl rollout status deployment/gammatrix-core -n nexusgames-prod

# Rollback deployment
kubectl rollout undo deployment/gammatrix-core -n nexusgames-prod

# Execute command in pod
kubectl exec -it POD_NAME -n NAMESPACE -- bash

# Port forward for local testing
kubectl port-forward -n nexusgames-prod svc/gammatrix-core 8001:8001

# Copy files from/to pod
kubectl cp LOCAL_FILE NAMESPACE/POD_NAME:/path/in/pod
kubectl cp NAMESPACE/POD_NAME:/path/in/pod LOCAL_FILE
```

---

## Security Checklist

- [x] Network policies enabled
- [x] Pod security contexts configured
- [x] Non-root containers
- [x] Resource limits set
- [x] Secrets encrypted at rest
- [x] TLS/SSL enabled
- [x] RBAC configured
- [x] Image scanning enabled
- [ ] Vault for secrets (Week 2)
- [ ] OPA policies (Week 3)
- [ ] Security auditing (Week 4)

---

## Performance Optimization

### Database
- ✅ Connection pooling (PgBouncer)
- ✅ Read replicas
- ✅ Optimized PostgreSQL config
- ⏳ Query optimization
- ⏳ Index optimization

### Caching
- ✅ Redis Sentinel HA
- ✅ LRU eviction policy
- ⏳ Cache warming strategies
- ⏳ Cache invalidation patterns

### Application
- ✅ Horizontal auto-scaling
- ✅ Resource limits
- ⏳ Connection pooling
- ⏳ Circuit breakers
- ⏳ Rate limiting per service

---

## Support & Maintenance

### Regular Tasks
- Daily: Check pod health, review logs
- Weekly: Review metrics, check backups
- Monthly: Security updates, cost optimization
- Quarterly: Disaster recovery test, capacity planning

### On-Call Procedures
1. Check AlertManager for active alerts
2. Review Grafana dashboards
3. Check pod/node status
4. Review recent deployments
5. Check logs for errors
6. Escalate if needed

---

**For questions or issues, contact: devops@nexusgames.io**
