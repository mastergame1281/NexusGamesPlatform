# Staging Environment Configuration Plan

## Overview

**Goal:** Configure all 13 NexusGames microservices for staging deployment on Azure AKS with proper environment variables, secrets management via Azure Key Vault, and inter-service communication via Kubernetes DNS.

**Current State:**
- Azure AKS cluster deployed in East US
- Azure PostgreSQL Flexible Server: `nexusgames-staging-psql.postgres.database.azure.com`
- Azure Key Vault: `nexusgames-staging2-kv`
- 5 databases exist (moneymatrix, bonusengine, gammatrix, datahub, casinoengine)
- 8 databases missing (auth_service, partner_matrix, etc.)
- Secrets Store CSI Driver NOT installed
- Services using localhost configurations

**Target State:**
- All secrets stored in Azure Key Vault
- Secrets Store CSI Driver syncing secrets to K8s
- All databases created in Azure PostgreSQL
- ApplicationSet configured with staging environment variables
- Inter-service communication via K8s DNS

---

## Phase 1: Infrastructure Setup

### Task 1.1: Install Azure Key Vault Secrets Store CSI Driver

**File:** `infrastructure/k8s/base/secrets-store-csi/install.yaml`

**Why:** The Secrets Store CSI Driver allows pods to mount secrets from Azure Key Vault as volumes, enabling secure secrets management without storing secrets in K8s.

**Steps:**

1. Create the installation manifest:

```yaml
# infrastructure/k8s/base/secrets-store-csi/install.yaml
# Install via Helm - run these commands
# helm repo add secrets-store-csi-driver https://kubernetes-sigs.github.io/secrets-store-csi-driver/charts
# helm install csi-secrets-store secrets-store-csi-driver/secrets-store-csi-driver --namespace kube-system
# helm repo add csi-secrets-store-provider-azure https://azure.github.io/secrets-store-csi-driver-provider-azure/charts
# helm install csi-secrets-store-provider-azure csi-secrets-store-provider-azure/csi-secrets-store-provider-azure --namespace kube-system
```

2. Run installation commands:

```bash
# Add Helm repos
helm repo add secrets-store-csi-driver https://kubernetes-sigs.github.io/secrets-store-csi-driver/charts
helm repo add csi-secrets-store-provider-azure https://azure.github.io/secrets-store-csi-driver-provider-azure/charts
helm repo update

# Install Secrets Store CSI Driver
helm install csi-secrets-store secrets-store-csi-driver/secrets-store-csi-driver \
  --namespace kube-system \
  --set syncSecret.enabled=true \
  --set enableSecretRotation=true

# Install Azure Provider
helm install csi-secrets-store-provider-azure csi-secrets-store-provider-azure/csi-secrets-store-provider-azure \
  --namespace kube-system
```

**Verification:**
```bash
kubectl get pods -n kube-system | grep secrets-store
# Expected: secrets-store-csi-driver-* and csi-secrets-store-provider-azure-* pods running
```

---

### Task 1.2: Create Missing PostgreSQL Databases

**Why:** Each microservice requires its own database for data isolation per the microservices architecture.

**Steps:**

1. Connect to PostgreSQL and create databases:

```bash
# Get PostgreSQL admin password from Key Vault
PGPASSWORD=$(az keyvault secret show --vault-name nexusgames-staging2-kv --name postgres-admin-password --query value -o tsv)

# Create missing databases
kubectl run psql-temp --rm -i --restart=Never --image=postgres:15 -n applications -- psql "postgresql://pgadmin:${PGPASSWORD}@nexusgames-staging-psql.postgres.database.azure.com:5432/postgres?sslmode=require" <<EOF
CREATE DATABASE auth_service;
CREATE DATABASE partner_matrix;
CREATE DATABASE white_label_engine;
CREATE DATABASE odds_matrix;
CREATE DATABASE analytics_platform;
CREATE DATABASE compliance_engine;
CREATE DATABASE notification_gateway;
CREATE DATABASE api_gateway;
EOF
```

**Verification:**
```bash
az postgres flexible-server db list --resource-group nexusgames-staging-rg --server-name nexusgames-staging-psql --query "[].name" -o table
# Expected: All 13 databases listed
```

