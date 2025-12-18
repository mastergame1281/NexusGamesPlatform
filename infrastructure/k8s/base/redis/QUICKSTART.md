# Redis Quick Start Guide

One-page reference for deploying and managing Redis on AKS.

## Deploy

### Staging (1 pod, no persistence)
```bash
kubectl apply -k infrastructure/k8s/overlays/staging/redis
```

### Production (3 pods, HA, persistence)
```bash
# Create password secret first
kubectl create secret generic redis-secret \
  --from-literal=redis-password="$(openssl rand -base64 32)" \
  -n data

kubectl apply -k infrastructure/k8s/overlays/production/redis
```

## Connect

### From Application (Environment Variables)

**Staging**:
```yaml
env:
- name: REDIS_HOST
  value: "staging-redis-client.data.svc.cluster.local"
- name: REDIS_PORT
  value: "6379"
```

**Production**:
```yaml
env:
- name: REDIS_HOST
  value: "prod-redis-client.data.svc.cluster.local"
- name: REDIS_PORT
  value: "6379"
- name: REDIS_PASSWORD
  valueFrom:
    secretKeyRef:
      name: redis-secret
      key: redis-password
```

### From Redis CLI

**Staging**:
```bash
kubectl run -it --rm redis-cli --image=redis:7.2-alpine --restart=Never -n applications -- \
  redis-cli -h staging-redis-client.data.svc.cluster.local
```

**Production**:
```bash
REDIS_PASSWORD=$(kubectl get secret redis-secret -n data -o jsonpath='{.data.redis-password}' | base64 -d)

kubectl run -it --rm redis-cli --image=redis:7.2-alpine --restart=Never -n applications -- \
  redis-cli -h prod-redis-client.data.svc.cluster.local -a "$REDIS_PASSWORD"
```

## Check Status

```bash
# Pods
kubectl get pods -n data -l app=redis

# Services
kubectl get svc -n data -l app=redis

# PVCs
kubectl get pvc -n data

# Events
kubectl get events -n data --sort-by='.lastTimestamp' | grep redis
```

## Common Commands

### Health Check
```bash
# Staging
kubectl exec -n data staging-redis-0 -- redis-cli ping

# Production
REDIS_PASSWORD=$(kubectl get secret redis-secret -n data -o jsonpath='{.data.redis-password}' | base64 -d)
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" ping
```

### Memory Info
```bash
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" INFO memory
```

### Replication Status
```bash
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" INFO replication
```

### Key Count
```bash
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" DBSIZE
```

### Slow Queries
```bash
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" SLOWLOG GET 10
```

## Scale

```bash
# Scale up
kubectl scale statefulset prod-redis -n data --replicas=5

# Scale down
kubectl scale statefulset prod-redis -n data --replicas=3
```

## Backup

```bash
# Trigger save
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" BGSAVE

# Download
kubectl cp data/prod-redis-0:/data/dump.rdb ./backup-$(date +%Y%m%d).rdb
```

## Restore

```bash
# Stop Redis
kubectl scale statefulset prod-redis -n data --replicas=0

# Upload backup
kubectl cp ./backup.rdb data/prod-redis-0:/data/dump.rdb

# Start Redis
kubectl scale statefulset prod-redis -n data --replicas=3
```

## Logs

```bash
# All Redis logs
kubectl logs -n data -l app=redis -c redis --tail=100 -f

# Specific pod
kubectl logs -n data prod-redis-0 -c redis --tail=100 -f

# Exporter logs
kubectl logs -n data prod-redis-0 -c redis-exporter --tail=50
```

## Metrics

```bash
# Port forward
kubectl port-forward -n data prod-redis-0 9121:9121

# View metrics
curl http://localhost:9121/metrics
```

## Troubleshooting

### Pod won't start
```bash
kubectl describe pod prod-redis-0 -n data
kubectl logs prod-redis-0 -n data -c redis
kubectl get events -n data --sort-by='.lastTimestamp'
```

### Connection refused
```bash
kubectl get endpoints prod-redis-client -n data
kubectl describe networkpolicy prod-redis-network-policy -n data
```

### High memory
```bash
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" INFO memory
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" CONFIG GET maxmemory
```

### Replication broken
```bash
for i in 0 1 2; do
  echo "=== prod-redis-$i ==="
  kubectl exec -n data prod-redis-$i -- redis-cli -a "$REDIS_PASSWORD" ROLE
done
```

## Delete

### Staging
```bash
kubectl delete -k infrastructure/k8s/overlays/staging/redis
```

### Production
```bash
# Backup first!
kubectl delete -k infrastructure/k8s/overlays/production/redis

# Delete PVCs (data will be lost!)
kubectl delete pvc -n data -l app=redis
```

## Resource Usage

| Environment | Replicas | CPU/pod | Memory/pod | Storage/pod | Total Cost/month |
|-------------|----------|---------|------------|-------------|------------------|
| Staging     | 1        | 50m     | 128Mi      | 500Mi       | $5-10            |
| Production  | 3        | 200m    | 512Mi      | 10Gi        | $150-200         |

## Connection Strings

| Environment | Host | Port | Password |
|-------------|------|------|----------|
| Staging | `staging-redis-client.data.svc.cluster.local` | 6379 | None |
| Production | `prod-redis-client.data.svc.cluster.local` | 6379 | From secret |

## Scripts

| Script | Purpose |
|--------|---------|
| `deploy.sh [env]` | Automated deployment |
| `validate.sh [env]` | Health checks (15+ tests) |
| `benchmark.sh [env]` | Performance testing |

## Documentation

| Document | Description |
|----------|-------------|
| `README.md` | Complete documentation (8000+ words) |
| `DEPLOYMENT-GUIDE.md` | Step-by-step deployment guide |
| `IMPLEMENTATION-SUMMARY.md` | Architecture and design decisions |
| `QUICKSTART.md` | This file - one-page reference |

## Support

1. Run validation: `./validate.sh [staging|production]`
2. Check logs: `kubectl logs -n data -l app=redis -c redis`
3. Review events: `kubectl get events -n data --sort-by='.lastTimestamp'`
4. See full docs: [README.md](README.md)

---

**TIP**: Bookmark this page for quick reference!
