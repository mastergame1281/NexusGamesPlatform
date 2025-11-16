# Local Kubernetes Development with Minikube

Complete guide for running NexusGames on local Kubernetes for development.

## Prerequisites

### Required
- **Minikube** (v1.30+): https://minikube.sigs.k8s.io/docs/start/
- **kubectl** (v1.28+): https://kubernetes.io/docs/tasks/tools/
- **Docker Desktop** or **Docker Engine**: https://www.docker.com/products/docker-desktop/

### Optional but Recommended
- **Skaffold** (v2.0+): https://skaffold.dev/docs/install/
- **Helm** (v3.0+): https://helm.sh/docs/intro/install/
- **k9s**: https://k9scli.io/ - Terminal UI for Kubernetes

### System Requirements
- **CPU**: 6+ cores
- **RAM**: 12GB+ available
- **Disk**: 40GB+ free space

**💡 Note:** If C: drive lacks space, see [Custom Drive Setup](CUSTOM_DRIVE_SETUP.md) to use D: drive.

---

## Quick Start

### Windows (PowerShell)

```powershell
# Optional: Use D: drive if C: has limited space
$env:MINIKUBE_HOME = "D:\.minikube"

# 1. Start Minikube cluster
.\scripts\minikube-setup.ps1

# 2. Deploy infrastructure and agents
.\scripts\deploy-agents-local.ps1

# 3. Access services
minikube service list
```

### Linux/macOS (Bash)

```bash
# 1. Make scripts executable
chmod +x scripts/*.sh

# 2. Start Minikube cluster
./scripts/minikube-setup.sh

# 3. Deploy infrastructure and agents
./scripts/deploy-agents-local.sh

# 4. Access services
minikube service list
```

---

## Architecture

### Local Kubernetes Setup

```
┌─────────────────────────────────────────────┐
│           Minikube Cluster                  │
│                                             │
│  ┌──────────────┐  ┌──────────────┐       │
│  │  Namespace:  │  │  Namespace:  │       │
│  │     data     │  │  messaging   │       │
│  │              │  │              │       │
│  │  - Postgres  │  │  - Zookeeper │       │
│  │  - Redis     │  │  - Kafka     │       │
│  └──────────────┘  │  - Kafka UI  │       │
│                     └──────────────┘       │
│                                             │
│  ┌────────────────────────────────┐        │
│  │  Namespace: applications       │        │
│  │                                │        │
│  │  - gammatrix-core   :30001    │        │
│  │  - casino-engine    :30002    │        │
│  │  - money-matrix     :30005    │        │
│  │  - partner-matrix   :30006    │        │
│  │  - data-hub         :30007    │        │
│  └────────────────────────────────┘        │
└─────────────────────────────────────────────┘
```

---

## Setup Details

### 1. Minikube Configuration

The setup script creates a cluster with:
- **6 CPUs** (configurable via `MINIKUBE_CPUS`)
- **12GB RAM** (configurable via `MINIKUBE_MEMORY`)
- **40GB disk** (configurable via `MINIKUBE_DISK`)
- **Kubernetes v1.28.3**

**Enabled Addons:**
- `ingress` - NGINX Ingress Controller
- `metrics-server` - Resource metrics
- `dashboard` - Kubernetes Dashboard
- `storage-provisioner` - Dynamic PV provisioning

### 2. Namespaces

Three namespaces are created:
- `data` - PostgreSQL, Redis
- `messaging` - Kafka, Zookeeper
- `applications` - Microservices/agents

### 3. Infrastructure Services

#### PostgreSQL
- **Image**: postgres:15-alpine
- **Databases**: Auto-creates 10 databases (gammatrix, casino, odds, etc.)
- **Storage**: 10Gi persistent volume
- **Access**: `postgres.data.svc.cluster.local:5432`
- **Credentials**: postgres/postgres (dev only)

#### Redis
- **Image**: redis:7-alpine
- **Persistence**: AOF enabled
- **Access**: `redis.data.svc.cluster.local:6379`

