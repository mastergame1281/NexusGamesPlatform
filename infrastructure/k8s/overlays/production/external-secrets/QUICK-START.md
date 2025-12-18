# Quick Start Guide - External Secrets for Azure Production

## Overview

This directory contains External Secrets Operator configurations for syncing Azure managed service credentials from Azure Key Vault to Kubernetes secrets.

## Files Created

```
external-secrets/
├── postgres-secret.yaml          # PostgreSQL credentials from Azure Database
├── redis-secret.yaml             # Redis credentials from Azure Cache
├── kafka-secret.yaml             # Kafka credentials from Azure Event Hubs
├── README.md                     # Detailed documentation
├── DEPLOYMENT-CHECKLIST.md       # Step-by-step deployment guide
└── QUICK-START.md               # This file

configmaps/
└── database-config.yaml          # Database configuration (non-sensitive)
```

## Azure Services

| Service | Azure Resource | Connection Endpoint |
|---------|---------------|---------------------|
| PostgreSQL | Azure Database for PostgreSQL - Flexible Server | `nexusgames-prod-db.postgres.database.azure.com:5432` |
| Redis | Azure Cache for Redis - Premium | `<auto-discovered>.redis.cache.windows.net:6380` |
| Kafka | Azure Event Hubs | `nexusgames-prod-events.servicebus.windows.net:9093` |

## Quick Deploy (5 Steps)

### 1. Install External Secrets Operator

```bash
helm repo add external-secrets https://charts.external-secrets.io
helm repo update
helm install external-secrets external-secrets/external-secrets \
  --namespace external-secrets-system \
  --create-namespace \
  --set installCRDs=true
```

### 2. Configure Azure Workload Identity

```bash
# Enable on AKS cluster
az aks update \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-aks \
  --enable-oidc-issuer \
  --enable-workload-identity

# Create managed identity
az identity create \
  --name nexusgames-external-secrets-identity \
  --resource-group nexusgames-prod-rg

# Get details
IDENTITY_CLIENT_ID=$(az identity show \
  --name nexusgames-external-secrets-identity \
  --resource-group nexusgames-prod-rg \
  --query 'clientId' -o tsv)

OIDC_ISSUER=$(az aks show \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-aks \
  --query 'oidcIssuerProfile.issuerUrl' -o tsv)

# Create federated credential
az identity federated-credential create \
  --name nexusgames-external-secrets-federation \
  --identity-name nexusgames-external-secrets-identity \
  --resource-group nexusgames-prod-rg \
  --issuer "${OIDC_ISSUER}" \
  --subject system:serviceaccount:applications:external-secrets-sa
```

### 3. Grant Key Vault Access

```bash
# Get IDs
VAULT_ID=$(az keyvault show --name nexusgames-prod-kv --query 'id' -o tsv)
IDENTITY_PRINCIPAL_ID=$(az identity show \
  --name nexusgames-external-secrets-identity \
  --resource-group nexusgames-prod-rg \
  --query 'principalId' -o tsv)

# Grant access
az role assignment create \
  --role "Key Vault Secrets Officer" \
  --assignee "${IDENTITY_PRINCIPAL_ID}" \
  --scope "${VAULT_ID}"
```

### 4. Populate Key Vault Secrets

**PostgreSQL:**
```bash
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-postgres-host \
  --value "nexusgames-prod-db.postgres.database.azure.com"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-postgres-port --value "5432"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-postgres-user --value "nexusgames_admin"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-postgres-password --value "<PASSWORD>"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-postgres-database --value "nexusgames_prod"
```

**Redis (auto-fetch from Azure):**
```bash
REDIS_HOST=$(az redis show --name nexusgames-prod-cache --resource-group nexusgames-prod-rg --query 'hostName' -o tsv)
REDIS_PASSWORD=$(az redis list-keys --name nexusgames-prod-cache --resource-group nexusgames-prod-rg --query 'primaryKey' -o tsv)

az keyvault secret set --vault-name nexusgames-prod-kv --name prod-redis-host --value "${REDIS_HOST}"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-redis-port --value "6380"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-redis-password --value "${REDIS_PASSWORD}"
```

**Kafka/Event Hubs (auto-fetch):**
```bash
EVENTHUB_CONN=$(az eventhubs namespace authorization-rule keys list \
  --resource-group nexusgames-prod-rg \
  --namespace-name nexusgames-prod-events \
  --name RootManageSharedAccessKey \
  --query 'primaryConnectionString' -o tsv)

az keyvault secret set --vault-name nexusgames-prod-kv --name prod-kafka-bootstrap-servers \
  --value "nexusgames-prod-events.servicebus.windows.net:9093"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-kafka-sasl-username --value '$ConnectionString'
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-kafka-sasl-password --value "${EVENTHUB_CONN}"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-eventhub-connection-string --value "${EVENTHUB_CONN}"
```

### 5. Deploy to Kubernetes

```bash
cd infrastructure/k8s/overlays/production

# Update service account annotations in secrets/external-secrets.yaml first!
# Replace AZURE_CLIENT_ID_PLACEHOLDER and AZURE_TENANT_ID_PLACEHOLDER

# Deploy all resources
kubectl apply -f secrets/external-secrets.yaml
kubectl apply -f external-secrets/postgres-secret.yaml
kubectl apply -f external-secrets/redis-secret.yaml
kubectl apply -f external-secrets/kafka-secret.yaml
kubectl apply -f configmaps/database-config.yaml
```

## Verify Deployment

