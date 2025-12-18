# Redis Deployment Guide for AKS

Quick-start guide for deploying Redis to Azure Kubernetes Service (AKS).

## Prerequisites

1. **AKS Cluster**: Running Kubernetes 1.27+
2. **kubectl**: Configured with cluster access
3. **Storage**: Azure managed disk storage class
4. **Permissions**: Cluster-admin or namespace-admin rights

## Quick Deployment

### Staging Environment

Deploy single-node Redis without persistence (for development/testing):

```bash
# Deploy
./deploy.sh staging

# Validate
./validate.sh staging

# Test connectivity
kubectl run redis-test --rm -it --image=redis:7.2-alpine --restart=Never -n applications -- \
  redis-cli -h staging-redis-client.data.svc.cluster.local ping
```

**Connection String**:
```
redis://staging-redis-client.data.svc.cluster.local:6379
```

### Production Environment

Deploy 3-node Redis cluster with persistence and HA:

```bash
# IMPORTANT: Create Redis password secret first
kubectl create secret generic redis-secret \
  --from-literal=redis-password="$(openssl rand -base64 32)" \
  -n data

# Deploy
./deploy.sh production

# Validate
./validate.sh production

# Test connectivity
kubectl run redis-test --rm -it --image=redis:7.2-alpine --restart=Never -n applications -- \
  redis-cli -h prod-redis-client.data.svc.cluster.local -a YOUR_PASSWORD ping
```

**Connection String**:
```
redis://prod-redis-client.data.svc.cluster.local:6379
# Password stored in kubernetes secret 'redis-secret'
```

## Manual Deployment

### 1. Create Namespace

```bash
kubectl create namespace data
```

### 2. Deploy Redis

**Staging**:
```bash
kubectl apply -k infrastructure/k8s/overlays/staging/redis
```

**Production**:
```bash
# Create secret first
kubectl create secret generic redis-secret \
  --from-literal=redis-password='your-secure-password' \
  -n data

# Deploy
kubectl apply -k infrastructure/k8s/overlays/production/redis
```

### 3. Verify Deployment

```bash
# Check pods
kubectl get pods -n data -l app=redis -w

# Check services
kubectl get svc -n data -l app=redis

# Check PVCs
kubectl get pvc -n data

# Check logs
kubectl logs -n data -l app=redis -c redis --tail=50
```

### 4. Test Connectivity

**Staging**:
```bash
kubectl exec -n data staging-redis-0 -- redis-cli ping
```

**Production**:
```bash
# Get password
REDIS_PASSWORD=$(kubectl get secret redis-secret -n data -o jsonpath='{.data.redis-password}' | base64 -d)

# Test
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" ping
```

## Configuration

### Environment Variables

Add to your application deployments:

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

### Resource Requests/Limits

Current settings per environment:

| Environment | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
|-------------|-------------|-----------|----------------|--------------|---------|
| Staging     | 50m         | 200m      | 128Mi          | 256Mi        | 500Mi   |
| Production  | 200m        | 1000m     | 512Mi          | 1Gi          | 10Gi    |

Adjust in overlay patches if needed.

## Post-Deployment

### 1. Enable Monitoring

Production includes ServiceMonitor for Prometheus:

```bash
# Check ServiceMonitor
kubectl get servicemonitor -n data

# View metrics
kubectl port-forward -n data prod-redis-0 9121:9121
curl http://localhost:9121/metrics
```

### 2. Create Backup Policy

For production with Velero:

```bash
# Create schedule
velero schedule create redis-daily \
  --schedule="0 2 * * *" \
  --include-namespaces data \
  --selector app=redis
```

### 3. Configure Alerts

Example Prometheus alerts:

```yaml
- alert: RedisDown
  expr: redis_up == 0
  for: 5m
  annotations:
    summary: "Redis instance is down"

- alert: RedisHighMemory
  expr: redis_memory_used_bytes / redis_memory_max_bytes > 0.9
  for: 5m
  annotations:
    summary: "Redis memory usage > 90%"

- alert: RedisReplicationBroken
  expr: redis_connected_slaves < 2
  for: 5m
  annotations:
    summary: "Redis replication broken"
```

## Common Operations

### Scale Redis Cluster

```bash
# Scale to 5 replicas (production only)
kubectl scale statefulset prod-redis -n data --replicas=5

# Wait for new pods
kubectl wait --for=condition=ready pod -l app=redis -n data --timeout=300s
```