#### Kafka
- **Image**: confluentinc/cp-kafka:7.5.0
- **Brokers**: 1 (single node for dev)
- **Access**: `kafka.messaging.svc.cluster.local:9092`
- **Topics**: Auto-create enabled

#### Kafka UI
- **Port**: 30080 (NodePort)
- **Access**: `http://<minikube-ip>:30080`

---

## Usage

### Build and Deploy with Skaffold (Recommended)

```bash
# One-time setup, then auto-reload on code changes
skaffold dev

# Build and deploy once
skaffold run

# Build and deploy with production profile
skaffold run -p prod
```

### Manual Deployment

```bash
# Configure Docker to use Minikube's daemon
eval $(minikube docker-env)  # Linux/macOS
# OR
minikube docker-env | Invoke-Expression  # Windows PowerShell

# Build images
docker build -t nexusgames/gammatrix-core:local ./agents/gammatrix-core

# Deploy manifests
kubectl apply -f infrastructure/local/
```

### Using Kustomize

```bash
# Deploy all infrastructure
kubectl apply -k infrastructure/local/

# Preview what will be applied
kubectl kustomize infrastructure/local/
```

---

## Accessing Services

### NodePort Services

Get Minikube IP:
```bash
minikube ip
```

Access services at `http://<minikube-ip>:<nodeport>`:
- GamMatrix Core: `:30001`
- Casino Engine: `:30002`
- Kafka UI: `:30080`

### Port Forwarding

For direct localhost access:
```bash
# Forward GamMatrix Core
kubectl port-forward -n applications svc/gammatrix-core 8001:8001

# Forward Kafka UI
kubectl port-forward -n messaging svc/kafka-ui 8080:8080

# Access at http://localhost:8001 and http://localhost:8080
```

### Minikube Tunnel (LoadBalancer)

For LoadBalancer service type:
```bash
# Requires admin/sudo
minikube tunnel
```

---

## Useful Commands

### Cluster Management

```bash
# View cluster info
kubectl cluster-info

# Open Kubernetes Dashboard
minikube dashboard

# List all services with URLs
minikube service list

# SSH into Minikube node
minikube ssh

# Stop cluster (preserves state)
minikube stop

# Delete cluster
minikube delete
```

### Application Management

```bash
# View all pods
kubectl get pods -A

# View specific namespace
kubectl get all -n applications

# Watch pod status
kubectl get pods -n applications -w

# View logs
kubectl logs -f <pod-name> -n applications

# Execute command in pod
kubectl exec -it <pod-name> -n applications -- /bin/sh

# Describe resource
kubectl describe pod <pod-name> -n applications
```

### Debugging

```bash
# View events
kubectl get events -n applications --sort-by='.lastTimestamp'

# Check resource usage
kubectl top pods -n applications
kubectl top nodes

# Get pod YAML
kubectl get pod <pod-name> -n applications -o yaml

# Port forward to debug service
kubectl port-forward pod/<pod-name> -n applications 8001:8001
```

---

## Development Workflow

### Option 1: Skaffold (Fastest)

```bash
# Start development mode with hot reload
skaffold dev

# Make code changes - Skaffold auto-rebuilds and redeploys
# Press Ctrl+C to stop
```

### Option 2: Manual Iteration

```bash
# 1. Configure Docker
eval $(minikube docker-env)

# 2. Make code changes

# 3. Rebuild image
docker build -t nexusgames/gammatrix-core:local ./agents/gammatrix-core

# 4. Restart deployment
kubectl rollout restart deployment/gammatrix-core -n applications

# 5. Watch rollout
kubectl rollout status deployment/gammatrix-core -n applications

# 6. View logs
kubectl logs -f deployment/gammatrix-core -n applications
```

### Option 3: Docker Compose (Simpler)

For pure development without K8s complexity:
```bash
docker-compose -f docker-compose.agents.yml up
```

---

## Resource Management

### Scaling

```bash
# Scale deployment
kubectl scale deployment/gammatrix-core -n applications --replicas=3

# Auto-scale
kubectl autoscale deployment/gammatrix-core -n applications --min=1 --max=5 --cpu-percent=80
```

