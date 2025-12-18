# Redis Cluster for NexusGames Platform

Production-ready Redis deployment for AKS with high availability, persistence, and monitoring.

## Overview

This Redis deployment provides a self-managed Redis cluster with the following features:

- **High Availability**: 3-node StatefulSet with pod anti-affinity
- **Data Persistence**: Persistent volumes with RDB and AOF
- **Monitoring**: Integrated Prometheus metrics exporter
- **Security**: Network policies, pod security standards, read-only root filesystem
- **Multi-environment**: Separate overlays for staging and production

## Architecture

### Components

1. **StatefulSet**: Manages Redis pods with stable network identities
2. **Headless Service**: Enables direct pod-to-pod communication for replication
3. **Client Service**: Load-balanced service for application connections
4. **ConfigMap**: Redis configuration with production-optimized settings
5. **PodDisruptionBudget**: Ensures minimum availability during disruptions
6. **NetworkPolicy**: Restricts network access to authorized namespaces

### Storage

- **Production**: 10Gi managed-premium SSD with RDB + AOF persistence
- **Staging**: 500Mi managed disk, no persistence (save resources)

### Resources

#### Production (per pod)
- CPU: 200m requests, 1000m limits
- Memory: 512Mi requests, 1Gi limits
- Storage: 10Gi persistent volume

#### Staging (per pod)
- CPU: 50m requests, 200m limits
- Memory: 128Mi requests, 256Mi limits
- Storage: 500Mi persistent volume

## Deployment

### Prerequisites

1. AKS cluster with Kubernetes 1.27+
2. kubectl configured with cluster access
3. kustomize 5.0+ (or kubectl with built-in kustomize)
4. Storage class `managed-premium` available

### Deploy to Staging

```bash
# Deploy staging Redis (single node, no persistence)
kubectl apply -k infrastructure/k8s/overlays/staging/redis

# Verify deployment
kubectl get statefulset -n data
kubectl get pods -n data -l app=redis
kubectl get pvc -n data
kubectl get svc -n data -l app=redis
```

### Deploy to Production

```bash
# IMPORTANT: Update Redis password before deploying to production
# Use External Secrets Operator or Azure Key Vault integration

# Deploy production Redis (3 nodes with persistence)
kubectl apply -k infrastructure/k8s/overlays/production/redis

# Verify deployment
kubectl get statefulset -n data
kubectl get pods -n data -l app=redis,environment=production
kubectl get pvc -n data
kubectl get svc -n data -l app=redis
kubectl get pdb -n data

# Check Redis replication status
kubectl exec -n data prod-redis-0 -- redis-cli INFO replication
```

## Configuration

### Redis Settings

Key configuration parameters in `configmap.yaml`:

```yaml
maxmemory: 256mb (staging) / 896mb (production)
maxmemory-policy: allkeys-lru
save: 900 1, 300 10, 60 10000 (RDB snapshots)
appendonly: yes (production) / no (staging)
appendfsync: everysec
```

### Persistence Strategy

#### Production
- **RDB Snapshots**: Every 15 min (1 change), 5 min (10 changes), 1 min (10k changes)
- **AOF (Append-Only File)**: fsync every second
- **Hybrid**: RDB preamble with AOF for optimal recovery

#### Staging
- **No Persistence**: Disabled to save resources
- **In-Memory Only**: Data lost on pod restart

### High Availability

#### Production
- **Replicas**: 3 pods across availability zones
- **Pod Anti-Affinity**: Required on hostname and zone
- **PodDisruptionBudget**: Minimum 2 pods available
- **Replication**: min-replicas-to-write: 1

#### Staging
- **Replicas**: 1 pod
- **No HA**: Single point of failure (acceptable for staging)

## Service Discovery

### Connection Strings

#### From Applications (ClusterIP Service)
```
redis://redis-client.data.svc.cluster.local:6379
redis://prod-redis-client.data.svc.cluster.local:6379 (production)
redis://staging-redis-client.data.svc.cluster.local:6379 (staging)
```

#### Direct Pod Access (StatefulSet)
```
redis-0.redis-headless.data.svc.cluster.local:6379
redis-1.redis-headless.data.svc.cluster.local:6379
redis-2.redis-headless.data.svc.cluster.local:6379
```