```bash
# Check ExternalSecrets status
kubectl get externalsecrets -n applications

# Should show:
# NAME                   STORE                      REFRESH   STATUS         READY
# postgres-credentials   azure-keyvault-production  1h        SecretSynced   True
# redis-credentials      azure-keyvault-production  1h        SecretSynced   True
# kafka-credentials      azure-keyvault-production  1h        SecretSynced   True

# Verify secrets created
kubectl get secrets -n applications | grep -E '(postgres|redis|kafka)-credentials'

# Test PostgreSQL connection
kubectl run test-db --image=postgres:15-alpine --rm -it --restart=Never --namespace=applications \
  --env="PGPASSWORD=$(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_PASSWORD}' | base64 -d)" \
  -- psql -h $(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_HOST}' | base64 -d) \
       -U $(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_USER}' | base64 -d) \
       -c "SELECT version();"
```

## Using Secrets in Deployments

### Example: Deployment with PostgreSQL Credentials

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: example-app
  namespace: applications
spec:
  template:
    spec:
      containers:
      - name: app
        image: myapp:latest
        env:
          # Use individual keys
          - name: POSTGRES_HOST
            valueFrom:
              secretKeyRef:
                name: postgres-credentials
                key: POSTGRES_HOST
          - name: POSTGRES_PASSWORD
            valueFrom:
              secretKeyRef:
                name: postgres-credentials
                key: POSTGRES_PASSWORD

          # Or use full connection string
          - name: DATABASE_URL
            valueFrom:
              secretKeyRef:
                name: postgres-credentials
                key: DATABASE_URL

          # Database name from ConfigMap
          - name: DB_NAME
            valueFrom:
              configMapKeyRef:
                name: database-config
                key: DB_GAMMATRIX_CORE
```

### Example: Deployment with Redis Credentials

```yaml
env:
  - name: REDIS_URL
    valueFrom:
      secretKeyRef:
        name: redis-credentials
        key: REDIS_URL

  # Or individual components
  - name: REDIS_HOST
    valueFrom:
      secretKeyRef:
        name: redis-credentials
        key: REDIS_HOST
  - name: REDIS_PASSWORD
    valueFrom:
      secretKeyRef:
        name: redis-credentials
        key: REDIS_PASSWORD
```

### Example: Deployment with Kafka Credentials

```yaml
env:
  - name: KAFKA_BOOTSTRAP_SERVERS
    valueFrom:
      secretKeyRef:
        name: kafka-credentials
        key: KAFKA_BOOTSTRAP_SERVERS
  - name: KAFKA_SASL_JAAS_CONFIG
    valueFrom:
      secretKeyRef:
        name: kafka-credentials
        key: KAFKA_SASL_JAAS_CONFIG

  # Or mount properties file
volumes:
  - name: kafka-config
    secret:
      secretName: kafka-credentials
      items:
        - key: KAFKA_PROPERTIES
          path: kafka.properties
```

## Troubleshooting

### Secret Not Syncing

```bash
# Check ExternalSecret status
kubectl describe externalsecret postgres-credentials -n applications

# Check operator logs
kubectl logs -n external-secrets-system -l app.kubernetes.io/name=external-secrets --tail=50
```

### Authentication Failed

```bash
# Verify service account annotations
kubectl get serviceaccount external-secrets-sa -n applications -o yaml

# Check federated credential
az identity federated-credential show \
  --name nexusgames-external-secrets-federation \
  --identity-name nexusgames-external-secrets-identity \
  --resource-group nexusgames-prod-rg
```

### Secret Not Found in Key Vault

```bash
# List all secrets
az keyvault secret list --vault-name nexusgames-prod-kv --query '[].name' -o tsv

# Check specific secret
az keyvault secret show --vault-name nexusgames-prod-kv --name prod-postgres-host
```

## Key Features

- **Automatic Sync**: Secrets automatically sync from Azure Key Vault every 1 hour
- **Workload Identity**: No static credentials required - uses Azure AD federated identity
- **Multiple Formats**: Secrets provided in multiple formats (URL, connection string, individual fields)
- **PCI DSS Compliant**: Uses HSM-backed Azure Key Vault for sensitive data
- **Audit Trail**: All access logged in Azure Monitor for compliance

## Secret Rotation

When rotating secrets in Azure Key Vault:

1. Update the secret in Azure Key Vault
2. Wait up to 1 hour for automatic sync (or force refresh)
3. Restart pods using the secret (or wait for rolling deployment)

```bash
# Force immediate refresh by deleting the generated secret
kubectl delete secret postgres-credentials -n applications

# ExternalSecret will recreate it immediately with latest values from Key Vault
```

## Security Best Practices

1. Use separate managed identities per namespace if possible
2. Grant minimal Key Vault permissions (Secrets Officer only, not admin)
3. Enable Key Vault audit logging
4. Use Private Link for Key Vault access from AKS
5. Regularly rotate secrets in Key Vault
6. Monitor ExternalSecret sync failures

## Next Steps

1. Review [DEPLOYMENT-CHECKLIST.md](./DEPLOYMENT-CHECKLIST.md) for detailed deployment steps
2. Read [README.md](./README.md) for comprehensive documentation
3. Configure monitoring and alerting for secret sync failures
4. Set up secret rotation policies in Azure Key Vault
5. Configure Private Link for secure Key Vault access

## Support

For issues or questions:
- Check logs: `kubectl logs -n external-secrets-system -l app.kubernetes.io/name=external-secrets`
- Review events: `kubectl describe externalsecret <name> -n applications`
- Consult [External Secrets Operator Docs](https://external-secrets.io/)
