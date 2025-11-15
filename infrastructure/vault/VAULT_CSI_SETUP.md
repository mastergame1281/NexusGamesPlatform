# Vault CSI Driver Setup Guide

## Overview
This guide covers setting up the HashiCorp Vault CSI Provider for Kubernetes, enabling seamless secret injection from Vault into application pods.

## Prerequisites
- Kubernetes cluster with CSI driver support
- HashiCorp Vault installed and initialized
- Helm 3.x installed
- kubectl configured

## Installation Steps

### 1. Install Secrets Store CSI Driver

```bash
# Add Helm repository
helm repo add secrets-store-csi-driver https://kubernetes-sigs.github.io/secrets-store-csi-driver/charts
helm repo update

# Install CSI driver
helm install csi-secrets-store secrets-store-csi-driver/secrets-store-csi-driver \
  --namespace kube-system \
  --set syncSecret.enabled=true \
  --set enableSecretRotation=true \
  --set rotationPollInterval=60s

# Verify installation
kubectl get pods -n kube-system -l app=secrets-store-csi-driver
```

### 2. Install Vault CSI Provider

```bash
# Install Vault CSI provider
helm install vault-csi-provider hashicorp/vault-csi-provider \
  --namespace security \
  --set image.tag="1.4.1" \
  --set resources.requests.cpu="50m" \
  --set resources.requests.memory="128Mi" \
  --set resources.limits.cpu="100m" \
  --set resources.limits.memory="256Mi"

# Verify installation
kubectl get pods -n security -l app.kubernetes.io/name=vault-csi-provider
```

### 3. Configure Vault CA Certificate

```bash
# Extract Vault CA certificate
kubectl get secret vault-server-tls -n security \
  -o jsonpath='{.data.ca\.crt}' | base64 -d > vault-ca.crt

# Create CA secret in all application namespaces
for ns in nexusgames-prod staging dev data messaging; do
  kubectl create secret generic vault-ca-cert \
    --from-file=ca.crt=vault-ca.crt \
    -n $ns --dry-run=client -o yaml | kubectl apply -f -
done

# Clean up local file
rm vault-ca.crt
```

### 4. Apply SecretProviderClass Resources

```bash
# Apply SecretProviderClass definitions
kubectl apply -f infrastructure/vault/csi-driver/secret-provider-classes.yaml

# Verify SecretProviderClasses
kubectl get secretproviderclass -A
```

### 5. Configure Kubernetes Auth in Vault

This step should already be done by the `init-vault.sh` script, but verify:

```bash
# Check if Kubernetes auth is enabled
vault auth list | grep kubernetes

# Verify auth roles exist
vault list auth/kubernetes/role

# Test authentication (from within a pod)
kubectl run vault-test --rm -it --image=vault:1.15.4 --restart=Never -- sh
vault login -method=kubernetes role=gammatrix
```

## Usage

### Method 1: CSI Driver (Recommended)

Use the CSI driver to mount secrets as volumes:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-app
spec:
  template:
    spec:
      serviceAccountName: my-app
      volumes:
      - name: vault-secrets
        csi:
          driver: secrets-store.csi.k8s.io
          readOnly: true
          volumeAttributes:
            secretProviderClass: "gammatrix-vault-secrets"
      containers:
      - name: app
        volumeMounts:
        - name: vault-secrets
          mountPath: "/mnt/secrets-store"
          readOnly: true
        env:
        - name: DATABASE_USERNAME
          valueFrom:
            secretKeyRef:
              name: gammatrix-db-secret
              key: username
```

**Advantages:**
- ✅ Secrets mounted as files
- ✅ Automatic secret rotation (every 60s)
- ✅ No sidecar container overhead
- ✅ Kubernetes-native secret objects created
- ✅ Works with existing apps expecting env vars

### Method 2: Vault Agent Injector (Alternative)

Use annotations to inject secrets via sidecar:

```yaml
apiVersion: v1
kind: Pod
metadata:
  annotations:
    vault.hashicorp.com/agent-inject: "true"
    vault.hashicorp.com/role: "gammatrix"
    vault.hashicorp.com/agent-inject-secret-db: "database/creds/gammatrix"
spec:
  serviceAccountName: gammatrix-core
```

**Advantages:**
- ✅ Template-based secret rendering
- ✅ Built-in secret renewal
- ✅ No CSI driver required
- ❌ Adds sidecar overhead (~128Mi per pod)

## Secret Rotation

### Automatic Rotation (CSI Driver)

The CSI driver automatically rotates secrets based on `rotationPollInterval`:

```bash
# Check rotation status
kubectl get secretproviderclasspodstatus -A

# Manual rotation trigger
kubectl annotate pod/<pod-name> \
  csi.storage.k8s.io/ephemeral="$(date +%s)" \
  -n nexusgames-prod
```

### Dynamic Database Credentials

Vault automatically rotates database credentials based on TTL:

```bash
# Check credential lease
vault list database/creds/gammatrix