---

### Task 1.3: Store Secrets in Azure Key Vault

**Why:** Centralizing secrets in Key Vault provides secure storage, access control, and audit logging.

**Secrets to create:**

| Secret Name | Description | Example Value |
|-------------|-------------|---------------|
| `postgres-admin-password` | PostgreSQL admin password | (generate secure) |
| `postgres-connection-string` | Full connection string | `postgresql://...` |
| `jwt-secret` | JWT signing secret | (generate 64 char) |
| `jwt-refresh-secret` | JWT refresh token secret | (generate 64 char) |
| `encryption-master-key` | AES-256 encryption key | (generate 64 hex) |
| `redis-password` | Redis password | (generate secure) |
| `internal-api-key` | Inter-service API key | (generate UUID) |
| `kafka-password` | Kafka SASL password | (if applicable) |

**Steps:**

```bash
# Generate and store secrets
az keyvault secret set --vault-name nexusgames-staging2-kv --name jwt-secret --value "$(openssl rand -base64 48)"
az keyvault secret set --vault-name nexusgames-staging2-kv --name jwt-refresh-secret --value "$(openssl rand -base64 48)"
az keyvault secret set --vault-name nexusgames-staging2-kv --name encryption-master-key --value "$(openssl rand -hex 32)"
az keyvault secret set --vault-name nexusgames-staging2-kv --name internal-api-key --value "$(uuidgen)"
az keyvault secret set --vault-name nexusgames-staging2-kv --name redis-password --value "$(openssl rand -base64 24)"
```

**Verification:**
```bash
az keyvault secret list --vault-name nexusgames-staging2-kv --query "[].name" -o table
```

---

## Phase 2: Configuration Management

### Task 2.1: Create Workload Identity for AKS

**File:** `infrastructure/terraform/layers/layer2-compute/workload-identity.tf`

**Why:** Workload Identity allows pods to authenticate to Azure Key Vault without storing credentials.

**Steps:**

1. Enable workload identity on AKS (if not already):

```bash
# Check if enabled
az aks show --resource-group nexusgames-staging-rg --name nexusgames-staging-aks --query "securityProfile.workloadIdentity"

# Enable if needed
az aks update --resource-group nexusgames-staging-rg --name nexusgames-staging-aks --enable-workload-identity --enable-oidc-issuer
```

2. Create User Assigned Managed Identity:

```bash
# Create identity
az identity create --name nexusgames-staging-workload-id --resource-group nexusgames-staging-rg --location eastus

# Get identity details
CLIENT_ID=$(az identity show --name nexusgames-staging-workload-id --resource-group nexusgames-staging-rg --query clientId -o tsv)
TENANT_ID=$(az account show --query tenantId -o tsv)

# Grant Key Vault access
az keyvault set-policy --name nexusgames-staging2-kv --object-id $(az identity show --name nexusgames-staging-workload-id --resource-group nexusgames-staging-rg --query principalId -o tsv) --secret-permissions get list
```

3. Create federated credential:

```bash
AKS_OIDC_ISSUER=$(az aks show --resource-group nexusgames-staging-rg --name nexusgames-staging-aks --query "oidcIssuerProfile.issuerUrl" -o tsv)

az identity federated-credential create \
  --name nexusgames-staging-federated \
  --identity-name nexusgames-staging-workload-id \
  --resource-group nexusgames-staging-rg \
  --issuer "${AKS_OIDC_ISSUER}" \
  --subject system:serviceaccount:applications:nexusgames-sa \
  --audience api://AzureADTokenExchange
```

---

### Task 2.2: Create SecretProviderClass

**File:** `infrastructure/k8s/overlays/staging/secrets/secret-provider-class.yaml`

**Why:** SecretProviderClass defines how to fetch secrets from Azure Key Vault and optionally sync them to K8s Secrets.

