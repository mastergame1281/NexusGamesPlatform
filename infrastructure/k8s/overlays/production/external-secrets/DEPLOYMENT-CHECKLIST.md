# External Secrets Deployment Checklist for Production

This checklist ensures proper deployment of External Secrets Operator integration with Azure Key Vault for the NexusGames production environment.

## Pre-Deployment Checklist

### 1. Azure Infrastructure Prerequisites

- [ ] Azure Key Vault created: `nexusgames-prod-kv`
  - [ ] HSM-backed for PCI DSS compliance
  - [ ] RBAC authorization enabled
  - [ ] Purge protection enabled
  - [ ] Soft-delete enabled (90-day retention)
  - [ ] Private endpoint configured (optional but recommended)

- [ ] AKS Cluster configured with Workload Identity
  - [ ] OIDC issuer enabled
  - [ ] Workload Identity enabled
  - [ ] Cluster version: 1.25+ (for Workload Identity support)

- [ ] Azure Managed Services provisioned
  - [ ] Azure Database for PostgreSQL - Flexible Server
  - [ ] Azure Cache for Redis - Premium tier
  - [ ] Azure Event Hubs (Kafka-compatible)

### 2. Managed Identity Configuration

- [ ] User-assigned managed identity created: `nexusgames-external-secrets-identity`
- [ ] Federated credential configured for service account
  - Service Account: `external-secrets-sa`
  - Namespace: `applications`
  - Audience: `api://AzureADTokenExchange`
- [ ] Key Vault access granted
  - Role: `Key Vault Secrets Officer`
  - Scope: `nexusgames-prod-kv`

### 3. External Secrets Operator Installation

- [ ] External Secrets Operator installed in cluster
  ```bash
  helm install external-secrets \
    external-secrets/external-secrets \
    --namespace external-secrets-system \
    --create-namespace \
    --set installCRDs=true
  ```
- [ ] CRDs verified: `kubectl get crd | grep external-secrets`
- [ ] Operator pod running: `kubectl get pods -n external-secrets-system`

### 4. Kubernetes Namespaces

- [ ] Namespace created: `applications`
- [ ] Namespace created: `gateway`
- [ ] Namespace created: `messaging`

## Secret Population Checklist

### PostgreSQL Secrets in Azure Key Vault

Create individual secrets:
- [ ] `prod-postgres-host` = `nexusgames-prod-db.postgres.database.azure.com`
- [ ] `prod-postgres-port` = `5432`
- [ ] `prod-postgres-user` = `nexusgames_admin`
- [ ] `prod-postgres-password` = `<SECURE_PASSWORD>`
- [ ] `prod-postgres-database` = `nexusgames_prod`

Or create composite secret:
- [ ] `prod-postgres-credentials` = JSON object with all fields

Commands:
```bash
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-postgres-host --value "nexusgames-prod-db.postgres.database.azure.com"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-postgres-port --value "5432"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-postgres-user --value "nexusgames_admin"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-postgres-password --value "<PASSWORD>"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-postgres-database --value "nexusgames_prod"
```

### Redis Secrets in Azure Key Vault

- [ ] `prod-redis-host` = Azure Cache hostname
- [ ] `prod-redis-port` = `6380` (SSL port)
- [ ] `prod-redis-password` = Primary access key
- [ ] `prod-redis-cluster-endpoints` = Cluster endpoints (if using Premium tier)

Commands:
```bash
REDIS_HOST=$(az redis show --name nexusgames-prod-cache --resource-group nexusgames-prod-rg --query 'hostName' -o tsv)
REDIS_PASSWORD=$(az redis list-keys --name nexusgames-prod-cache --resource-group nexusgames-prod-rg --query 'primaryKey' -o tsv)

az keyvault secret set --vault-name nexusgames-prod-kv --name prod-redis-host --value "${REDIS_HOST}"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-redis-port --value "6380"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-redis-password --value "${REDIS_PASSWORD}"
```

### Kafka (Event Hubs) Secrets in Azure Key Vault

- [ ] `prod-kafka-bootstrap-servers` = `nexusgames-prod-events.servicebus.windows.net:9093`
- [ ] `prod-kafka-sasl-username` = `$ConnectionString`
- [ ] `prod-kafka-sasl-password` = Event Hubs connection string
- [ ] `prod-eventhub-connection-string` = Full connection string