# Credentials auto-expire after default_ttl (1h for most services, 30m for payments)
# Applications should handle credential refresh
```

## Testing

### Test Secret Retrieval

```bash
# Create test pod
kubectl apply -f - <<EOF
apiVersion: v1
kind: Pod
metadata:
  name: vault-csi-test
  namespace: nexusgames-prod
spec:
  serviceAccountName: gammatrix-core
  volumes:
  - name: vault-secrets
    csi:
      driver: secrets-store.csi.k8s.io
      readOnly: true
      volumeAttributes:
        secretProviderClass: "gammatrix-vault-secrets"
  - name: vault-tls
    secret:
      secretName: vault-ca-cert
  containers:
  - name: test
    image: busybox:latest
    command: ["sleep", "3600"]
    volumeMounts:
    - name: vault-secrets
      mountPath: "/mnt/secrets-store"
      readOnly: true
    - name: vault-tls
      mountPath: "/vault/tls"
      readOnly: true
EOF

# Wait for pod to be ready
kubectl wait --for=condition=ready pod/vault-csi-test -n nexusgames-prod --timeout=60s

# Verify secrets are mounted
kubectl exec -it vault-csi-test -n nexusgames-prod -- ls -la /mnt/secrets-store

# Check secret content (be careful in production!)
kubectl exec -it vault-csi-test -n nexusgames-prod -- cat /mnt/secrets-store/database-credentials

# Verify Kubernetes secret was created
kubectl get secret gammatrix-db-secret -n nexusgames-prod

# Clean up
kubectl delete pod vault-csi-test -n nexusgames-prod
```

### Test Database Connection

```bash
# Test with actual database credentials
kubectl run psql-test --rm -it --image=postgres:16-alpine -n nexusgames-prod -- sh

# Inside pod
export PGPASSWORD=$(cat /run/secrets/kubernetes.io/serviceaccount/...)
psql -h postgres.data.svc.cluster.local -U <vault-generated-username> -d nexusgames
```

## Application Integration Examples

### Go Application

```go
package main

import (
    "database/sql"
    "fmt"
    "os"
    "time"

    _ "github.com/lib/pq"
)

func main() {
    // Read credentials from environment (populated from Vault via CSI)
    dbUser := os.Getenv("DATABASE_USERNAME")
    dbPass := os.Getenv("DATABASE_PASSWORD")
    dbHost := os.Getenv("DATABASE_HOST")
    dbName := os.Getenv("DATABASE_NAME")

    connStr := fmt.Sprintf("host=%s user=%s password=%s dbname=%s sslmode=require",
        dbHost, dbUser, dbPass, dbName)

    db, err := sql.Open("postgres", connStr)
    if err != nil {
        panic(err)
    }
    defer db.Close()

    // Connection pooling with credential refresh
    db.SetMaxOpenConns(25)
    db.SetMaxIdleConns(5)
    db.SetConnMaxLifetime(30 * time.Minute) // Refresh before Vault TTL expires

    // Your application logic here
}
```

### Node.js Application

```javascript
const { Pool } = require('pg');

