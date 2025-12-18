# External Secrets Configuration for Production

This directory contains External Secrets Operator (ESO) configurations for syncing secrets from Azure Key Vault to Kubernetes secrets in the production environment.

## Overview

External Secrets Operator automatically syncs secrets from Azure Key Vault to Kubernetes, providing:
- Centralized secret management in Azure Key Vault
- Automatic secret rotation and refresh
- Audit logging through Azure Monitor
- HSM-backed secret storage for PCI DSS compliance
- Workload Identity authentication (no static credentials)

## Architecture

```
Azure Key Vault (nexusgames-prod-kv)
         |
         | (Workload Identity)
         v
External Secrets Operator
         |
         | (sync every 1h)
         v
Kubernetes Secrets (applications namespace)
```

## Files

### postgres-secret.yaml
External Secret for Azure Database for PostgreSQL credentials.

**Azure Key Vault Secrets Required:**
- `prod-postgres-host`: PostgreSQL server hostname
- `prod-postgres-port`: PostgreSQL port (default: 5432)
- `prod-postgres-user`: Database username
- `prod-postgres-password`: Database password
- `prod-postgres-database`: Default database name
- `prod-postgres-credentials`: Complete credentials object (alternative)

**Generated Kubernetes Secret:** `postgres-credentials`

**Secret Keys:**
- `POSTGRES_HOST`: Server hostname
- `POSTGRES_PORT`: Server port
- `POSTGRES_USER`: Database username
- `POSTGRES_PASSWORD`: Database password
- `POSTGRES_DB`: Database name
- `DATABASE_URL`: Full PostgreSQL connection string
- `POSTGRES_CONNECTION_STRING`: Alternative connection string format
- `JDBC_URL`: JDBC connection string for Java applications

### redis-secret.yaml
External Secret for Azure Cache for Redis credentials.

**Azure Key Vault Secrets Required:**
- `prod-redis-host`: Redis server hostname
- `prod-redis-port`: Redis port (default: 6380 for SSL)
- `prod-redis-password`: Redis access key
- `prod-redis-cluster-endpoints`: Cluster endpoints (for Premium tier)
- `prod-redis-credentials`: Complete credentials object (alternative)

**Generated Kubernetes Secret:** `redis-credentials`

**Secret Keys:**
- `REDIS_HOST`: Server hostname
- `REDIS_PORT`: Server port
- `REDIS_PASSWORD`: Access key
- `REDIS_URL`: Standard Redis URL with SSL
- `REDIS_TLS_URL`: Redis URL with explicit TLS
- `REDIS_CONNECTION_STRING`: Connection string format
- `REDIS_CLUSTER_ENDPOINTS`: Cluster endpoints for Premium tier

### kafka-secret.yaml
External Secret for Azure Event Hubs (Kafka-compatible) credentials.

**Azure Key Vault Secrets Required:**
- `prod-kafka-bootstrap-servers`: Event Hubs Kafka endpoint
- `prod-kafka-sasl-username`: SASL username ($ConnectionString)
- `prod-kafka-sasl-password`: SASL password (connection string)
- `prod-eventhub-connection-string`: Full Event Hubs connection string
- `prod-kafka-credentials`: Complete credentials object (alternative)

**Generated Kubernetes Secret:** `kafka-credentials`

**Secret Keys:**
- `KAFKA_BOOTSTRAP_SERVERS`: Kafka bootstrap servers
- `KAFKA_SASL_USERNAME`: SASL username
- `KAFKA_SASL_PASSWORD`: SASL password
- `EVENTHUB_CONNECTION_STRING`: Event Hubs connection string
- `KAFKA_SASL_MECHANISM`: SASL mechanism (PLAIN)
- `KAFKA_SECURITY_PROTOCOL`: Security protocol (SASL_SSL)
- `KAFKA_SASL_JAAS_CONFIG`: JAAS configuration string
- `KAFKA_PROPERTIES`: Complete Kafka properties file content

## Prerequisites

### 1. External Secrets Operator Installation

Install ESO using Helm:

```bash
helm repo add external-secrets https://charts.external-secrets.io
helm repo update

helm install external-secrets \
  external-secrets/external-secrets \
  --namespace external-secrets-system \
  --create-namespace \
  --set installCRDs=true
```

