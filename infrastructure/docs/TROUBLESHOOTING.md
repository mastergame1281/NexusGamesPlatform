# NexusGames Platform Troubleshooting Guide

## Table of Contents

1. [Overview](#overview)
2. [Pipeline Failures](#pipeline-failures)
3. [Pod Issues](#pod-issues)
4. [Database Connection Issues](#database-connection-issues)
5. [Kafka Consumer Lag](#kafka-consumer-lag)
6. [Redis Connection Issues](#redis-connection-issues)
7. [Certificate Expiry](#certificate-expiry)
8. [Network Issues](#network-issues)
9. [Performance Problems](#performance-problems)
10. [Authentication Failures](#authentication-failures)

---

## Overview

This guide provides solutions to common issues encountered in the NexusGames platform. For each issue, you'll find:

- **Symptoms**: How to identify the problem
- **Diagnosis**: Commands to diagnose the root cause
- **Resolution**: Step-by-step fix procedures
- **Prevention**: How to avoid the issue in the future

**Quick Diagnostic Commands**:

```bash
# Overall cluster health
kubectl get nodes
kubectl get pods -A | grep -v Running
kubectl top nodes
kubectl top pods -n applications

# Recent events
kubectl get events -A --sort-by='.lastTimestamp' | tail -20

# Check all deployments
kubectl get deployments -A

# Check service endpoints
kubectl get endpoints -A
```

---

## Pipeline Failures

### Issue 1: Azure Pipeline Build Failure

**Symptoms**:
- Pipeline fails at build stage
- Error: "Docker build failed"
- Red X in Azure DevOps pipeline

**Diagnosis**:

```bash
# Check pipeline logs in Azure DevOps
# Common error patterns:
# - "npm ERR!" → Dependency installation failure
# - "COPY failed" → Missing files
# - "RUN failed" → Build command failure
```

**Resolution**:

**A. Dependency Installation Failure**:

```bash
# Issue: npm install fails

# Fix: Update package-lock.json
cd agents/<service-name>
rm package-lock.json
npm install
git add package-lock.json
git commit -m "fix: update package-lock.json"
git push
```

**B. Docker Build Context Issues**:

```bash
# Issue: COPY instruction fails

# Verify .dockerignore doesn't exclude required files
cat .dockerignore

# Test build locally
docker build -t test-image .

# If build succeeds locally, check Azure Pipeline agent
# - Ensure workspace is clean
# - Check file permissions
```

**C. Insufficient Resources**:

```yaml
# Issue: Build times out or OOM

# Fix: Increase agent resources in azure-pipelines.yml
pool:
  vmImage: 'ubuntu-latest'
  demands:
  - agent.name -equals 'high-memory-agent'  # Use larger agent
```

**Prevention**:
- Run `docker build` locally before pushing
- Use multi-stage builds to reduce image size
- Add unit tests to catch issues early

---

### Issue 2: Terraform Plan/Apply Failure

**Symptoms**:
- Terraform plan fails
- Error: "Error acquiring the state lock"
- Error: "Error creating resource"

**Diagnosis**:

```bash
# Check Terraform state
cd infrastructure/terraform/environments/staging
terraform init
terraform state list

# Check Azure resources
az resource list --resource-group nexusgames-staging-rg --output table
```

**Resolution**:

**A. State Lock Conflict**:

```bash
# Issue: State locked by another operation

# Get lock info
terraform state show

# Force unlock (use with caution!)
terraform force-unlock <lock-id>

# If lock persists, check Azure Storage for lease
az storage blob show \
  --account-name nexusgamestfstate \
  --container-name tfstate \
  --name staging.tfstate \
  --query properties.lease.status
```

**B. Resource Already Exists**:

```bash
# Issue: "Resource already exists"

# Import existing resource into state
terraform import azurerm_resource_group.main /subscriptions/<sub-id>/resourceGroups/nexusgames-staging-rg

# Or delete and recreate
terraform destroy -target=azurerm_resource_group.main
terraform apply
```

**C. API Rate Limiting**:

```bash
# Issue: Azure API throttling

# Fix: Add retry logic to provider
# Edit providers.tf
provider "azurerm" {
  features {}
  skip_provider_registration = false

  # Add retry configuration
  retry {
    max_retries = 10
  }
}
```

**Prevention**:
- Always run `terraform plan` before `apply`
- Use remote state locking
- Coordinate with team before Terraform changes
- Use Terraform Cloud for better state management

---

### Issue 3: Deployment Timeout

**Symptoms**:
- Pipeline times out during deployment
- ArgoCD shows "Progressing" for >15 minutes
- Pods stuck in "Pending" or "ContainerCreating"

**Diagnosis**:

```bash
# Check pod status
kubectl get pods -n applications

# Describe pending pod
kubectl describe pod <pod-name> -n applications

# Common causes:
# - Insufficient resources
# - Image pull failure
# - PVC binding issues
# - Node affinity conflicts
```

**Resolution**:

**A. Insufficient Cluster Resources**:

```bash
# Issue: Not enough CPU/memory

# Check node resources
kubectl top nodes

# Check pod resource requests
kubectl describe pod <pod-name> -n applications | grep -A 5 "Requests:"

# Fix: Scale cluster
az aks nodepool scale \
  --resource-group nexusgames-staging-rg \
  --cluster-name nexusgames-staging-aks \
  --name user \
  --node-count 5

# Or reduce pod resource requests
kubectl edit deployment <deployment-name> -n applications
```

**B. Image Pull Failure**:

```bash
# Issue: "ErrImagePull" or "ImagePullBackOff"

# Check image tag exists in ACR
az acr repository show-tags \
  --name nexusgamesstaging \
  --repository gammatrix-core

# Check image pull secret
kubectl get secret -n applications | grep acr

# Recreate image pull secret
kubectl create secret docker-registry acr-secret \
  --docker-server=nexusgamesstaging.azurecr.io \
  --docker-username=<acr-username> \
  --docker-password=<acr-password> \
  -n applications

# Or use AKS-ACR integration
az aks update \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --attach-acr nexusgamesstaging
```

**Prevention**:
- Set appropriate resource requests/limits
- Pre-pull images to nodes
- Use pod priority classes for critical workloads
- Monitor cluster capacity

---

## Pod Issues

### Issue 4: Pod CrashLoopBackOff

**Symptoms**:
- Pod status shows "CrashLoopBackOff"
- Restart count increasing
- Application not responding

**Diagnosis**:

```bash
# Check pod status
kubectl get pods -n applications

# Get logs from crashed pod
kubectl logs <pod-name> -n applications --previous

# Describe pod
kubectl describe pod <pod-name> -n applications

# Check events
kubectl get events -n applications --sort-by='.lastTimestamp' | grep <pod-name>
```

**Resolution**:

**A. Application Crash on Startup**:

```bash
# Issue: Application exits immediately

# Check logs for error
kubectl logs <pod-name> -n applications --previous

# Common causes:
# 1. Missing environment variable
kubectl describe pod <pod-name> -n applications | grep -A 20 "Environment:"

# 2. Database connection failure
kubectl exec -it <pod-name> -n applications -- \
  nc -zv <db-host> 5432

# 3. Missing secret
kubectl get secret <secret-name> -n applications

# Fix: Update deployment with correct config
kubectl edit deployment <deployment-name> -n applications
```

**B. Out of Memory (OOM) Kill**:

```bash
# Issue: Pod killed due to memory limit

# Check OOM events
kubectl describe pod <pod-name> -n applications | grep -i "OOMKilled"

# Check memory usage
kubectl top pod <pod-name> -n applications

# Fix: Increase memory limit
kubectl edit deployment <deployment-name> -n applications

# Update resources:
resources:
  limits:
    memory: 1Gi  # Increase from 512Mi
  requests:
    memory: 512Mi
```

**C. Failed Liveness Probe**:

```bash
# Issue: Liveness probe failing

# Check probe configuration
kubectl describe pod <pod-name> -n applications | grep -A 10 "Liveness:"

# Test probe endpoint manually
kubectl port-forward <pod-name> 8001:8001 -n applications
curl http://localhost:8001/api/v1/health

# Fix: Adjust probe timing or endpoint
kubectl edit deployment <deployment-name> -n applications

livenessProbe:
  httpGet:
    path: /api/v1/health
    port: 8001
  initialDelaySeconds: 90  # Increase if slow startup
  periodSeconds: 15
  timeoutSeconds: 10
  failureThreshold: 5  # Increase tolerance
```

**Prevention**:
- Add proper health check endpoints
- Set realistic resource limits
- Add startup probes for slow-starting apps
- Monitor pod restart metrics

---

### Issue 5: Pod Not Ready

**Symptoms**:
- Pod status "Running" but not "Ready"
- Service not receiving traffic
- Readiness probe failures

**Diagnosis**:

```bash
# Check pod readiness
kubectl get pods -n applications

# Describe pod
kubectl describe pod <pod-name> -n applications

# Check readiness probe
kubectl describe pod <pod-name> -n applications | grep -A 10 "Readiness:"

# Test readiness endpoint
kubectl port-forward <pod-name> 8001:8001 -n applications
curl http://localhost:8001/api/v1/ready
```

**Resolution**:

**A. Readiness Probe Endpoint Failing**:

```bash
# Issue: /ready endpoint returns non-200

# Check application logs
kubectl logs <pod-name> -n applications

# Common causes:
# - Database not connected
# - Required service unavailable
# - Initialization not complete

# Fix: Update readiness probe or fix application logic
kubectl edit deployment <deployment-name> -n applications
```

**B. Slow Application Startup**:

```bash
# Issue: Application takes >30s to start

# Fix: Add startup probe
kubectl edit deployment <deployment-name> -n applications

startupProbe:
  httpGet:
    path: /api/v1/health
    port: 8001
  initialDelaySeconds: 0
  periodSeconds: 10
  timeoutSeconds: 3
  failureThreshold: 30  # 30 × 10s = 5 minutes max startup time
```

**Prevention**:
- Implement proper readiness checks
- Use startup probes for slow apps
- Monitor readiness probe failures

---

### Issue 6: Pod Eviction

**Symptoms**:
- Pod terminated unexpectedly
- Status shows "Evicted"
- Application downtime

**Diagnosis**:

```bash
# List evicted pods
kubectl get pods -n applications | grep Evicted

# Describe evicted pod
kubectl describe pod <pod-name> -n applications

# Check node pressure
kubectl describe nodes | grep -A 5 "Conditions:"

# Common eviction reasons:
# - Disk pressure
# - Memory pressure
# - PID pressure
```

**Resolution**:

**A. Disk Pressure**:

```bash
# Issue: Node running out of disk space

# Check node disk usage
kubectl get nodes -o json | jq '.items[] | {name: .metadata.name, disk: .status.allocatable.ephemeralStorage}'

# Clean up unused images
kubectl get nodes -o name | xargs -I {} kubectl drain {} --delete-emptydir-data --ignore-daemonsets --force

# Fix: Increase node disk size or add nodes
az aks nodepool scale \
  --resource-group nexusgames-staging-rg \
  --cluster-name nexusgames-staging-aks \
  --name user \
  --node-count 5
```

**B. Memory Pressure**:

```bash
# Issue: Node running out of memory

# Check node memory
kubectl top nodes

# Identify memory-hungry pods
kubectl top pods -n applications --sort-by=memory

# Fix: Add nodes or reduce pod memory requests
```

**Prevention**:
- Set appropriate resource limits
- Enable cluster autoscaler
- Monitor node resource usage
- Set PodDisruptionBudgets

---

## Database Connection Issues

### Issue 7: Connection Pool Exhausted

**Symptoms**:
- Error: "remaining connection slots are reserved"
- Error: "too many connections"
- API requests timing out

**Diagnosis**:

```bash
# Connect to database
psql -h <db-host> -U psqladmin -d gammatrix

# Check current connections
SELECT count(*) FROM pg_stat_activity;

# Check connections by state
SELECT state, count(*)
FROM pg_stat_activity
GROUP BY state;

# Check max connections
SHOW max_connections;

# Check connections per application
SELECT application_name, count(*)
FROM pg_stat_activity
GROUP BY application_name
ORDER BY count DESC;
```

**Resolution**:

**A. Too Many Idle Connections**:

```sql
-- Issue: Connections not being released

-- Kill idle connections
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE state = 'idle'
  AND state_change < now() - interval '10 minutes';
```

**B. Increase Connection Limit**:

```bash
# Increase Azure PostgreSQL max_connections
az postgres flexible-server parameter set \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-psql \
  --name max_connections \
  --value 200

# Restart required
az postgres flexible-server restart \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-psql
```

**C. Configure Connection Pooling**:

```typescript
// Update TypeORM configuration
{
  type: 'postgres',
  host: process.env.DB_HOST,
  port: 5432,
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  extra: {
    max: 20,              // Max connections per instance
    min: 5,               // Min connections
    idleTimeoutMillis: 30000,  // Close idle after 30s
    connectionTimeoutMillis: 10000
  }
}
```

**Prevention**:
- Use connection pooling (PgBouncer)
- Set appropriate pool sizes
- Monitor connection metrics
- Close connections properly in code

---

### Issue 8: Slow Query Performance

**Symptoms**:
- API latency > 1 second
- Database CPU at 100%
- Timeout errors

**Diagnosis**:

```sql
-- Find slow queries
SELECT pid, now() - pg_stat_activity.query_start AS duration, query
FROM pg_stat_activity
WHERE state = 'active'
  AND now() - pg_stat_activity.query_start > interval '5 seconds'
ORDER BY duration DESC;

-- Check query plans
EXPLAIN ANALYZE <your-query>;

-- Check table statistics
SELECT schemaname, tablename, seq_scan, seq_tup_read, idx_scan, idx_tup_fetch
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY seq_tup_read DESC;

-- Check missing indexes
SELECT schemaname, tablename, attname, n_distinct, correlation
FROM pg_stats
WHERE schemaname = 'public'
  AND n_distinct > 100
ORDER BY abs(correlation) DESC;
```

**Resolution**:

**A. Missing Index**:

```sql
-- Create index on frequently queried columns
CREATE INDEX CONCURRENTLY idx_players_email ON players(email);
CREATE INDEX CONCURRENTLY idx_transactions_player_id ON transactions(player_id);
CREATE INDEX CONCURRENTLY idx_sessions_created_at ON sessions(created_at);

-- Verify index usage
EXPLAIN ANALYZE SELECT * FROM players WHERE email = 'test@example.com';
```

**B. Query Optimization**:

```sql
-- Use EXPLAIN to identify bottlenecks
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;

-- Common optimizations:
-- 1. Add WHERE clause to limit rows
-- 2. Use LIMIT for pagination
-- 3. Avoid SELECT * (specify columns)
-- 4. Use JOIN instead of subqueries
-- 5. Add covering indexes
```

**C. Vacuuming and Statistics**:

```sql
-- Analyze tables to update statistics
ANALYZE players;
ANALYZE transactions;

-- Vacuum to reclaim space
VACUUM ANALYZE;

-- Enable autovacuum
ALTER TABLE players SET (autovacuum_enabled = true);
```

**Prevention**:
- Add indexes on foreign keys and WHERE columns
- Monitor query performance
- Run ANALYZE regularly
- Use query plan cache

---

### Issue 9: Database Connection Timeout

**Symptoms**:
- Error: "Connection timeout"
- Error: "Unable to connect to database"
- Pods fail to start

**Diagnosis**:

```bash
# Test database connectivity from pod
kubectl run test-db --rm -it --restart=Never \
  --image=postgres:15 \
  --env="PGPASSWORD=<password>" -- \
  psql -h <db-host> -U psqladmin -d gammatrix -c "SELECT 1;"

# Check network policy
kubectl describe networkpolicy -n applications

# Check PostgreSQL firewall rules
az postgres flexible-server firewall-rule list \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-psql

# Check if database is running
az postgres flexible-server show \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-psql \
  --query state
```

**Resolution**:

**A. Firewall Rule Missing**:

```bash
# Add firewall rule for AKS subnet
az postgres flexible-server firewall-rule create \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-psql \
  --name allow-aks \
  --start-ip-address 10.0.2.0 \
  --end-ip-address 10.0.3.255
```

**B. Network Policy Blocking**:

```bash
# Check network policies
kubectl get networkpolicy -n applications

# Temporarily delete policy to test
kubectl delete networkpolicy <policy-name> -n applications

# If works, update policy to allow database access
kubectl apply -f infrastructure/k8s/base/agents/gammatrix-networkpolicy.yaml
```

**C. DNS Resolution Failure**:

```bash
# Test DNS from pod
kubectl run test-dns --rm -it --restart=Never \
  --image=busybox -- \
  nslookup <db-host>

# Check CoreDNS logs
kubectl logs -n kube-system -l k8s-app=kube-dns

# Restart CoreDNS if needed
kubectl rollout restart deployment/coredns -n kube-system
```

**Prevention**:
- Use private endpoints for databases
- Configure network policies correctly
- Test connectivity before deployment
- Monitor DNS resolution

---

## Kafka Consumer Lag

### Issue 10: High Consumer Lag

**Symptoms**:
- Consumer lag > 10,000 messages
- Events processed slowly
- Real-time features delayed

**Diagnosis**:

```bash
# Check consumer group lag
kubectl exec -it kafka-0 -n messaging -- \
  kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --group analytics-consumers \
  --describe

# Check partition count
kubectl exec -it kafka-0 -n messaging -- \
  kafka-topics.sh \
  --bootstrap-server localhost:9092 \
  --describe \
  --topic transactions

# Check consumer pod count
kubectl get pods -n applications -l app=analytics-platform
```

**Resolution**:

**A. Insufficient Consumers**:

```bash
# Scale up consumer pods
kubectl scale deployment analytics-platform --replicas=6 -n applications

# Verify consumers rebalanced
kubectl logs deployment/analytics-platform -n applications | grep "Rebalance"
```

**B. Slow Consumer Processing**:

```typescript
// Optimize consumer code
// 1. Batch processing
const messages = await consumer.consume(100);  // Process in batches

// 2. Async processing
await Promise.all(messages.map(msg => processMessage(msg)));

// 3. Reduce processing time
// - Cache frequent lookups
// - Use bulk database inserts
// - Remove unnecessary transformations
```

**C. Increase Partition Count**:

```bash
# Add partitions to topic
kubectl exec -it kafka-0 -n messaging -- \
  kafka-topics.sh \
  --bootstrap-server localhost:9092 \
  --alter \
  --topic transactions \
  --partitions 12  # Increase from 6 to 12

# Restart consumers to rebalance
kubectl rollout restart deployment/analytics-platform -n applications
```

**Prevention**:
- Scale consumers based on lag
- Monitor consumer metrics
- Optimize processing logic
- Use appropriate partition count

---

## Redis Connection Issues

### Issue 11: Redis Connection Failure

**Symptoms**:
- Error: "ECONNREFUSED" or "Connection timeout"
- Cache misses, hitting database
- Session data lost

**Diagnosis**:

```bash
# Test Redis connectivity
kubectl run test-redis --rm -it --restart=Never \
  --image=redis:7 -- \
  redis-cli -h redis.gateway.svc.cluster.local -p 6379 PING

# Check Redis pod status
kubectl get pods -n gateway -l app=redis

# Check Redis logs
kubectl logs deployment/redis -n gateway

# Check Redis info
kubectl exec -it deployment/redis -n gateway -- \
  redis-cli INFO
```

**Resolution**:

**A. Redis Pod Not Running**:

```bash
# Check pod status
kubectl get pods -n gateway -l app=redis

# If pod crashed, check logs
kubectl logs <redis-pod> -n gateway --previous

# Restart Redis
kubectl rollout restart deployment/redis -n gateway

# Or delete pod to recreate
kubectl delete pod <redis-pod> -n gateway
```

**B. Connection Pool Exhausted**:

```typescript
// Update Redis client configuration
import Redis from 'ioredis';

const redis = new Redis({
  host: 'redis.gateway.svc.cluster.local',
  port: 6379,
  maxRetriesPerRequest: 3,
  retryStrategy: (times) => Math.min(times * 50, 2000),
  reconnectOnError: (err) => {
    const targetError = 'READONLY';
    if (err.message.includes(targetError)) {
      return true;  // Reconnect
    }
    return false;
  }
});
```

**C. Memory Limit Reached**:

```bash
# Check Redis memory usage
kubectl exec -it deployment/redis -n gateway -- \
  redis-cli INFO memory

# If near limit, increase memory
kubectl edit deployment redis -n gateway

resources:
  limits:
    memory: 2Gi  # Increase from 1Gi

# Or configure maxmemory-policy
kubectl exec -it deployment/redis -n gateway -- \
  redis-cli CONFIG SET maxmemory-policy allkeys-lru
```

**Prevention**:
- Set appropriate TTLs on cache keys
- Monitor Redis memory usage
- Use Redis cluster for high availability
- Configure connection pooling

---

## Certificate Expiry

### Issue 12: SSL Certificate Expiring Soon

**Symptoms**:
- Alert: "Certificate expiring in <7 days"
- Browser warnings (after expiry)
- API calls failing with SSL errors

**Diagnosis**:

```bash
# Check certificate expiry
kubectl get certificate -A

# Get certificate details
kubectl describe certificate nexusgames-tls -n applications

# Check cert-manager logs
kubectl logs deployment/cert-manager -n cert-manager

# Test certificate via OpenSSL
echo | openssl s_client -servername api.nexusgames.io -connect api.nexusgames.io:443 2>/dev/null | openssl x509 -noout -dates
```

**Resolution**:

**A. Auto-Renewal Failed**:

```bash
# Check cert-manager logs for errors
kubectl logs deployment/cert-manager -n cert-manager | grep ERROR

# Common issues:
# - DNS01 challenge failure
# - HTTP01 challenge failure
# - Rate limiting

# Force certificate renewal
kubectl delete certificate nexusgames-tls -n applications
# cert-manager will recreate automatically

# Monitor renewal
kubectl get certificaterequest -n applications -w
```

**B. DNS Challenge Issues**:

```bash
# Verify DNS records for ACME challenge
dig _acme-challenge.api.nexusgames.io TXT

# Update ClusterIssuer if needed
kubectl edit clusterissuer letsencrypt-prod

# Test certificate issuance
kubectl apply -f - <<EOF
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: test-cert
  namespace: default
spec:
  secretName: test-cert-secret
  issuerRef:
    name: letsencrypt-prod
    kind: ClusterIssuer
  dnsNames:
  - test.nexusgames.io
EOF
```

**C. Rate Limiting**:

```bash
# Let's Encrypt rate limits:
# - 50 certificates per domain per week
# - 5 duplicate certificates per week

# Solution: Use staging issuer for testing
kubectl apply -f infrastructure/k8s/base/cert-manager/letsencrypt-staging.yaml

# Wait for rate limit reset (1 week)
# Or request rate limit increase from Let's Encrypt
```

**Prevention**:
- Monitor certificate expiry (alert 30 days before)
- Use cert-manager auto-renewal
- Test certificate renewal in staging
- Configure backup issuer

---

## Network Issues

### Issue 13: Service Unreachable

**Symptoms**:
- Error: "Service unavailable" (503)
- Pods can't communicate
- DNS resolution failures

**Diagnosis**:

```bash
# Check service endpoints
kubectl get endpoints -n applications

# Test service from another pod
kubectl run test-svc --rm -it --restart=Never \
  --image=busybox -- \
  wget -O- http://gammatrix-core.applications.svc.cluster.local:8001/api/v1/health

# Check service configuration
kubectl describe svc gammatrix-core -n applications

# Check network policy
kubectl describe networkpolicy -n applications
```

**Resolution**:

**A. No Ready Endpoints**:

```bash
# Check if pods are ready
kubectl get pods -n applications -l app=gammatrix-core

# If no pods ready, check pod issues (see Pod Issues section)

# Check service selector matches pods
kubectl get svc gammatrix-core -n applications -o yaml | grep -A 5 selector
kubectl get pods -n applications -l app=gammatrix-core --show-labels
```

**B. Network Policy Blocking**:

```bash
# List network policies
kubectl get networkpolicy -n applications

# Temporarily remove policy to test
kubectl delete networkpolicy <policy-name> -n applications

# If works, update policy
kubectl edit networkpolicy <policy-name> -n applications

# Allow traffic from specific namespace
spec:
  ingress:
  - from:
    - namespaceSelector:
        matchLabels:
          name: gateway
    ports:
    - protocol: TCP
      port: 8001
```

**C. DNS Resolution Failure**:

```bash
# Test DNS resolution
kubectl run test-dns --rm -it --restart=Never \
  --image=busybox -- \
  nslookup gammatrix-core.applications.svc.cluster.local

# Check CoreDNS
kubectl get pods -n kube-system -l k8s-app=kube-dns
kubectl logs -n kube-system -l k8s-app=kube-dns

# Restart CoreDNS
kubectl rollout restart deployment/coredns -n kube-system
```

**Prevention**:
- Test network policies before applying
- Use service mesh for observability
- Monitor DNS resolution
- Document service dependencies

---

## Performance Problems

### Issue 14: High API Latency

**Symptoms**:
- P95 latency > 500ms
- Slow page loads
- Timeout errors

**Diagnosis**:

```bash
# Check pod CPU/memory usage
kubectl top pods -n applications

# Check node resources
kubectl top nodes

# Check database performance (see Database Issues section)

# Check Istio metrics
kubectl exec -it deployment/istio-ingressgateway -n istio-system -- \
  curl localhost:15000/stats/prometheus | grep latency

# Check application logs for slow queries
kubectl logs deployment/gammatrix-core -n applications | grep "slow query"
```

**Resolution**:

**A. Resource Constraint**:

```bash
# Scale horizontally
kubectl scale deployment gammatrix-core --replicas=10 -n applications

# Or increase resources vertically
kubectl edit deployment gammatrix-core -n applications

resources:
  requests:
    cpu: 2000m
    memory: 4Gi
  limits:
    cpu: 4000m
    memory: 8Gi
```

**B. Cache Miss Rate High**:

```bash
# Check Redis cache hit rate
kubectl exec -it deployment/redis -n gateway -- \
  redis-cli INFO stats | grep keyspace

# Increase cache TTL
# Update application code
const cacheResult = await redis.set(key, value, 'EX', 3600);  # 1 hour

# Or add more Redis memory
kubectl edit deployment redis -n gateway
```

**C. Database Slow Query**:

```sql
-- See Database Issues section for query optimization

-- Enable query logging
ALTER DATABASE gammatrix SET log_min_duration_statement = 1000;  -- Log queries > 1s

-- Analyze slow queries
SELECT * FROM pg_stat_statements ORDER BY mean_exec_time DESC LIMIT 10;
```

**Prevention**:
- Implement caching strategy
- Optimize database queries
- Use CDN for static assets
- Monitor performance metrics

---

## Authentication Failures

### Issue 15: JWT Token Validation Failure

**Symptoms**:
- Error: "Invalid token" or "Token expired"
- 401 Unauthorized responses
- Users logged out unexpectedly

**Diagnosis**:

```bash
# Check JWT secret in Key Vault
az keyvault secret show \
  --vault-name nexusgames-staging-kv \
  --name jwt-secret

# Check pods have correct secret
kubectl get secret gammatrix-core-jwt-secret -n applications -o yaml

# Check application logs
kubectl logs deployment/gammatrix-core -n applications | grep "JWT"

# Test token validation
curl -H "Authorization: Bearer <token>" \
  https://staging-api.nexusgames.io/api/v1/players/me
```

**Resolution**:

**A. Secret Mismatch**:

```bash
# Verify all pods use same secret
kubectl get pods -n applications -o json | \
  jq '.items[] | {name: .metadata.name, jwt: .spec.containers[0].env[] | select(.name=="JWT_SECRET")}'

# Update secret in Key Vault
az keyvault secret set \
  --vault-name nexusgames-staging-kv \
  --name jwt-secret \
  --value "<new-secret>"

# Restart pods to pick up new secret
kubectl rollout restart deployment/gammatrix-core -n applications
```

**B. Token Expiry Too Short**:

```typescript
// Update token expiry
const token = jwt.sign(
  { userId: user.id },
  process.env.JWT_SECRET,
  { expiresIn: '24h' }  // Increase from 15m to 24h
);
```

**C. Clock Skew**:

```bash
# Check pod time
kubectl exec -it deployment/gammatrix-core -n applications -- date

# Sync time via NTP (should be automatic on Azure)
# If issue persists, check node time
kubectl get nodes -o wide
```

**Prevention**:
- Use refresh tokens for long sessions
- Implement token rotation
- Monitor token validation errors
- Set appropriate expiry times

---

## Appendix

### Diagnostic Tools

```bash
# k9s - Interactive Kubernetes UI
brew install k9s
k9s

# kubectx/kubens - Context switching
brew install kubectx
kubectx nexusgames-staging-aks
kubens applications

# stern - Multi-pod log tailing
brew install stern
stern gammatrix -n applications

# kubectl-debug - Debug containers
kubectl debug <pod-name> -it --image=busybox -- sh
```

### Log Analysis Patterns

```bash
# Find errors in last hour
kubectl logs deployment/gammatrix-core -n applications --since=1h | grep ERROR

# Count error types
kubectl logs deployment/gammatrix-core -n applications | \
  grep ERROR | \
  awk '{print $5}' | \
  sort | \
  uniq -c | \
  sort -rn

# Find slow requests
kubectl logs deployment/gammatrix-core -n applications | \
  grep "request_duration" | \
  awk '{print $6}' | \
  sort -rn | \
  head -20
```

### Emergency Rollback

```bash
# Quick rollback to previous version
kubectl rollout undo deployment/<deployment-name> -n applications

# Rollback to specific revision
kubectl rollout history deployment/<deployment-name> -n applications
kubectl rollout undo deployment/<deployment-name> --to-revision=<revision> -n applications

# Verify rollback
kubectl rollout status deployment/<deployment-name> -n applications
```

---

### Escalation Matrix

| Issue Type | First Response | Escalation | Timeline |
|------------|----------------|------------|----------|
| Pod crashes | On-call engineer | Platform team | 15 min |
| Database issues | On-call engineer | DBA team | 30 min |
| Network issues | On-call engineer | Network team | 30 min |
| Security issues | On-call engineer | Security team | Immediate |
| Performance | On-call engineer | Performance team | 1 hour |

---

### Related Documentation

- [Operations Runbook](./RUNBOOK.md)
- [Architecture Documentation](./ARCHITECTURE.md)
- [Secret Rotation Procedures](./SECRET-ROTATION.md)
- [Disaster Recovery Plan](./DISASTER-RECOVERY.md)

---

**Document Version**: 1.0
**Last Updated**: 2025-12-18
**Maintained By**: NexusGames Platform Team
**Review Cycle**: Monthly