// Read credentials from environment
const pool = new Pool({
  host: process.env.DATABASE_HOST,
  port: process.env.DATABASE_PORT,
  database: process.env.DATABASE_NAME,
  user: process.env.DATABASE_USERNAME,
  password: process.env.DATABASE_PASSWORD,
  ssl: { rejectUnauthorized: true },
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Handle credential rotation
setInterval(() => {
  pool.end(); // Close existing connections
  // Reconnect with new credentials (read from updated env)
}, 3600000); // Every 1 hour (before Vault TTL)

module.exports = pool;
```

### Python Application

```python
import os
import psycopg2
from psycopg2 import pool

class DatabasePool:
    def __init__(self):
        self.connection_pool = None
        self.create_pool()

    def create_pool(self):
        """Create database connection pool with Vault credentials"""
        try:
            self.connection_pool = pool.SimpleConnectionPool(
                minconn=1,
                maxconn=20,
                host=os.environ['DATABASE_HOST'],
                port=os.environ['DATABASE_PORT'],
                database=os.environ['DATABASE_NAME'],
                user=os.environ['DATABASE_USERNAME'],
                password=os.environ['DATABASE_PASSWORD'],
                sslmode='require'
            )
        except Exception as e:
            print(f"Error creating connection pool: {e}")

    def get_connection(self):
        """Get connection from pool"""
        return self.connection_pool.getconn()

    def return_connection(self, conn):
        """Return connection to pool"""
        self.connection_pool.putconn(conn)

# Initialize pool
db_pool = DatabasePool()
```

## Troubleshooting

### CSI Driver Not Mounting Secrets

```bash
# Check CSI driver logs
kubectl logs -n kube-system -l app=secrets-store-csi-driver

# Check Vault CSI provider logs
kubectl logs -n security -l app.kubernetes.io/name=vault-csi-provider

# Check pod events
kubectl describe pod <pod-name> -n nexusgames-prod
```

### Vault Authentication Failing

```bash
# Verify service account token
kubectl exec -it <pod-name> -n nexusgames-prod -- cat /var/run/secrets/kubernetes.io/serviceaccount/token

# Check Vault role binding
vault read auth/kubernetes/role/gammatrix

# Verify service account name matches
kubectl get pod <pod-name> -n nexusgames-prod -o jsonpath='{.spec.serviceAccountName}'

# Check Vault CA certificate
kubectl exec -it <pod-name> -n nexusgames-prod -- ls -la /vault/tls/
```

### Secrets Not Syncing to Kubernetes

```bash
# Ensure syncSecret is enabled
helm get values csi-secrets-store -n kube-system | grep syncSecret

# Check SecretProviderClassPodStatus
kubectl get secretproviderclasspodstatus -n nexusgames-prod

# Verify secretObjects configuration
kubectl get secretproviderclass gammatrix-vault-secrets -n nexusgames-prod -o yaml
```

### Dynamic Database Credentials Expiring

```bash
# Check lease duration
vault read database/creds/gammatrix

# Increase TTL if needed
vault write database/roles/gammatrix \
  db_name=postgresql \
  default_ttl="2h" \
  max_ttl="24h"

# Configure application to handle credential refresh
# Use connection pooling with max lifetime < Vault TTL
```

## Security Best Practices

### 1. Principle of Least Privilege

```bash
# Each service has its own Vault role with minimal permissions
# Example: Money Matrix can only access payment-related secrets
vault read auth/kubernetes/role/money
```

### 2. Secret Rotation

```bash
# Enable automatic secret rotation
helm upgrade csi-secrets-store secrets-store-csi-driver/secrets-store-csi-driver \
  --namespace kube-system \
  --set enableSecretRotation=true \
  --set rotationPollInterval=60s  # Rotate every 60 seconds
```

### 3. Audit Logging

```bash
# All Vault secret access is logged
vault audit list

# View audit logs
kubectl exec -it vault-0 -n security -- tail -f /vault/audit/vault_audit.log
```

### 4. Network Policies

```bash
# Ensure only authorized pods can reach Vault
kubectl apply -f - <<EOF
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-vault-access
  namespace: nexusgames-prod
spec:
  podSelector:
    matchLabels:
      vault-access: "true"
  egress:
  - to:
    - namespaceSelector:
        matchLabels:
          name: security
    - podSelector:
        matchLabels:
          app.kubernetes.io/name: vault
    ports:
    - protocol: TCP
      port: 8200
EOF
```

### 5. mTLS Between Pods and Vault

```bash
# Already configured in vault-values.yaml
# Verify TLS is enforced
kubectl exec -it vault-0 -n security -- vault status | grep "Cluster Address"
```

## Monitoring

### CSI Driver Metrics

```yaml
# Add to Prometheus scrape config
- job_name: 'csi-secrets-store'
  kubernetes_sd_configs:
  - role: pod
    namespaces:
      names:
      - kube-system
  relabel_configs:
  - source_labels: [__meta_kubernetes_pod_label_app]
    regex: secrets-store-csi-driver
    action: keep
```

### Vault Metrics

```yaml
# Already configured in Week 2 monitoring
- job_name: 'vault'
  static_configs:
  - targets: ['vault.security.svc.cluster.local:8200']
  metrics_path: '/v1/sys/metrics'
  params:
    format: ['prometheus']
```

### Grafana Dashboards

- **Vault Performance:** Dashboard ID 12904
- **CSI Driver:** Custom dashboard tracking mount success/failure rates

## Cost Analysis

### CSI Driver Resources

- **CSI Driver DaemonSet:** ~100 pods × 50Mi = 5Gi RAM
- **Vault CSI Provider:** 1 pod × 256Mi = 256Mi RAM
- **Total:** ~$15/month (minimal overhead)

### Vault Agent Injector (Alternative)

- **Per-pod sidecar:** 100 pods × 128Mi = 12.8Gi RAM
- **Total:** ~$40/month (higher overhead)

**Recommendation:** Use CSI driver for better resource efficiency

## Migration from Kubernetes Secrets

```bash
# Step 1: Identify all secrets to migrate
kubectl get secrets -n nexusgames-prod

# Step 2: Move secrets to Vault (done by init-vault.sh)
# Already migrated: postgres-credentials, redis-credentials, elasticsearch-credentials

# Step 3: Update deployments to use CSI driver
# See example-deployment.yaml

# Step 4: Verify applications work with new secrets
# Test in dev/staging first

# Step 5: Delete old Kubernetes secrets (after successful migration)
kubectl delete secret postgres-credentials -n data
kubectl delete secret redis-credentials -n data
# etc.
```

## Next Steps

1. ✅ Install CSI driver and Vault provider
2. ✅ Apply SecretProviderClass resources
3. ⬜ Update application deployments to use CSI driver
4. ⬜ Test secret rotation in staging
5. ⬜ Migrate production workloads
6. ⬜ Remove legacy Kubernetes secrets
7. ⬜ Set up monitoring and alerts
8. ⬜ Document application-specific integration

---

**Last Updated:** 2025-11-15
**Status:** Ready for deployment