### 2. Azure Key Vault Setup

Create Azure Key Vault with HSM backing (for PCI DSS):

```bash
az keyvault create \
  --name nexusgames-prod-kv \
  --resource-group nexusgames-prod-rg \
  --location eastus \
  --enable-rbac-authorization true \
  --enable-purge-protection true \
  --retention-days 90
```

### 3. Workload Identity Configuration

Enable Workload Identity on AKS cluster:

```bash
az aks update \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-aks \
  --enable-oidc-issuer \
  --enable-workload-identity
```

Create managed identity and federate it:

```bash
# Create managed identity
az identity create \
  --name nexusgames-external-secrets-identity \
  --resource-group nexusgames-prod-rg \
  --location eastus

# Get identity details
IDENTITY_CLIENT_ID=$(az identity show \
  --name nexusgames-external-secrets-identity \
  --resource-group nexusgames-prod-rg \
  --query 'clientId' -o tsv)

# Get AKS OIDC issuer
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
  --subject system:serviceaccount:applications:external-secrets-sa \
  --audiences api://AzureADTokenExchange
```

### 4. Grant Key Vault Permissions

Assign Key Vault Secrets Officer role to managed identity:

```bash
VAULT_ID=$(az keyvault show \
  --name nexusgames-prod-kv \
  --query 'id' -o tsv)

IDENTITY_PRINCIPAL_ID=$(az identity show \
  --name nexusgames-external-secrets-identity \
  --resource-group nexusgames-prod-rg \
  --query 'principalId' -o tsv)

az role assignment create \
  --role "Key Vault Secrets Officer" \
  --assignee "${IDENTITY_PRINCIPAL_ID}" \
  --scope "${VAULT_ID}"
```

## Populating Azure Key Vault Secrets

### PostgreSQL Secrets

```bash
# Set PostgreSQL credentials
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-postgres-host \
  --value "nexusgames-prod-db.postgres.database.azure.com"

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-postgres-port \
  --value "5432"

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-postgres-user \
  --value "nexusgames_admin"

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-postgres-password \
  --value "GENERATE_SECURE_PASSWORD_HERE"

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-postgres-database \
  --value "nexusgames_prod"
```

### Redis Secrets

```bash
# Get Redis connection details
REDIS_HOST=$(az redis show \
  --name nexusgames-prod-cache \
  --resource-group nexusgames-prod-rg \
  --query 'hostName' -o tsv)

REDIS_PASSWORD=$(az redis list-keys \
  --name nexusgames-prod-cache \
  --resource-group nexusgames-prod-rg \
  --query 'primaryKey' -o tsv)

# Set Redis credentials
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-redis-host \
  --value "${REDIS_HOST}"

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-redis-port \
  --value "6380"

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-redis-password \
  --value "${REDIS_PASSWORD}"
```

### Kafka (Event Hubs) Secrets

```bash
# Get Event Hubs connection string
EVENTHUB_CONN_STRING=$(az eventhubs namespace authorization-rule keys list \
  --resource-group nexusgames-prod-rg \
  --namespace-name nexusgames-prod-events \
  --name RootManageSharedAccessKey \
  --query 'primaryConnectionString' -o tsv)

# Set Kafka credentials
az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-kafka-bootstrap-servers \
  --value "nexusgames-prod-events.servicebus.windows.net:9093"

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-kafka-sasl-username \
  --value '$ConnectionString'

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-kafka-sasl-password \
  --value "${EVENTHUB_CONN_STRING}"

az keyvault secret set \
  --vault-name nexusgames-prod-kv \
  --name prod-eventhub-connection-string \
  --value "${EVENTHUB_CONN_STRING}"
```

## Deployment

### 1. Update Service Account Annotations

Edit the service account in `secrets/external-secrets.yaml` and replace placeholders:

```bash
# Get the client ID
IDENTITY_CLIENT_ID=$(az identity show \
  --name nexusgames-external-secrets-identity \
  --resource-group nexusgames-prod-rg \
  --query 'clientId' -o tsv)

TENANT_ID=$(az account show --query 'tenantId' -o tsv)

# Update the service account annotations
kubectl annotate serviceaccount external-secrets-sa \
  --namespace applications \
  azure.workload.identity/client-id="${IDENTITY_CLIENT_ID}" \
  azure.workload.identity/tenant-id="${TENANT_ID}" \
  --overwrite
```