### Environment Variables

```yaml
env:
- name: REDIS_HOST
  value: "redis-client.data.svc.cluster.local"
- name: REDIS_PORT
  value: "6379"
- name: REDIS_PASSWORD
  valueFrom:
    secretKeyRef:
      name: redis-secret
      key: redis-password
```

## Security

### Authentication

Production uses password authentication:

```bash
# Connect with password
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD ping

# Store password in secret
kubectl create secret generic redis-secret \
  --from-literal=redis-password='your-secure-password' \
  -n data
```

**IMPORTANT**: Replace the default password with External Secrets Operator or Azure Key Vault.

### Network Policies

Ingress allowed from:
- `applications` namespace (port 6379)
- `gateway` namespace (port 6379)
- `monitoring` namespace (port 9121)
- Same namespace for replication

Egress allowed to:
- DNS (kube-system)
- Redis peers for replication
- Internet (HTTPS) for package updates

### Pod Security

- **Non-root user**: UID 1000
- **Read-only root filesystem**
- **No privilege escalation**
- **Dropped capabilities**: ALL
- **Seccomp profile**: RuntimeDefault

## Monitoring

### Prometheus Metrics

Redis exporter exposes metrics on port 9121:

```bash
# View metrics
kubectl port-forward -n data prod-redis-0 9121:9121
curl http://localhost:9121/metrics
```

### ServiceMonitor (Production)

Prometheus Operator automatically scrapes metrics:

```yaml
endpoints:
- port: metrics
  interval: 30s
  scrapeTimeout: 10s
```

### Key Metrics

- `redis_up`: Redis instance availability
- `redis_connected_clients`: Active client connections
- `redis_blocked_clients`: Clients blocked on operations
- `redis_used_memory_bytes`: Memory usage
- `redis_rdb_last_save_time`: Last successful RDB save
- `redis_connected_slaves`: Number of replicas

### Health Checks

```bash
# Liveness probe (TCP)
kubectl exec -n data prod-redis-0 -- redis-cli ping

# Readiness probe (authenticated)
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD ping

# Replication status
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD INFO replication
```

## Operations

### Scaling

#### Scale Up (Production)

```bash
# Scale to 5 replicas
kubectl scale statefulset prod-redis -n data --replicas=5

# Verify new pods
kubectl get pods -n data -l app=redis -w
```

#### Scale Down (Production)

```bash
# Scale down to 3 replicas (always maintain odd number)
kubectl scale statefulset prod-redis -n data --replicas=3

# Wait for graceful termination
kubectl get pods -n data -l app=redis -w
```

### Backup

#### Manual Backup

```bash
# Trigger background save
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD BGSAVE

# Check last save time
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD LASTSAVE

# Copy RDB file
kubectl cp data/prod-redis-0:/data/dump.rdb ./redis-backup-$(date +%Y%m%d).rdb
```

#### Velero Integration

Production pods have annotations for Velero backup:

```yaml
annotations:
  backup.velero.io/backup-volumes: redis-data
  pre.hook.backup.velero.io/command: '["/bin/sh", "-c", "redis-cli BGSAVE"]'
```

### Restore

```bash
# Stop Redis
kubectl scale statefulset prod-redis -n data --replicas=0

# Copy backup to PVC
kubectl cp ./redis-backup.rdb data/prod-redis-0:/data/dump.rdb

# Start Redis
kubectl scale statefulset prod-redis -n data --replicas=3

# Verify data
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD DBSIZE
```

### Upgrade

```bash
# Update image tag in kustomization.yaml
images:
  - name: redis
    newTag: 7.4-alpine

# Apply upgrade (rolling update)
kubectl apply -k infrastructure/k8s/overlays/production/redis

# Monitor rollout
kubectl rollout status statefulset/prod-redis -n data
kubectl rollout history statefulset/prod-redis -n data

# Rollback if needed
kubectl rollout undo statefulset/prod-redis -n data
```

### Troubleshooting

#### Pod Not Starting

```bash
# Check pod events
kubectl describe pod prod-redis-0 -n data

# Check logs
kubectl logs prod-redis-0 -n data -c redis
kubectl logs prod-redis-0 -n data -c redis-exporter

# Check PVC binding
kubectl get pvc -n data
kubectl describe pvc redis-data-prod-redis-0 -n data
```