Commands:
```bash
EVENTHUB_CONN=$(az eventhubs namespace authorization-rule keys list \
  --resource-group nexusgames-prod-rg \
  --namespace-name nexusgames-prod-events \
  --name RootManageSharedAccessKey \
  --query 'primaryConnectionString' -o tsv)

az keyvault secret set --vault-name nexusgames-prod-kv --name prod-kafka-bootstrap-servers --value "nexusgames-prod-events.servicebus.windows.net:9093"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-kafka-sasl-username --value '$ConnectionString'
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-kafka-sasl-password --value "${EVENTHUB_CONN}"
az keyvault secret set --vault-name nexusgames-prod-kv --name prod-eventhub-connection-string --value "${EVENTHUB_CONN}"
```

## Deployment Steps

### 1. Update Service Account Annotations

- [ ] Get managed identity client ID
  ```bash
  IDENTITY_CLIENT_ID=$(az identity show \
    --name nexusgames-external-secrets-identity \
    --resource-group nexusgames-prod-rg \
    --query 'clientId' -o tsv)

  TENANT_ID=$(az account show --query 'tenantId' -o tsv)
  ```

- [ ] Update service account in `secrets/external-secrets.yaml`
  - Replace `AZURE_CLIENT_ID_PLACEHOLDER` with actual client ID
  - Replace `AZURE_TENANT_ID_PLACEHOLDER` with actual tenant ID

### 2. Deploy SecretStore

- [ ] Apply SecretStore for `applications` namespace
  ```bash
  kubectl apply -f secrets/external-secrets.yaml
  ```

- [ ] Verify SecretStore is ready
  ```bash
  kubectl get secretstore azure-keyvault-production -n applications
  ```

### 3. Deploy ExternalSecrets

- [ ] Apply PostgreSQL ExternalSecret
  ```bash
  kubectl apply -f external-secrets/postgres-secret.yaml
  ```

- [ ] Apply Redis ExternalSecret
  ```bash
  kubectl apply -f external-secrets/redis-secret.yaml
  ```

- [ ] Apply Kafka ExternalSecret
  ```bash
  kubectl apply -f external-secrets/kafka-secret.yaml
  ```

### 4. Verify Secret Synchronization

- [ ] Check ExternalSecret status
  ```bash
  kubectl get externalsecrets -n applications

  # Expected output shows STATUS: SecretSynced, READY: True
  ```

- [ ] Verify Kubernetes secrets were created
  ```bash
  kubectl get secrets -n applications | grep -E '(postgres|redis|kafka)-credentials'
  ```

- [ ] Inspect secret data (verify keys exist)
  ```bash
  kubectl get secret postgres-credentials -n applications -o jsonpath='{.data}' | jq 'keys'
  kubectl get secret redis-credentials -n applications -o jsonpath='{.data}' | jq 'keys'
  kubectl get secret kafka-credentials -n applications -o jsonpath='{.data}' | jq 'keys'
  ```

### 5. Deploy Database ConfigMap

- [ ] Apply database configuration ConfigMap
  ```bash
  kubectl apply -f configmaps/database-config.yaml
  ```

- [ ] Verify ConfigMap
  ```bash
  kubectl get configmap database-config -n applications
  kubectl describe configmap database-config -n applications
  ```

## Post-Deployment Validation

### 1. Secret Refresh Testing

- [ ] Wait for refresh interval (1 hour) or trigger manual refresh
- [ ] Verify secrets are updated after rotation in Key Vault
- [ ] Check ExternalSecret events for refresh activity
  ```bash
  kubectl describe externalsecret postgres-credentials -n applications
  ```

### 2. Connection Testing

#### PostgreSQL Connection Test

- [ ] Deploy test pod
  ```bash
  kubectl run test-postgres \
    --image=postgres:15-alpine \
    --rm -it --restart=Never \
    --namespace=applications \
    --env="PGPASSWORD=$(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_PASSWORD}' | base64 -d)" \
    -- psql -h $(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_HOST}' | base64 -d) \
         -U $(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_USER}' | base64 -d) \
         -d $(kubectl get secret postgres-credentials -n applications -o jsonpath='{.data.POSTGRES_DB}' | base64 -d) \
         -c "SELECT version();"
  ```

#### Redis Connection Test

- [ ] Deploy test pod
  ```bash
  kubectl run test-redis \
    --image=redis:7-alpine \
    --rm -it --restart=Never \
    --namespace=applications \
    -- redis-cli -h $(kubectl get secret redis-credentials -n applications -o jsonpath='{.data.REDIS_HOST}' | base64 -d) \
                 -p $(kubectl get secret redis-credentials -n applications -o jsonpath='{.data.REDIS_PORT}' | base64 -d) \
                 -a $(kubectl get secret redis-credentials -n applications -o jsonpath='{.data.REDIS_PASSWORD}' | base64 -d) \
                 --tls \
                 PING
  ```

#### Kafka Connection Test

- [ ] Deploy Kafka test consumer/producer
- [ ] Verify connectivity to Event Hubs Kafka endpoint