### Resource Limits

Current defaults (per pod):
- **Requests**: 250m CPU, 256Mi RAM
- **Limits**: 500m CPU, 512Mi RAM

Adjust in `infrastructure/local/agents/*.yaml`

---

## Troubleshooting

### Minikube won't start

```bash
# Delete and recreate
minikube delete
minikube start --cpus=6 --memory=12288

# Check Docker Desktop is running
docker ps
```

### Pods stuck in Pending

```bash
# Check events
kubectl describe pod <pod-name> -n applications

# Check node resources
kubectl describe node minikube

# Common issues:
# - Not enough CPU/RAM: Increase minikube resources
# - PV not bound: Check storage provisioner
```

### Image pull errors

```bash
# Ensure using Minikube Docker daemon
eval $(minikube docker-env)

# Verify image exists
docker images | grep nexusgames

# Rebuild if missing
docker build -t nexusgames/gammatrix-core:local ./agents/gammatrix-core
```

### Database connection issues

```bash
# Check PostgreSQL is running
kubectl get pods -n data

# Test connection from another pod
kubectl run -it --rm debug --image=postgres:15-alpine --restart=Never -- \
  psql -h postgres.data.svc.cluster.local -U postgres -d gammatrix

# View logs
kubectl logs -n data statefulset/postgres
```

### Kafka connection issues

```bash
# Check Kafka and Zookeeper
kubectl get pods -n messaging

# View Kafka logs
kubectl logs -n messaging deployment/kafka

# Test from Kafka UI
# Open http://<minikube-ip>:30080
```

---

## Performance Tips

### Speed up builds
```bash
# Use BuildKit
export DOCKER_BUILDKIT=1

# Multi-stage build caching
docker build --cache-from nexusgames/gammatrix-core:latest ...
```

### Faster deployments
```bash
# Disable PVC for dev (use emptyDir)
# Already configured in local manifests

# Use imagePullPolicy: IfNotPresent
# Already set in manifests
```

### Resource optimization
```bash
# Reduce replicas for dev
# Single replica is default in local setup

# Disable resource-heavy features
# Monitoring, tracing disabled by default
```

---

## Cleanup

### Stop everything but keep cluster
```bash
kubectl delete namespace applications
minikube stop
```

### Complete cleanup
```bash
# Delete cluster
minikube delete

# Remove Docker images
docker rmi $(docker images 'nexusgames/*' -q)

# Clean volumes
docker volume prune
```

---

## Comparison: Docker Compose vs Minikube

| Feature | Docker Compose | Minikube K8s |
|---------|----------------|--------------|
| **Startup Time** | Fast (~30s) | Slower (~2-3min) |
| **Resource Usage** | Lower | Higher |
| **Production Parity** | Low | High |
| **Learning Curve** | Easy | Moderate |
| **Hot Reload** | Native | Needs Skaffold |
| **Networking** | Simple | K8s-like (realistic) |
| **Best For** | Quick dev, testing | K8s config testing, staging |

**Recommendation**:
- Daily development: **Docker Compose**
- Testing K8s configs: **Minikube**
- CI/CD validation: **Minikube**

---

## Next Steps

1. ✅ Set up local Kubernetes with Minikube
2. 📦 Deploy and test microservices
3. 🔍 Monitor with Kafka UI and k9s
4. 🧪 Test service communication
5. 📊 Add Prometheus/Grafana (optional)
6. 🚀 Deploy to cloud K8s (GKE/EKS/AKS)

---

## Additional Resources

- [Minikube Documentation](https://minikube.sigs.k8s.io/docs/)
- [Kubectl Cheat Sheet](https://kubernetes.io/docs/reference/kubectl/cheatsheet/)
- [Skaffold Documentation](https://skaffold.dev/docs/)
- [Docker Compose vs K8s](https://kubernetes.io/docs/tasks/configure-pod-container/)

---

**Questions or Issues?**
- Check the main [README.md](../README.md)
- Review production setup in [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md)