```yaml
# infrastructure/k8s/overlays/staging/secrets/secret-provider-class.yaml
apiVersion: secrets-store.csi.x-k8s.io/v1
kind: SecretProviderClass
metadata:
  name: nexusgames-keyvault-secrets
  namespace: applications
spec:
  provider: azure
  parameters:
    usePodIdentity: "false"
    useVMManagedIdentity: "false"
    clientID: "${CLIENT_ID}"  # Replace with actual client ID
    keyvaultName: "nexusgames-staging2-kv"
    tenantId: "${TENANT_ID}"  # Replace with actual tenant ID
    objects: |
      array:
        - |
          objectName: jwt-secret
          objectType: secret
        - |
          objectName: jwt-refresh-secret
          objectType: secret
        - |
          objectName: encryption-master-key
          objectType: secret
        - |
          objectName: postgres-admin-password
          objectType: secret
        - |
          objectName: internal-api-key
          objectType: secret
        - |
          objectName: redis-password
          objectType: secret
  secretObjects:
    - secretName: nexusgames-common-secrets
      type: Opaque
      data:
        - objectName: jwt-secret
          key: JWT_SECRET
        - objectName: jwt-refresh-secret
          key: JWT_REFRESH_SECRET
        - objectName: encryption-master-key
          key: ENCRYPTION_MASTER_KEY
        - objectName: postgres-admin-password
          key: DB_PASSWORD
        - objectName: internal-api-key
          key: INTERNAL_API_KEY
        - objectName: redis-password
          key: REDIS_PASSWORD
```

**Apply:**
```bash
kubectl apply -f infrastructure/k8s/overlays/staging/secrets/secret-provider-class.yaml
```

---

### Task 2.3: Create Service Account with Workload Identity

**File:** `infrastructure/k8s/overlays/staging/service-account.yaml`

```yaml
# infrastructure/k8s/overlays/staging/service-account.yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: nexusgames-sa
  namespace: applications
  annotations:
    azure.workload.identity/client-id: "${CLIENT_ID}"  # Replace with actual
  labels:
    azure.workload.identity/use: "true"
```

**Apply:**
```bash
kubectl apply -f infrastructure/k8s/overlays/staging/service-account.yaml
```

---

### Task 2.4: Create Staging ConfigMap

**File:** `infrastructure/k8s/overlays/staging/configmaps/staging-config.yaml`

**Why:** ConfigMap stores non-sensitive environment-specific configuration.

```yaml
# infrastructure/k8s/overlays/staging/configmaps/staging-config.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: nexusgames-staging-config
  namespace: applications
data:
  # Environment
  NODE_ENV: "staging"

  # PostgreSQL (Azure PostgreSQL Flexible Server)
  DB_HOST: "nexusgames-staging-psql.postgres.database.azure.com"
  DB_PORT: "5432"
  DB_USERNAME: "pgadmin"
  DB_SSL: "true"
  DB_SYNCHRONIZE: "false"
  DB_LOGGING: "true"

  # Redis (in-cluster)
  REDIS_HOST: "redis.applications.svc.cluster.local"
  REDIS_PORT: "6379"

  # Kafka (in-cluster)
  KAFKA_BROKER: "kafka.applications.svc.cluster.local:9092"
  KAFKA_ENABLED: "true"

  # Inter-service URLs (K8s DNS)
  API_GATEWAY_URL: "http://api-gateway.applications.svc.cluster.local:3000"
  AUTH_SERVICE_URL: "http://auth-service.applications.svc.cluster.local:3000"
  GAMMATRIX_CORE_URL: "http://gammatrix-core.applications.svc.cluster.local:3000"
  MONEY_MATRIX_URL: "http://money-matrix.applications.svc.cluster.local:3000"
  BONUS_ENGINE_URL: "http://bonus-engine.applications.svc.cluster.local:3000"
  CASINO_ENGINE_URL: "http://casino-engine.applications.svc.cluster.local:3000"
  DATA_HUB_URL: "http://data-hub.applications.svc.cluster.local:3000"
  PARTNER_MATRIX_URL: "http://partner-matrix.applications.svc.cluster.local:3000"
  WHITE_LABEL_ENGINE_URL: "http://white-label-engine.applications.svc.cluster.local:3000"
  ODDS_MATRIX_URL: "http://odds-matrix.applications.svc.cluster.local:3000"
  NOTIFICATION_GATEWAY_URL: "http://notification-gateway.applications.svc.cluster.local:3000"
  ANALYTICS_PLATFORM_URL: "http://analytics-platform.applications.svc.cluster.local:3000"
  COMPLIANCE_ENGINE_URL: "http://compliance-engine.applications.svc.cluster.local:3000"

  # Logging
  LOG_LEVEL: "info"

  # Security
  CORS_ORIGIN: "https://staging.nexusgames.xyz"
```