#### Connection Issues

```bash
# Test connectivity from another pod
kubectl run -it --rm redis-test --image=redis:7.2-alpine --restart=Never -n applications -- \
  redis-cli -h redis-client.data.svc.cluster.local -a $REDIS_PASSWORD ping

# Check network policy
kubectl describe networkpolicy redis-network-policy -n data

# Verify service endpoints
kubectl get endpoints redis-client -n data
```

#### Memory Issues

```bash
# Check memory usage
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD INFO memory

# Check eviction policy
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD CONFIG GET maxmemory-policy

# View slow queries
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD SLOWLOG GET 10
```

#### Replication Issues

```bash
# Check replication status on master
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD INFO replication

# Check all replicas
for i in 0 1 2; do
  echo "=== prod-redis-$i ==="
  kubectl exec -n data prod-redis-$i -- redis-cli -a $REDIS_PASSWORD ROLE
done

# Force resync replica
kubectl exec -n data prod-redis-1 -- redis-cli -a $REDIS_PASSWORD REPLICAOF \
  prod-redis-0.redis-headless.data.svc.cluster.local 6379
```

## Performance Tuning

### Production Recommendations

1. **Node Selection**: Use memory-optimized nodes (Standard_D2s_v5+)
2. **Storage**: Premium SSD for low latency (managed-premium)
3. **Memory**: Reserve 20% for Redis overhead (896MB usable from 1GB limit)
4. **CPU**: 2+ cores recommended for background saves
5. **Network**: Enable Azure CNI for optimal pod networking

### Configuration Tuning

```yaml
# High-throughput workload
maxmemory-policy: allkeys-lfu  # Least Frequently Used
hz: 100  # Higher sampling rate
tcp-backlog: 2048  # Larger connection queue

# Low-latency workload
appendfsync: always  # Every write (slower)
repl-disable-tcp-nodelay: yes  # Lower latency replication

# Memory-constrained
maxmemory-policy: volatile-lru  # Only evict keys with TTL
save ""  # Disable RDB
appendonly: no  # Disable AOF
```

## Migration

### From Managed Redis Cache

```bash
# Export data from Azure Redis Cache
redis-cli -h <azure-redis>.redis.cache.windows.net -a <access-key> --rdb dump.rdb

# Import to AKS Redis
kubectl cp dump.rdb data/prod-redis-0:/data/
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD --rdb /data/dump.rdb

# Verify
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD DBSIZE
```

### From External Redis

```bash
# Use REPLICAOF for live migration
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD REPLICAOF <external-host> 6379

# Wait for sync
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD INFO replication

# Stop replication
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD REPLICAOF NO ONE
```

## Cost Optimization

### Staging vs Production

| Resource | Staging | Production | Savings |
|----------|---------|------------|---------|
| Replicas | 1 | 3 | 67% |
| CPU (total) | 50m | 600m | 92% |
| Memory (total) | 128Mi | 1.5Gi | 91% |
| Storage (total) | 500Mi | 30Gi | 98% |

### Right-sizing

```bash
# Check actual usage
kubectl top pods -n data -l app=redis

# View memory statistics
kubectl exec -n data prod-redis-0 -- redis-cli -a $REDIS_PASSWORD INFO memory | grep used_memory_human

# Adjust resources in overlay patches
```

## Security Best Practices

1. **Use External Secrets**: Integrate with Azure Key Vault or External Secrets Operator
2. **Enable TLS**: Add TLS termination with cert-manager
3. **Network Policies**: Restrict access to only necessary namespaces
4. **RBAC**: Limit access to Redis resources
5. **Audit Logging**: Enable Azure Monitor for container logs
6. **Rename Commands**: Disable dangerous commands (FLUSHALL, CONFIG)
7. **Regular Updates**: Keep Redis version current with security patches

## References

- [Redis Documentation](https://redis.io/docs/)
- [Redis Configuration](https://redis.io/docs/management/config/)
- [Redis Replication](https://redis.io/docs/management/replication/)
- [Redis Persistence](https://redis.io/docs/management/persistence/)
- [AKS Best Practices](https://learn.microsoft.com/en-us/azure/aks/best-practices)