### 3. Monitoring Setup

- [ ] Configure Azure Monitor alerts for Key Vault access
- [ ] Set up Kubernetes events monitoring for ExternalSecrets
- [ ] Configure Prometheus metrics for External Secrets Operator (if available)
- [ ] Set up alerts for secret sync failures

### 4. Security Validation

- [ ] Verify RBAC permissions are minimal (principle of least privilege)
- [ ] Confirm managed identity has only required Key Vault permissions
- [ ] Audit Key Vault access logs in Azure Monitor
- [ ] Verify secrets are not exposed in logs or events
- [ ] Confirm TLS/SSL is enforced for all connections

## Troubleshooting Guide

### Secret Not Syncing

**Symptom**: ExternalSecret shows status other than `SecretSynced`

**Steps**:
1. Check ExternalSecret status and events
   ```bash
   kubectl describe externalsecret <name> -n applications
   ```

2. Review External Secrets Operator logs
   ```bash
   kubectl logs -n external-secrets-system -l app.kubernetes.io/name=external-secrets --tail=100
   ```

3. Verify SecretStore is valid
   ```bash
   kubectl get secretstore azure-keyvault-production -n applications -o yaml
   ```

4. Check service account annotations
   ```bash
   kubectl get serviceaccount external-secrets-sa -n applications -o yaml
   ```

### Authentication Failures

**Symptom**: Logs show "failed to get secret" or authentication errors

**Steps**:
1. Verify federated credential configuration
   ```bash
   az identity federated-credential show \
     --name nexusgames-external-secrets-federation \
     --identity-name nexusgames-external-secrets-identity \
     --resource-group nexusgames-prod-rg
   ```

2. Check OIDC issuer matches
   ```bash
   az aks show --resource-group nexusgames-prod-rg --name nexusgames-prod-aks --query 'oidcIssuerProfile.issuerUrl'
   ```

3. Verify Key Vault role assignments
   ```bash
   az role assignment list --assignee <MANAGED_IDENTITY_PRINCIPAL_ID> --scope <KEY_VAULT_ID>
   ```

### Missing Secrets in Key Vault

**Symptom**: ExternalSecret fails with "secret not found"

**Steps**:
1. List all secrets in Key Vault
   ```bash
   az keyvault secret list --vault-name nexusgames-prod-kv --query '[].name' -o tsv
   ```

2. Verify secret name matches exactly (case-sensitive)

3. Check secret is enabled and not expired
   ```bash
   az keyvault secret show --vault-name nexusgames-prod-kv --name <secret-name>
   ```

## Rollback Procedure

If deployment fails:

1. [ ] Remove ExternalSecrets
   ```bash
   kubectl delete -f external-secrets/postgres-secret.yaml
   kubectl delete -f external-secrets/redis-secret.yaml
   kubectl delete -f external-secrets/kafka-secret.yaml
   ```

2. [ ] Create manual secrets as fallback
   ```bash
   kubectl create secret generic postgres-credentials \
     --from-literal=POSTGRES_HOST=<host> \
     --from-literal=POSTGRES_PASSWORD=<password> \
     --namespace=applications
   ```

3. [ ] Investigate and fix root cause before redeploying

## Success Criteria

- [ ] All ExternalSecrets show STATUS: `SecretSynced` and READY: `True`
- [ ] Kubernetes secrets created with correct keys
- [ ] Connection tests succeed for PostgreSQL, Redis, and Kafka
- [ ] Secrets automatically refresh after Key Vault updates
- [ ] No authentication errors in External Secrets Operator logs
- [ ] Audit logs show proper access patterns in Azure Monitor

## Maintenance Tasks

### Regular (Weekly)
- [ ] Review External Secrets Operator logs for errors
- [ ] Verify secret sync status across all namespaces
- [ ] Check Azure Key Vault access logs for anomalies

### Monthly
- [ ] Test secret rotation process
- [ ] Review and update federated credentials if needed
- [ ] Audit Key Vault access permissions
- [ ] Test disaster recovery procedures

### Quarterly
- [ ] Review and update External Secrets Operator version
- [ ] Audit all secrets in Key Vault for compliance
- [ ] Test complete failover scenario
- [ ] Review and update documentation

## Documentation Links

- [External Secrets Operator Documentation](https://external-secrets.io/)
- [Azure Workload Identity](https://azure.github.io/azure-workload-identity/)
- [Azure Key Vault Best Practices](https://docs.microsoft.com/azure/key-vault/general/best-practices)
- [Internal README](./README.md)

## Sign-Off

- [ ] DevOps Team Lead: _________________ Date: _______
- [ ] Security Officer: _________________ Date: _______
- [ ] Platform Architect: _________________ Date: _______