### Restart Redis

```bash
# Rolling restart (zero downtime)
kubectl rollout restart statefulset/prod-redis -n data

# Monitor rollout
kubectl rollout status statefulset/prod-redis -n data
```

### View Logs

```bash
# All Redis logs
kubectl logs -n data -l app=redis -c redis --tail=100 -f

# Specific pod
kubectl logs -n data prod-redis-0 -c redis --tail=100 -f

# Redis exporter logs
kubectl logs -n data prod-redis-0 -c redis-exporter --tail=100 -f
```

### Execute Redis Commands

```bash
# Staging (no password)
kubectl exec -n data staging-redis-0 -- redis-cli INFO server

# Production (with password)
REDIS_PASSWORD=$(kubectl get secret redis-secret -n data -o jsonpath='{.data.redis-password}' | base64 -d)
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" INFO server
```

### Backup Redis Data

```bash
# Manual backup
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" BGSAVE

# Wait for save to complete
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" LASTSAVE

# Copy RDB file
kubectl cp data/prod-redis-0:/data/dump.rdb ./redis-backup-$(date +%Y%m%d).rdb
```

## Troubleshooting

### Pods Not Starting

```bash
# Check pod status
kubectl describe pod prod-redis-0 -n data

# Check events
kubectl get events -n data --sort-by='.lastTimestamp' | grep redis

# Check PVC
kubectl describe pvc redis-data-prod-redis-0 -n data
```

### Connection Refused

```bash
# Check service endpoints
kubectl get endpoints prod-redis-client -n data

# Test from another pod
kubectl run redis-test --rm -it --image=redis:7.2-alpine --restart=Never -n applications -- \
  redis-cli -h prod-redis-client.data.svc.cluster.local -a "$REDIS_PASSWORD" ping

# Check network policy
kubectl describe networkpolicy prod-redis-network-policy -n data
```

### High Memory Usage

```bash
# Check memory stats
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" INFO memory

# Check key count
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" DBSIZE

# Check eviction stats
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" INFO stats | grep evicted_keys
```

### Replication Issues

```bash
# Check replication on all pods
for i in 0 1 2; do
  echo "=== prod-redis-$i ==="
  kubectl exec -n data prod-redis-$i -- redis-cli -a "$REDIS_PASSWORD" ROLE
done

# Force resync
kubectl exec -n data prod-redis-1 -- redis-cli -a "$REDIS_PASSWORD" REPLICAOF \
  prod-redis-0.prod-redis-headless.data.svc.cluster.local 6379
```

## Performance Testing

Run benchmark:

```bash
# Staging
./benchmark.sh staging 10000 50

# Production (careful!)
./benchmark.sh production 10000 50
```

## Cleanup

### Remove Staging

```bash
kubectl delete -k infrastructure/k8s/overlays/staging/redis
```

### Remove Production

```bash
# Backup data first!
kubectl delete -k infrastructure/k8s/overlays/production/redis

# Remove PVCs (data will be lost!)
kubectl delete pvc -n data -l app=redis
```

## Security Best Practices

1. **Use Strong Passwords**: Generate with `openssl rand -base64 32`
2. **External Secrets**: Integrate with Azure Key Vault or External Secrets Operator
3. **TLS Encryption**: Add TLS termination with cert-manager
4. **Network Policies**: Restrict access to only necessary namespaces
5. **Pod Security**: Enforce restricted Pod Security Standards
6. **Regular Updates**: Keep Redis version current with security patches

## Migration from Azure Redis Cache

```bash
# 1. Export from Azure Redis Cache
redis-cli -h your-redis.redis.cache.windows.net -a <key> --rdb dump.rdb

# 2. Import to AKS Redis
kubectl cp dump.rdb data/prod-redis-0:/data/dump.rdb

# 3. Restart Redis
kubectl delete pod prod-redis-0 -n data

# 4. Verify
kubectl exec -n data prod-redis-0 -- redis-cli -a "$REDIS_PASSWORD" DBSIZE
```

## Support

For issues or questions:
1. Check logs: `kubectl logs -n data -l app=redis -c redis`
2. Run validation: `./validate.sh [environment]`
3. Check events: `kubectl get events -n data --sort-by='.lastTimestamp'`
4. Review [README.md](README.md) for detailed documentation