**Apply:**
```bash
kubectl apply -f infrastructure/k8s/overlays/staging/configmaps/staging-config.yaml
```

---

## Phase 3: Update ApplicationSet

### Task 3.1: Update ApplicationSet with Environment Configuration

**File:** `infrastructure/argocd/applicationsets/nexusgames-services.yaml`

**Why:** Add database names, service account, and volume mounts for secrets.

**Changes to make:**

1. Add `db` field to each service in the matrix
2. Add `serviceAccountName` to pod spec
3. Add volume mount for secrets
4. Add envFrom for ConfigMap and Secrets

**Updated service definitions:**

```yaml
# Add to each service element in the matrix
- name: api-gateway
  syncWave: "1"
  replicas: "2"
  cpu: "500m"
  memory: "512Mi"
  db: "api_gateway"
  port: "3000"

- name: auth-service
  syncWave: "1"
  replicas: "2"
  cpu: "500m"
  memory: "512Mi"
  db: "auth_service"
  port: "3000"

- name: gammatrix-core
  syncWave: "2"
  replicas: "2"
  cpu: "1000m"
  memory: "1Gi"
  db: "gammatrix"
  port: "3000"

- name: money-matrix
  syncWave: "2"
  replicas: "2"
  cpu: "1000m"
  memory: "1Gi"
  db: "moneymatrix"
  port: "3000"

- name: bonus-engine
  syncWave: "3"
  replicas: "2"
  cpu: "500m"
  memory: "512Mi"
  db: "bonusengine"
  port: "3000"

- name: casino-engine
  syncWave: "3"
  replicas: "2"
  cpu: "500m"
  memory: "512Mi"
  db: "casinoengine"
  port: "3000"

- name: data-hub
  syncWave: "2"
  replicas: "2"
  cpu: "500m"
  memory: "512Mi"
  db: "datahub"
  port: "3000"

- name: partner-matrix
  syncWave: "3"
  replicas: "2"
  cpu: "500m"
  memory: "512Mi"
  db: "partner_matrix"
  port: "3000"

- name: white-label-engine
  syncWave: "3"
  replicas: "2"
  cpu: "500m"
  memory: "512Mi"
  db: "white_label_engine"
  port: "3000"

- name: odds-matrix
  syncWave: "3"
  replicas: "2"
  cpu: "500m"
  memory: "512Mi"
  db: "odds_matrix"
  port: "3000"

- name: notification-gateway
  syncWave: "4"
  replicas: "2"
  cpu: "250m"
  memory: "256Mi"
  db: "notification_gateway"
  port: "3000"

- name: analytics-platform
  syncWave: "4"
  replicas: "2"
  cpu: "500m"
  memory: "512Mi"
  db: "analytics_platform"
  port: "3000"

- name: compliance-engine
  syncWave: "4"
  replicas: "2"
  cpu: "500m"
  memory: "512Mi"
  db: "compliance_engine"
  port: "3000"
```

**Updated Helm values template:**

```yaml
helm:
  releaseName: '{{name}}'
  values: |
    replicaCount: {{replicas}}

    image:
      repository: {{acr}}.azurecr.io/{{name}}
      tag: {{env}}-latest
      pullPolicy: Always

    serviceAccount:
      create: false
      name: nexusgames-sa

    service:
      type: ClusterIP
      port: {{port}}
      targetPort: {{port}}

    resources:
      limits:
        cpu: {{cpu}}
        memory: {{memory}}
      requests:
        cpu: 100m
        memory: 256Mi

    env:
      - name: NODE_ENV
        value: {{env}}
      - name: AGENT_NAME
        value: {{name}}
      - name: PORT
        value: "{{port}}"
      - name: DB_DATABASE
        value: {{db}}
      - name: REDIS_HOST
        value: redis
      - name: REDIS_PORT
        value: "6379"

    envFrom:
      - configMapRef:
          name: nexusgames-staging-config
      - secretRef:
          name: nexusgames-common-secrets

    volumes:
      - name: secrets-store
        csi:
          driver: secrets-store.csi.k8s.io
          readOnly: true
          volumeAttributes:
            secretProviderClass: nexusgames-keyvault-secrets

    volumeMounts:
      - name: secrets-store
        mountPath: "/mnt/secrets-store"
        readOnly: true

    podLabels:
      azure.workload.identity/use: "true"

    livenessProbe:
      httpGet:
        path: /health
        port: {{port}}
      initialDelaySeconds: 30
      periodSeconds: 10

    readinessProbe:
      httpGet:
        path: /health
        port: {{port}}
      initialDelaySeconds: 10
      periodSeconds: 5
```