### 2. Deploy External Secrets

```bash
# Apply the external secrets configuration
kubectl apply -f postgres-secret.yaml
kubectl apply -f redis-secret.yaml
kubectl apply -f kafka-secret.yaml
```

### 3. Verify Secret Synchronization

```bash
# Check ExternalSecret status
kubectl get externalsecrets -n applications

# Expected output:
# NAME                   STORE                      REFRESH INTERVAL   STATUS   READY
# postgres-credentials   azure-keyvault-production  1h                 Synced   True
# redis-credentials      azure-keyvault-production  1h                 Synced   True
# kafka-credentials      azure-keyvault-production  1h                 Synced   True

# Verify generated secrets exist
kubectl get secrets -n applications | grep -E '(postgres|redis|kafka)-credentials'

# Check secret data
kubectl get secret postgres-credentials -n applications -o jsonpath='{.data}' | jq
```

### 4. Test Secret Access

```bash
# Create a test pod
kubectl run test-db-connection \
  --image=postgres:15-alpine \
  --rm -it \
  --restart=Never \
  --namespace=applications \
  --env="PGPASSWORD=$(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_PASSWORD}' | base64 -d)" \
  -- psql -h $(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_HOST}' | base64 -d) \
       -U $(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_USER}' | base64 -d) \
       -d $(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_DB}' | base64 -d) \
       -c "SELECT version();"
```

## Monitoring

### Check ExternalSecret Events

```bash
kubectl describe externalsecret postgres-credentials -n applications
```

### View ESO Logs

```bash
kubectl logs -n external-secrets-system -l app.kubernetes.io/name=external-secrets
```

### Monitor Secret Refresh

External Secrets are refreshed every 1 hour. Check the `status.refreshTime` field:

```bash
kubectl get externalsecret postgres-credentials -n applications -o jsonpath='{.status.refreshTime}'
```

## Troubleshooting

### Secret Not Syncing

1. Check ExternalSecret status:
```bash
kubectl get externalsecret postgres-credentials -n applications -o yaml
```

2. Verify SecretStore connectivity:
```bash
kubectl get secretstore azure-keyvault-production -n applications -o yaml
```

3. Check ESO controller logs:
```bash
kubectl logs -n external-secrets-system -l app.kubernetes.io/name=external-secrets --tail=100
```

### Authentication Failures

1. Verify Workload Identity annotations:
```bash
kubectl get serviceaccount external-secrets-sa -n applications -o yaml
```

2. Check federated identity configuration:
```bash
az identity federated-credential show \
  --name nexusgames-external-secrets-federation \
  --identity-name nexusgames-external-secrets-identity \
  --resource-group nexusgames-prod-rg
```

3. Verify Key Vault permissions:
```bash
az role assignment list \
  --assignee $(az identity show --name nexusgames-external-secrets-identity --resource-group nexusgames-prod-rg --query 'principalId' -o tsv) \
  --scope $(az keyvault show --name nexusgames-prod-kv --query 'id' -o tsv)
```

### Missing Secrets in Key Vault

List all secrets in Key Vault:
```bash
az keyvault secret list --vault-name nexusgames-prod-kv --query '[].name' -o tsv
```

## Security Best Practices

1. **Principle of Least Privilege**: Grant only necessary permissions to managed identity
2. **Secret Rotation**: Regularly rotate secrets in Azure Key Vault
3. **Audit Logging**: Enable Azure Monitor logging for Key Vault access
4. **Network Isolation**: Use Private Link for Key Vault access from AKS
5. **Encryption**: Enable encryption at rest for Key Vault (HSM-backed for PCI DSS)
6. **Backup**: Enable soft-delete and purge protection on Key Vault
7. **Access Control**: Use Azure RBAC for fine-grained access control

## References

- [External Secrets Operator Documentation](https://external-secrets.io/)
- [Azure Workload Identity](https://azure.github.io/azure-workload-identity/)
- [Azure Key Vault Best Practices](https://docs.microsoft.com/azure/key-vault/general/best-practices)
- [AKS Workload Identity](https://learn.microsoft.com/azure/aks/workload-identity-overview)
