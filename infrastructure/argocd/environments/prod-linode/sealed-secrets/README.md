# Sealed Secrets for Linode Production

This directory contains SealedSecret resources for the Linode production environment.

## Prerequisites

1. Install kubeseal CLI:
   ```bash
   # macOS
   brew install kubeseal

   # Linux
   wget https://github.com/bitnami-labs/sealed-secrets/releases/download/v0.24.0/kubeseal-0.24.0-linux-amd64.tar.gz
   tar -xvzf kubeseal-0.24.0-linux-amd64.tar.gz
   sudo mv kubeseal /usr/local/bin/
   ```

2. Get the Sealed Secrets controller public key:
   ```bash
   kubeseal --fetch-cert \
     --controller-name=sealed-secrets-controller \
     --controller-namespace=kube-system \
     > pub-cert.pem
   ```

## Creating Sealed Secrets

### 1. Database Credentials

```bash
# Create secret YAML
cat <<EOF > database-secret.yaml
apiVersion: v1
kind: Secret
metadata:
  name: database-credentials
  namespace: applications
type: Opaque
stringData:
  host: "your-linode-db-host.linodedb.net"
  port: "5432"
  username: "linroot"
  password: "your-database-password"
  database: "gammatrix"
  url: "postgresql://linroot:password@host:5432/gammatrix?sslmode=require"
EOF

# Seal the secret
kubeseal --format=yaml \
  --cert=pub-cert.pem \
  < database-secret.yaml \
  > database-credentials-sealed.yaml

# Remove the plain secret
rm database-secret.yaml
```

### 2. Redis Password

```bash
cat <<EOF > redis-secret.yaml
apiVersion: v1
kind: Secret
metadata:
  name: redis-secret
  namespace: redis
type: Opaque
stringData:
  redis-password: "your-redis-password"
EOF

kubeseal --format=yaml \
  --cert=pub-cert.pem \
  < redis-secret.yaml \
  > redis-secret-sealed.yaml

rm redis-secret.yaml
```

### 3. Object Storage Credentials

```bash
cat <<EOF > object-storage-secret.yaml
apiVersion: v1
kind: Secret
metadata:
  name: object-storage-credentials
  namespace: applications
type: Opaque
stringData:
  access-key: "your-linode-access-key"
  secret-key: "your-linode-secret-key"
EOF

kubeseal --format=yaml \
  --cert=pub-cert.pem \
  < object-storage-secret.yaml \
  > object-storage-credentials-sealed.yaml

rm object-storage-secret.yaml
```

### 4. ACR Pull Secret

```bash
# Get ACR credentials from Azure
ACR_USERNAME=$(az acr credential show -n nexusgamesprod --query username -o tsv)
ACR_PASSWORD=$(az acr credential show -n nexusgamesprod --query passwords[0].value -o tsv)

# Create docker config
kubectl create secret docker-registry acr-pull-secret \
  --docker-server=nexusgamesprod.azurecr.io \
  --docker-username=$ACR_USERNAME \
  --docker-password=$ACR_PASSWORD \
  --namespace=applications \
  --dry-run=client -o yaml > acr-secret.yaml

kubeseal --format=yaml \
  --cert=pub-cert.pem \
  < acr-secret.yaml \
  > acr-pull-secret-sealed.yaml

rm acr-secret.yaml
```

### 5. JWT Secret

```bash
cat <<EOF > jwt-secret.yaml
apiVersion: v1
kind: Secret
metadata:
  name: jwt-secret
  namespace: applications
type: Opaque
stringData:
  JWT_SECRET: "your-jwt-secret-key"
  JWT_EXPIRES_IN: "24h"
EOF

kubeseal --format=yaml \
  --cert=pub-cert.pem \
  < jwt-secret.yaml \
  > jwt-secret-sealed.yaml

rm jwt-secret.yaml
```

## Backup the Sealing Key

**IMPORTANT**: Backup the sealed-secrets controller key for disaster recovery.

```bash
kubectl get secret -n kube-system -l sealedsecrets.bitnami.com/sealed-secrets-key -o yaml > sealed-secrets-key-backup.yaml
```

Store this backup securely (e.g., password manager, vault).

## Applying Sealed Secrets

Sealed secrets are automatically applied by ArgoCD when committed to the repo.

To manually apply:
```bash
kubectl apply -f database-credentials-sealed.yaml
kubectl apply -f redis-secret-sealed.yaml
kubectl apply -f object-storage-credentials-sealed.yaml
kubectl apply -f acr-pull-secret-sealed.yaml
kubectl apply -f jwt-secret-sealed.yaml
```

## Updating Secrets

To update a secret, re-create and re-seal it with the same name. The controller will decrypt and update the Kubernetes Secret.

## Troubleshooting

Check if secrets are decrypted:
```bash
kubectl get sealedsecrets -n applications
kubectl get secrets -n applications
```

Check controller logs:
```bash
kubectl logs -n kube-system -l app.kubernetes.io/name=sealed-secrets
```