---

## Phase 4: Service-Specific Configuration

### Task 4.1: Create Per-Service Secrets

**Why:** Some services need service-specific secrets (OAuth keys, payment providers, etc.)

**File:** `infrastructure/k8s/overlays/staging/secrets/service-secrets.yaml`

```yaml
# infrastructure/k8s/overlays/staging/secrets/service-secrets.yaml
---
apiVersion: v1
kind: Secret
metadata:
  name: auth-service-secrets
  namespace: applications
type: Opaque
stringData:
  GOOGLE_CLIENT_ID: ""
  GOOGLE_CLIENT_SECRET: ""
  FACEBOOK_APP_ID: ""
  FACEBOOK_APP_SECRET: ""
---
apiVersion: v1
kind: Secret
metadata:
  name: money-matrix-secrets
  namespace: applications
type: Opaque
stringData:
  STRIPE_API_KEY: ""
  STRIPE_WEBHOOK_SECRET: ""
  PAYPAL_CLIENT_ID: ""
  PAYPAL_SECRET: ""
---
apiVersion: v1
kind: Secret
metadata:
  name: notification-gateway-secrets
  namespace: applications
type: Opaque
stringData:
  SENDGRID_API_KEY: ""
  TWILIO_ACCOUNT_SID: ""
  TWILIO_AUTH_TOKEN: ""
```

---

## Execution Order

Execute tasks in this order:

1. **Task 1.1** - Install Secrets Store CSI Driver
2. **Task 1.2** - Create missing PostgreSQL databases
3. **Task 1.3** - Store secrets in Azure Key Vault
4. **Task 2.1** - Create Workload Identity
5. **Task 2.2** - Create SecretProviderClass
6. **Task 2.3** - Create Service Account
7. **Task 2.4** - Create Staging ConfigMap
8. **Task 3.1** - Update ApplicationSet
9. **Task 4.1** - Create per-service secrets
10. **Sync ArgoCD** - Trigger sync to apply changes

---

## Verification Checklist

- [ ] Secrets Store CSI Driver pods running in kube-system
- [ ] All 13 databases created in PostgreSQL
- [ ] All secrets stored in Key Vault
- [ ] Workload Identity configured and federated
- [ ] SecretProviderClass created in applications namespace
- [ ] Service Account with workload identity annotation
- [ ] ConfigMap created with staging values
- [ ] ApplicationSet updated with new configuration
- [ ] All pods running and healthy
- [ ] Services communicating via K8s DNS
- [ ] Secrets mounted correctly in pods

---

## Rollback Plan

If issues occur:

1. **Revert ApplicationSet:**
   ```bash
   git checkout HEAD~1 -- infrastructure/argocd/applicationsets/nexusgames-services.yaml
   kubectl apply -f infrastructure/argocd/applicationsets/nexusgames-services.yaml
   ```

2. **Delete problematic resources:**
   ```bash
   kubectl delete secretproviderclass nexusgames-keyvault-secrets -n applications
   kubectl delete configmap nexusgames-staging-config -n applications
   ```

3. **Uninstall CSI Driver (if causing issues):**
   ```bash
   helm uninstall csi-secrets-store-provider-azure -n kube-system
   helm uninstall csi-secrets-store -n kube-system
   ```

---

**Plan Version:** 1.0
**Created:** 2025-12-21
**Author:** Claude Code
