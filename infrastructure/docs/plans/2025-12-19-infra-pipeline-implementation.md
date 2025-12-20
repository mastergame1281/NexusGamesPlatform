# Infrastructure Provisioning Pipeline Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Create a GitOps-driven Azure DevOps pipeline that provisions complete infrastructure in layers and deploys all 13 microservices via ArgoCD App-of-Apps.

**Architecture:** 4-layer Terraform provisioning (Foundation → Data → Compute → Platform) with separate state files per layer. ArgoCD App-of-Apps pattern deploys services in sync waves respecting dependencies.

**Tech Stack:** Azure DevOps Pipelines, Terraform 1.5+, Azure (AKS, PostgreSQL, Storage), ArgoCD, Helm, Kustomize

---

## Phase 1: Layer-Based Terraform Structure

### Task 1: Create Layer 0 - Foundation

**Files:**
- Create: `infrastructure/terraform/layers/layer0-foundation/main.tf`
- Create: `infrastructure/terraform/layers/layer0-foundation/variables.tf`
- Create: `infrastructure/terraform/layers/layer0-foundation/outputs.tf`
- Create: `infrastructure/terraform/layers/layer0-foundation/backend.tf`
- Create: `infrastructure/terraform/layers/layer0-foundation/providers.tf`

**Step 1: Create directory structure**

```bash
mkdir -p infrastructure/terraform/layers/layer0-foundation
```

**Step 2: Create backend.tf**

```hcl
# infrastructure/terraform/layers/layer0-foundation/backend.tf
terraform {
  backend "azurerm" {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    # Key is set dynamically: {environment}/layer0-foundation.tfstate
  }
}
```

**Step 3: Create providers.tf**

```hcl
# infrastructure/terraform/layers/layer0-foundation/providers.tf
terraform {
  required_version = ">= 1.5.0"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.80"
    }
  }
}

provider "azurerm" {
  features {
    key_vault {
      purge_soft_delete_on_destroy = false
    }
  }
}
```

**Step 4: Create variables.tf**

```hcl
# infrastructure/terraform/layers/layer0-foundation/variables.tf
variable "environment" {
  description = "Environment name (staging, prod)"
  type        = string
}

variable "location" {
  description = "Azure region"
  type        = string
}

variable "project_name" {
  description = "Project name for resource naming"
  type        = string
  default     = "nexusgames"
}

variable "vnet_address_space" {
  description = "VNet address space"
  type        = list(string)
  default     = ["10.0.0.0/16"]
}

variable "tags" {
  description = "Common tags for all resources"
  type        = map(string)
  default     = {}
}
```

**Step 5: Create main.tf**

```hcl
# infrastructure/terraform/layers/layer0-foundation/main.tf
locals {
  resource_prefix = "${var.project_name}-${var.environment}"
  common_tags = merge(var.tags, {
    Environment = var.environment
    Project     = var.project_name
    ManagedBy   = "terraform"
    Layer       = "foundation"
  })
}

# Resource Group
resource "azurerm_resource_group" "main" {
  name     = "${local.resource_prefix}-rg"
  location = var.location
  tags     = local.common_tags
}

# Use existing networking module
module "networking" {
  source = "../../modules/networking"

  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  environment         = var.environment
  project_name        = var.project_name
  vnet_address_space  = var.vnet_address_space
  tags                = local.common_tags
}

# Use existing key-vault module
module "key_vault" {
  source = "../../modules/key-vault"

  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  environment         = var.environment
  project_name        = var.project_name
  tags                = local.common_tags
}
```

**Step 6: Create outputs.tf**

```hcl
# infrastructure/terraform/layers/layer0-foundation/outputs.tf
output "resource_group_name" {
  description = "Resource group name"
  value       = azurerm_resource_group.main.name
}

output "resource_group_id" {
  description = "Resource group ID"
  value       = azurerm_resource_group.main.id
}

output "vnet_id" {
  description = "Virtual network ID"
  value       = module.networking.vnet_id
}

output "vnet_name" {
  description = "Virtual network name"
  value       = module.networking.vnet_name
}

output "subnet_ids" {
  description = "Map of subnet names to IDs"
  value       = module.networking.subnet_ids
}

output "key_vault_id" {
  description = "Key Vault ID"
  value       = module.key_vault.key_vault_id
}

output "key_vault_uri" {
  description = "Key Vault URI"
  value       = module.key_vault.key_vault_uri
}
```

**Step 7: Validate terraform configuration**

```bash
cd infrastructure/terraform/layers/layer0-foundation
terraform init -backend=false
terraform validate
```
Expected: Success with 0 errors

**Step 8: Commit**

```bash
git add infrastructure/terraform/layers/layer0-foundation/
git commit -m "feat(infra): add layer0-foundation terraform config

Foundation layer includes:
- Resource Group
- Virtual Network with subnets
- Network Security Groups
- Key Vault"
```

---

### Task 2: Create Layer 1 - Data

**Files:**
- Create: `infrastructure/terraform/layers/layer1-data/main.tf`
- Create: `infrastructure/terraform/layers/layer1-data/variables.tf`
- Create: `infrastructure/terraform/layers/layer1-data/outputs.tf`
- Create: `infrastructure/terraform/layers/layer1-data/backend.tf`
- Create: `infrastructure/terraform/layers/layer1-data/providers.tf`
- Create: `infrastructure/terraform/layers/layer1-data/data.tf`

**Step 1: Create directory structure**

```bash
mkdir -p infrastructure/terraform/layers/layer1-data
```

**Step 2: Create backend.tf and providers.tf**

```hcl
# infrastructure/terraform/layers/layer1-data/backend.tf
terraform {
  backend "azurerm" {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
  }
}
```

```hcl
# infrastructure/terraform/layers/layer1-data/providers.tf
terraform {
  required_version = ">= 1.5.0"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.80"
    }
  }
}

provider "azurerm" {
  features {}
}
```

**Step 3: Create data.tf to read Layer 0 outputs**

```hcl
# infrastructure/terraform/layers/layer1-data/data.tf
data "terraform_remote_state" "foundation" {
  backend = "azurerm"

  config = {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    key                  = "${var.environment}/layer0-foundation.tfstate"
  }
}
```

**Step 4: Create variables.tf**

```hcl
# infrastructure/terraform/layers/layer1-data/variables.tf
variable "environment" {
  description = "Environment name (staging, prod)"
  type        = string
}

variable "location" {
  description = "Azure region"
  type        = string
}

variable "project_name" {
  description = "Project name for resource naming"
  type        = string
  default     = "nexusgames"
}

variable "postgres_sku_name" {
  description = "PostgreSQL SKU"
  type        = string
  default     = "GP_Standard_D2s_v3"
}

variable "postgres_storage_mb" {
  description = "PostgreSQL storage in MB"
  type        = number
  default     = 32768
}

variable "postgres_admin_username" {
  description = "PostgreSQL admin username"
  type        = string
  default     = "pgadmin"
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default     = {}
}
```

**Step 5: Create main.tf**

```hcl
# infrastructure/terraform/layers/layer1-data/main.tf
locals {
  resource_prefix = "${var.project_name}-${var.environment}"
  foundation      = data.terraform_remote_state.foundation.outputs
  common_tags = merge(var.tags, {
    Environment = var.environment
    Project     = var.project_name
    ManagedBy   = "terraform"
    Layer       = "data"
  })
}

# Use existing postgresql module
module "postgresql" {
  source = "../../modules/postgresql"

  resource_group_name = local.foundation.resource_group_name
  location            = var.location
  environment         = var.environment
  project_name        = var.project_name
  subnet_id           = local.foundation.subnet_ids["database"]
  key_vault_id        = local.foundation.key_vault_id
  sku_name            = var.postgres_sku_name
  storage_mb          = var.postgres_storage_mb
  admin_username      = var.postgres_admin_username
  tags                = local.common_tags
}

# Use existing storage module
module "storage" {
  source = "../../modules/storage"

  resource_group_name = local.foundation.resource_group_name
  location            = var.location
  environment         = var.environment
  project_name        = var.project_name
  subnet_ids          = [local.foundation.subnet_ids["private-endpoints"]]
  tags                = local.common_tags
}
```

**Step 6: Create outputs.tf**

```hcl
# infrastructure/terraform/layers/layer1-data/outputs.tf
output "postgres_server_name" {
  description = "PostgreSQL server name"
  value       = module.postgresql.server_name
}

output "postgres_server_fqdn" {
  description = "PostgreSQL server FQDN"
  value       = module.postgresql.server_fqdn
}

output "postgres_connection_string_secret" {
  description = "Key Vault secret name for connection string"
  value       = module.postgresql.connection_string_secret_name
}

output "storage_account_name" {
  description = "Storage account name"
  value       = module.storage.storage_account_name
}

output "storage_account_primary_blob_endpoint" {
  description = "Storage account blob endpoint"
  value       = module.storage.primary_blob_endpoint
}
```

**Step 7: Validate and commit**

```bash
cd infrastructure/terraform/layers/layer1-data
terraform init -backend=false
terraform validate
git add infrastructure/terraform/layers/layer1-data/
git commit -m "feat(infra): add layer1-data terraform config

Data layer includes:
- PostgreSQL Flexible Server
- Storage Account with private endpoints"
```

---

### Task 3: Create Layer 2 - Compute

**Files:**
- Create: `infrastructure/terraform/layers/layer2-compute/main.tf`
- Create: `infrastructure/terraform/layers/layer2-compute/variables.tf`
- Create: `infrastructure/terraform/layers/layer2-compute/outputs.tf`
- Create: `infrastructure/terraform/layers/layer2-compute/backend.tf`
- Create: `infrastructure/terraform/layers/layer2-compute/providers.tf`
- Create: `infrastructure/terraform/layers/layer2-compute/data.tf`

**Step 1: Create directory and files**

```bash
mkdir -p infrastructure/terraform/layers/layer2-compute
```

**Step 2: Create data.tf to read Layer 0 and Layer 1 outputs**

```hcl
# infrastructure/terraform/layers/layer2-compute/data.tf
data "terraform_remote_state" "foundation" {
  backend = "azurerm"
  config = {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    key                  = "${var.environment}/layer0-foundation.tfstate"
  }
}

data "terraform_remote_state" "data" {
  backend = "azurerm"
  config = {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    key                  = "${var.environment}/layer1-data.tfstate"
  }
}
```

**Step 3: Create variables.tf**

```hcl
# infrastructure/terraform/layers/layer2-compute/variables.tf
variable "environment" {
  description = "Environment name"
  type        = string
}

variable "location" {
  description = "Azure region"
  type        = string
}

variable "project_name" {
  description = "Project name"
  type        = string
  default     = "nexusgames"
}

variable "aks_node_count" {
  description = "AKS default node count"
  type        = number
  default     = 3
}

variable "aks_node_vm_size" {
  description = "AKS node VM size"
  type        = string
  default     = "Standard_D4s_v3"
}

variable "aks_kubernetes_version" {
  description = "Kubernetes version"
  type        = string
  default     = "1.28"
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default     = {}
}
```

**Step 4: Create main.tf**

```hcl
# infrastructure/terraform/layers/layer2-compute/main.tf
locals {
  resource_prefix = "${var.project_name}-${var.environment}"
  foundation      = data.terraform_remote_state.foundation.outputs
  common_tags = merge(var.tags, {
    Environment = var.environment
    Project     = var.project_name
    ManagedBy   = "terraform"
    Layer       = "compute"
  })
}

# Azure Container Registry
module "acr" {
  source = "../../modules/acr"

  resource_group_name = local.foundation.resource_group_name
  location            = var.location
  environment         = var.environment
  project_name        = var.project_name
  tags                = local.common_tags
}

# Azure Kubernetes Service
module "aks" {
  source = "../../modules/aks"

  resource_group_name    = local.foundation.resource_group_name
  location               = var.location
  environment            = var.environment
  project_name           = var.project_name
  vnet_subnet_id         = local.foundation.subnet_ids["aks"]
  kubernetes_version     = var.aks_kubernetes_version
  default_node_count     = var.aks_node_count
  default_node_vm_size   = var.aks_node_vm_size
  acr_id                 = module.acr.acr_id
  key_vault_id           = local.foundation.key_vault_id
  tags                   = local.common_tags
}
```

**Step 5: Create outputs.tf**

```hcl
# infrastructure/terraform/layers/layer2-compute/outputs.tf
output "acr_login_server" {
  description = "ACR login server"
  value       = module.acr.login_server
}

output "acr_name" {
  description = "ACR name"
  value       = module.acr.acr_name
}

output "aks_cluster_name" {
  description = "AKS cluster name"
  value       = module.aks.cluster_name
}

output "aks_cluster_id" {
  description = "AKS cluster ID"
  value       = module.aks.cluster_id
}

output "aks_kube_config" {
  description = "AKS kubeconfig"
  value       = module.aks.kube_config
  sensitive   = true
}

output "aks_host" {
  description = "AKS API server host"
  value       = module.aks.host
  sensitive   = true
}
```

**Step 6: Add backend.tf and providers.tf (same pattern as Layer 1)**

**Step 7: Validate and commit**

```bash
cd infrastructure/terraform/layers/layer2-compute
terraform init -backend=false
terraform validate
git add infrastructure/terraform/layers/layer2-compute/
git commit -m "feat(infra): add layer2-compute terraform config

Compute layer includes:
- Azure Container Registry
- Azure Kubernetes Service cluster"
```

---

### Task 4: Create Layer 3 - Platform (Terraform portion for monitoring)

**Files:**
- Create: `infrastructure/terraform/layers/layer3-platform/main.tf`
- Create: `infrastructure/terraform/layers/layer3-platform/variables.tf`
- Create: `infrastructure/terraform/layers/layer3-platform/outputs.tf`
- Create: `infrastructure/terraform/layers/layer3-platform/backend.tf`
- Create: `infrastructure/terraform/layers/layer3-platform/providers.tf`
- Create: `infrastructure/terraform/layers/layer3-platform/data.tf`

**Step 1: Create directory and files following same pattern**

```bash
mkdir -p infrastructure/terraform/layers/layer3-platform
```

**Step 2: Create main.tf (monitoring resources via Terraform)**

```hcl
# infrastructure/terraform/layers/layer3-platform/main.tf
locals {
  resource_prefix = "${var.project_name}-${var.environment}"
  foundation      = data.terraform_remote_state.foundation.outputs
  compute         = data.terraform_remote_state.compute.outputs
  common_tags = merge(var.tags, {
    Environment = var.environment
    Project     = var.project_name
    ManagedBy   = "terraform"
    Layer       = "platform"
  })
}

# Use existing monitoring module (Log Analytics, App Insights)
module "monitoring" {
  source = "../../modules/monitoring"

  resource_group_name = local.foundation.resource_group_name
  location            = var.location
  environment         = var.environment
  project_name        = var.project_name
  aks_cluster_id      = local.compute.aks_cluster_id
  tags                = local.common_tags
}
```

**Step 3: Create outputs.tf**

```hcl
# infrastructure/terraform/layers/layer3-platform/outputs.tf
output "log_analytics_workspace_id" {
  description = "Log Analytics workspace ID"
  value       = module.monitoring.log_analytics_workspace_id
}

output "application_insights_connection_string" {
  description = "Application Insights connection string"
  value       = module.monitoring.application_insights_connection_string
  sensitive   = true
}
```

**Step 4: Validate and commit**

```bash
cd infrastructure/terraform/layers/layer3-platform
terraform init -backend=false
terraform validate
git add infrastructure/terraform/layers/layer3-platform/
git commit -m "feat(infra): add layer3-platform terraform config

Platform layer includes:
- Log Analytics workspace
- Application Insights"
```

---

## Phase 2: Environment-Specific Variables

### Task 5: Create staging tfvars for all layers

**Files:**
- Create: `infrastructure/terraform/layers/layer0-foundation/environments/staging.tfvars`
- Create: `infrastructure/terraform/layers/layer1-data/environments/staging.tfvars`
- Create: `infrastructure/terraform/layers/layer2-compute/environments/staging.tfvars`
- Create: `infrastructure/terraform/layers/layer3-platform/environments/staging.tfvars`

**Step 1: Create staging tfvars for Layer 0**

```bash
mkdir -p infrastructure/terraform/layers/layer0-foundation/environments
```

```hcl
# infrastructure/terraform/layers/layer0-foundation/environments/staging.tfvars
environment        = "staging"
location           = "eastus"
project_name       = "nexusgames"
vnet_address_space = ["10.0.0.0/16"]

tags = {
  Environment = "staging"
  CostCenter  = "development"
}
```

**Step 2: Create staging tfvars for other layers (similar pattern)**

**Step 3: Commit**

```bash
git add infrastructure/terraform/layers/*/environments/
git commit -m "feat(infra): add staging environment tfvars for all layers"
```

---

### Task 6: Create production tfvars for all layers

**Files:**
- Create: `infrastructure/terraform/layers/layer0-foundation/environments/production.tfvars`
- Create: `infrastructure/terraform/layers/layer1-data/environments/production.tfvars`
- Create: `infrastructure/terraform/layers/layer2-compute/environments/production.tfvars`
- Create: `infrastructure/terraform/layers/layer3-platform/environments/production.tfvars`

**Step 1: Create production tfvars for Layer 0**

```hcl
# infrastructure/terraform/layers/layer0-foundation/environments/production.tfvars
environment        = "prod"
location           = "southeastasia"
project_name       = "nexusgames"
vnet_address_space = ["10.1.0.0/16"]

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
```

**Step 2: Create production tfvars for other layers with production-grade sizing**

**Step 3: Commit**

```bash
git add infrastructure/terraform/layers/*/environments/
git commit -m "feat(infra): add production environment tfvars for all layers"
```

---

## Phase 3: ArgoCD App-of-Apps

### Task 7: Create ArgoCD App-of-Apps root application

**Files:**
- Create: `infrastructure/argocd/app-of-apps.yaml`

**Step 1: Create App-of-Apps manifest**

```yaml
# infrastructure/argocd/app-of-apps.yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: nexusgames-apps
  namespace: argocd
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: default
  source:
    repoURL: https://github.com/nexusgames/platform.git
    targetRevision: HEAD
    path: infrastructure/argocd/applications
  destination:
    server: https://kubernetes.default.svc
    namespace: argocd
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
      - PruneLast=true
```

**Step 2: Commit**

```bash
git add infrastructure/argocd/app-of-apps.yaml
git commit -m "feat(argocd): add app-of-apps root application"
```

---

### Task 8: Create Wave 0 applications (Redis, Kafka)

**Files:**
- Create: `infrastructure/argocd/applications/wave0-redis.yaml`
- Create: `infrastructure/argocd/applications/wave0-kafka.yaml`

**Step 1: Create Redis application**

```yaml
# infrastructure/argocd/applications/wave0-redis.yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: redis
  namespace: argocd
  annotations:
    argocd.argoproj.io/sync-wave: "0"
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: default
  source:
    repoURL: https://github.com/nexusgames/platform.git
    targetRevision: HEAD
    path: infrastructure/k8s/base/redis
  destination:
    server: https://kubernetes.default.svc
    namespace: infrastructure
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
```

**Step 2: Create Kafka application**

```yaml
# infrastructure/argocd/applications/wave0-kafka.yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: kafka
  namespace: argocd
  annotations:
    argocd.argoproj.io/sync-wave: "0"
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: default
  source:
    repoURL: https://github.com/nexusgames/platform.git
    targetRevision: HEAD
    path: infrastructure/k8s/base/kafka
  destination:
    server: https://kubernetes.default.svc
    namespace: infrastructure
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
```

**Step 3: Commit**

```bash
git add infrastructure/argocd/applications/wave0-*.yaml
git commit -m "feat(argocd): add wave0 infrastructure services (redis, kafka)"
```

---

### Task 9: Create Wave 1 applications (auth-service, api-gateway)

**Files:**
- Create: `infrastructure/argocd/applications/wave1-auth-service.yaml`
- Create: `infrastructure/argocd/applications/wave1-api-gateway.yaml`

**Step 1: Create auth-service application**

```yaml
# infrastructure/argocd/applications/wave1-auth-service.yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: auth-service
  namespace: argocd
  annotations:
    argocd.argoproj.io/sync-wave: "1"
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: default
  source:
    repoURL: https://github.com/nexusgames/platform.git
    targetRevision: HEAD
    path: infrastructure/helm/services/auth-service
    helm:
      valueFiles:
        - values-staging.yaml
  destination:
    server: https://kubernetes.default.svc
    namespace: applications
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
```

**Step 2: Create api-gateway application (same pattern)**

**Step 3: Commit**

```bash
git add infrastructure/argocd/applications/wave1-*.yaml
git commit -m "feat(argocd): add wave1 core services (auth-service, api-gateway)"
```

---

### Task 10: Create Wave 2 applications (gammatrix-core, money-matrix, data-hub)

**Files:**
- Create: `infrastructure/argocd/applications/wave2-gammatrix-core.yaml`
- Create: `infrastructure/argocd/applications/wave2-money-matrix.yaml`
- Create: `infrastructure/argocd/applications/wave2-data-hub.yaml`

**Step 1: Create all three applications following Wave 1 pattern with sync-wave: "2"**

**Step 2: Commit**

```bash
git add infrastructure/argocd/applications/wave2-*.yaml
git commit -m "feat(argocd): add wave2 platform services (gammatrix-core, money-matrix, data-hub)"
```

---

### Task 11: Create Wave 3 applications (business services)

**Files:**
- Create: `infrastructure/argocd/applications/wave3-bonus-engine.yaml`
- Create: `infrastructure/argocd/applications/wave3-casino-engine.yaml`
- Create: `infrastructure/argocd/applications/wave3-partner-matrix.yaml`
- Create: `infrastructure/argocd/applications/wave3-white-label-engine.yaml`
- Create: `infrastructure/argocd/applications/wave3-odds-matrix.yaml`

**Step 1: Create all five applications with sync-wave: "3"**

**Step 2: Commit**

```bash
git add infrastructure/argocd/applications/wave3-*.yaml
git commit -m "feat(argocd): add wave3 business services"
```

---

### Task 12: Create Wave 4 applications (supporting services)

**Files:**
- Create: `infrastructure/argocd/applications/wave4-notification-gateway.yaml`
- Create: `infrastructure/argocd/applications/wave4-analytics-platform.yaml`
- Create: `infrastructure/argocd/applications/wave4-compliance-engine.yaml`

**Step 1: Create all three applications with sync-wave: "4"**

**Step 2: Commit**

```bash
git add infrastructure/argocd/applications/wave4-*.yaml
git commit -m "feat(argocd): add wave4 supporting services"
```

---

## Phase 4: Azure DevOps Pipeline

### Task 13: Create reusable Terraform template

**Files:**
- Create: `infrastructure/pipelines/templates/layer-terraform.yml`

**Step 1: Create the template**

```yaml
# infrastructure/pipelines/templates/layer-terraform.yml
parameters:
  - name: layerName
    type: string
  - name: layerPath
    type: string
  - name: environment
    type: string
  - name: azureSubscription
    type: string
  - name: dependsOn
    type: object
    default: []

jobs:
  - job: ${{ parameters.layerName }}
    displayName: 'Terraform ${{ parameters.layerName }}'
    dependsOn: ${{ parameters.dependsOn }}
    steps:
      - task: TerraformInstaller@1
        displayName: 'Install Terraform'
        inputs:
          terraformVersion: 'latest'

      - task: AzureCLI@2
        displayName: 'Terraform Init'
        inputs:
          azureSubscription: ${{ parameters.azureSubscription }}
          scriptType: 'bash'
          scriptLocation: 'inlineScript'
          inlineScript: |
            cd ${{ parameters.layerPath }}
            terraform init \
              -backend-config="key=${{ parameters.environment }}/${{ parameters.layerName }}.tfstate"

      - task: AzureCLI@2
        displayName: 'Terraform Plan'
        inputs:
          azureSubscription: ${{ parameters.azureSubscription }}
          scriptType: 'bash'
          scriptLocation: 'inlineScript'
          inlineScript: |
            cd ${{ parameters.layerPath }}
            terraform plan \
              -var-file="environments/${{ parameters.environment }}.tfvars" \
              -out=tfplan

      - task: AzureCLI@2
        displayName: 'Terraform Apply'
        inputs:
          azureSubscription: ${{ parameters.azureSubscription }}
          scriptType: 'bash'
          scriptLocation: 'inlineScript'
          inlineScript: |
            cd ${{ parameters.layerPath }}
            terraform apply -auto-approve tfplan
```

**Step 2: Commit**

```bash
git add infrastructure/pipelines/templates/layer-terraform.yml
git commit -m "feat(pipeline): add reusable terraform layer template"
```

---

### Task 14: Create platform install template

**Files:**
- Create: `infrastructure/pipelines/templates/platform-install.yml`

**Step 1: Create the template**

```yaml
# infrastructure/pipelines/templates/platform-install.yml
parameters:
  - name: environment
    type: string
  - name: azureSubscription
    type: string
  - name: aksResourceGroup
    type: string
  - name: aksClusterName
    type: string

jobs:
  - job: InstallPlatform
    displayName: 'Install Platform Components'
    steps:
      - task: AzureCLI@2
        displayName: 'Get AKS Credentials'
        inputs:
          azureSubscription: ${{ parameters.azureSubscription }}
          scriptType: 'bash'
          scriptLocation: 'inlineScript'
          inlineScript: |
            az aks get-credentials \
              --resource-group ${{ parameters.aksResourceGroup }} \
              --name ${{ parameters.aksClusterName }} \
              --overwrite-existing

      - task: HelmInstaller@1
        displayName: 'Install Helm'
        inputs:
          helmVersionToInstall: 'latest'

      - task: Bash@3
        displayName: 'Install Istio'
        inputs:
          targetType: 'inline'
          script: |
            curl -L https://istio.io/downloadIstio | sh -
            cd istio-*
            export PATH=$PWD/bin:$PATH
            istioctl install --set profile=production -y
            kubectl label namespace applications istio-injection=enabled --overwrite

      - task: Bash@3
        displayName: 'Install ArgoCD'
        inputs:
          targetType: 'inline'
          script: |
            kubectl create namespace argocd --dry-run=client -o yaml | kubectl apply -f -
            kubectl apply -n argocd -f infrastructure/argocd/install-argocd.yaml
            kubectl wait --for=condition=available --timeout=300s \
              deployment/argocd-server -n argocd

      - task: Bash@3
        displayName: 'Install Monitoring Stack'
        inputs:
          targetType: 'inline'
          script: |
            helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
            helm repo update
            helm upgrade --install prometheus prometheus-community/kube-prometheus-stack \
              --namespace monitoring --create-namespace \
              --values infrastructure/monitoring/prometheus-values.yaml

      - task: Bash@3
        displayName: 'Deploy Redis & Kafka'
        inputs:
          targetType: 'inline'
          script: |
            kubectl apply -k infrastructure/k8s/overlays/${{ parameters.environment }}/
```

**Step 2: Commit**

```bash
git add infrastructure/pipelines/templates/platform-install.yml
git commit -m "feat(pipeline): add platform install template (istio, argocd, monitoring)"
```

---

### Task 15: Create wait-argocd-sync script

**Files:**
- Create: `infrastructure/pipelines/scripts/wait-argocd-sync.sh`

**Step 1: Create the script**

```bash
#!/bin/bash
# infrastructure/pipelines/scripts/wait-argocd-sync.sh
# Wait for ArgoCD App-of-Apps to sync all applications

set -e

APP_NAME=${1:-"nexusgames-apps"}
TIMEOUT=${2:-600}
INTERVAL=10

echo "Waiting for ArgoCD application '$APP_NAME' to sync..."

start_time=$(date +%s)

while true; do
  current_time=$(date +%s)
  elapsed=$((current_time - start_time))

  if [ $elapsed -ge $TIMEOUT ]; then
    echo "ERROR: Timeout waiting for sync after ${TIMEOUT}s"
    exit 1
  fi

  # Get sync status
  SYNC_STATUS=$(kubectl get application $APP_NAME -n argocd -o jsonpath='{.status.sync.status}' 2>/dev/null || echo "Unknown")
  HEALTH_STATUS=$(kubectl get application $APP_NAME -n argocd -o jsonpath='{.status.health.status}' 2>/dev/null || echo "Unknown")

  echo "[$elapsed s] Sync: $SYNC_STATUS, Health: $HEALTH_STATUS"

  if [ "$SYNC_STATUS" == "Synced" ] && [ "$HEALTH_STATUS" == "Healthy" ]; then
    echo "SUCCESS: Application is synced and healthy!"
    exit 0
  fi

  if [ "$HEALTH_STATUS" == "Degraded" ]; then
    echo "WARNING: Application health is degraded, checking child apps..."
    kubectl get applications -n argocd -o wide
  fi

  sleep $INTERVAL
done
```

**Step 2: Make executable and commit**

```bash
chmod +x infrastructure/pipelines/scripts/wait-argocd-sync.sh
git add infrastructure/pipelines/scripts/wait-argocd-sync.sh
git commit -m "feat(pipeline): add argocd sync wait script"
```

---

### Task 16: Create main infrastructure provisioning pipeline

**Files:**
- Create: `infrastructure/pipelines/infra-provisioning.yml`

**Step 1: Create the main pipeline**

```yaml
# infrastructure/pipelines/infra-provisioning.yml
# GitOps-driven infrastructure provisioning pipeline

trigger:
  branches:
    include:
      - infra/staging
      - infra/prod

variables:
  - group: nexusgames-common
  - name: azureSubscription
    value: 'nexusgames-azure-connection'

  # Environment detection from branch
  - ${{ if contains(variables['Build.SourceBranch'], 'infra/staging') }}:
    - name: environment
      value: 'staging'
    - name: aksResourceGroup
      value: 'nexusgames-staging-rg'
    - name: aksClusterName
      value: 'nexusgames-staging-aks'
    - group: nexusgames-staging-secrets

  - ${{ if contains(variables['Build.SourceBranch'], 'infra/prod') }}:
    - name: environment
      value: 'prod'
    - name: aksResourceGroup
      value: 'nexusgames-prod-rg'
    - name: aksClusterName
      value: 'nexusgames-prod-aks'
    - group: nexusgames-prod-secrets

pool:
  vmImage: 'ubuntu-latest'

stages:
  # Stage 1: Validate
  - stage: Validate
    displayName: 'Validate Terraform'
    jobs:
      - job: ValidateTerraform
        displayName: 'Validate All Layers'
        steps:
          - task: TerraformInstaller@1
            displayName: 'Install Terraform'
            inputs:
              terraformVersion: 'latest'

          - script: |
              for layer in layer0-foundation layer1-data layer2-compute layer3-platform; do
                echo "Validating $layer..."
                cd infrastructure/terraform/layers/$layer
                terraform init -backend=false
                terraform validate
                terraform fmt -check
                cd -
              done
            displayName: 'Validate All Layers'

  # Stage 2: Production Approval Gate (prod only)
  - stage: ProductionApproval
    displayName: 'Production Approval'
    dependsOn: Validate
    condition: and(succeeded(), contains(variables['Build.SourceBranch'], 'infra/prod'))
    jobs:
      - deployment: ApproveProduction
        displayName: 'Approve Production Deployment'
        environment: 'production-approval'
        strategy:
          runOnce:
            deploy:
              steps:
                - script: echo "Production deployment approved"
                  displayName: 'Approval Confirmed'

  # Stage 3: Layer 0 - Foundation
  - stage: Layer0
    displayName: 'Layer 0: Foundation'
    dependsOn:
      - Validate
      - ${{ if contains(variables['Build.SourceBranch'], 'infra/prod') }}:
        - ProductionApproval
    condition: succeeded()
    jobs:
      - template: templates/layer-terraform.yml
        parameters:
          layerName: 'layer0-foundation'
          layerPath: 'infrastructure/terraform/layers/layer0-foundation'
          environment: $(environment)
          azureSubscription: $(azureSubscription)

  # Stage 4: Layer 1 - Data
  - stage: Layer1
    displayName: 'Layer 1: Data'
    dependsOn: Layer0
    condition: succeeded()
    jobs:
      - template: templates/layer-terraform.yml
        parameters:
          layerName: 'layer1-data'
          layerPath: 'infrastructure/terraform/layers/layer1-data'
          environment: $(environment)
          azureSubscription: $(azureSubscription)

  # Stage 5: Layer 2 - Compute
  - stage: Layer2
    displayName: 'Layer 2: Compute'
    dependsOn: Layer1
    condition: succeeded()
    jobs:
      - template: templates/layer-terraform.yml
        parameters:
          layerName: 'layer2-compute'
          layerPath: 'infrastructure/terraform/layers/layer2-compute'
          environment: $(environment)
          azureSubscription: $(azureSubscription)

  # Stage 6: Layer 3 - Platform
  - stage: Layer3
    displayName: 'Layer 3: Platform'
    dependsOn: Layer2
    condition: succeeded()
    jobs:
      - template: templates/layer-terraform.yml
        parameters:
          layerName: 'layer3-platform'
          layerPath: 'infrastructure/terraform/layers/layer3-platform'
          environment: $(environment)
          azureSubscription: $(azureSubscription)

      - template: templates/platform-install.yml
        parameters:
          environment: $(environment)
          azureSubscription: $(azureSubscription)
          aksResourceGroup: $(aksResourceGroup)
          aksClusterName: $(aksClusterName)

  # Stage 7: Layer 4 - Applications
  - stage: Layer4
    displayName: 'Layer 4: Applications'
    dependsOn: Layer3
    condition: succeeded()
    jobs:
      - job: DeployApplications
        displayName: 'Deploy via ArgoCD'
        steps:
          - task: AzureCLI@2
            displayName: 'Get AKS Credentials'
            inputs:
              azureSubscription: $(azureSubscription)
              scriptType: 'bash'
              scriptLocation: 'inlineScript'
              inlineScript: |
                az aks get-credentials \
                  --resource-group $(aksResourceGroup) \
                  --name $(aksClusterName) \
                  --overwrite-existing

          - task: Bash@3
            displayName: 'Apply App-of-Apps'
            inputs:
              targetType: 'inline'
              script: |
                kubectl apply -f infrastructure/argocd/app-of-apps.yaml

          - task: Bash@3
            displayName: 'Wait for Sync'
            inputs:
              filePath: 'infrastructure/pipelines/scripts/wait-argocd-sync.sh'
              arguments: 'nexusgames-apps 900'

  # Stage 8: Validation
  - stage: Validation
    displayName: 'Validation'
    dependsOn: Layer4
    condition: succeeded()
    jobs:
      - job: SmokeTests
        displayName: 'Run Smoke Tests'
        steps:
          - task: AzureCLI@2
            displayName: 'Get AKS Credentials'
            inputs:
              azureSubscription: $(azureSubscription)
              scriptType: 'bash'
              scriptLocation: 'inlineScript'
              inlineScript: |
                az aks get-credentials \
                  --resource-group $(aksResourceGroup) \
                  --name $(aksClusterName) \
                  --overwrite-existing

          - task: PowerShell@2
            displayName: 'Health Check'
            inputs:
              filePath: 'infrastructure/pipelines/scripts/health-check.ps1'
              arguments: '-Environment $(environment) -ResourceGroup $(aksResourceGroup) -ClusterName $(aksClusterName)'
              pwsh: true

          - task: Bash@3
            displayName: 'Notify Success'
            inputs:
              targetType: 'inline'
              script: |
                echo "Infrastructure provisioning completed successfully!"
                echo "Environment: $(environment)"
                echo "AKS Cluster: $(aksClusterName)"
```

**Step 2: Commit**

```bash
git add infrastructure/pipelines/infra-provisioning.yml
git commit -m "feat(pipeline): add main infrastructure provisioning pipeline

GitOps-driven pipeline with:
- 4-layer terraform provisioning
- Production approval gate
- ArgoCD App-of-Apps deployment
- Health check validation"
```

---

## Phase 5: Create Infrastructure Branches

### Task 17: Create infra/staging branch

**Step 1: Create and push branch**

```bash
git checkout -b infra/staging
git push -u origin infra/staging
```

**Step 2: Return to feature branch**

```bash
git checkout feature/infra-pipeline
```

---

### Task 18: Create infra/prod branch

**Step 1: Create and push branch**

```bash
git checkout -b infra/prod
git push -u origin infra/prod
```

**Step 2: Return to feature branch**

```bash
git checkout feature/infra-pipeline
```

---

## Phase 6: Documentation Updates

### Task 19: Update infrastructure README

**Files:**
- Modify: `infrastructure/docs/README.md`

**Step 1: Add section for infrastructure provisioning pipeline**

Add new section documenting:
- How to trigger infrastructure provisioning
- Branch naming conventions
- Layer structure explanation
- Rollback procedures

**Step 2: Commit**

```bash
git add infrastructure/docs/README.md
git commit -m "docs: add infrastructure provisioning pipeline documentation"
```

---

### Task 20: Final PR preparation

**Step 1: Push all changes**

```bash
git push -u origin feature/infra-pipeline
```

**Step 2: Create PR description**

```markdown
## Summary
- Adds GitOps-driven infrastructure provisioning pipeline
- 4-layer Terraform structure with separate state files
- ArgoCD App-of-Apps for all 13 microservices
- Production approval gate

## Test plan
- [ ] Validate terraform configs locally
- [ ] Test pipeline on staging first
- [ ] Verify ArgoCD sync completes
- [ ] Run health checks post-deployment
```

---

## Checklist

- [ ] Task 1: Layer 0 - Foundation terraform
- [ ] Task 2: Layer 1 - Data terraform
- [ ] Task 3: Layer 2 - Compute terraform
- [ ] Task 4: Layer 3 - Platform terraform
- [ ] Task 5: Staging tfvars
- [ ] Task 6: Production tfvars
- [ ] Task 7: ArgoCD App-of-Apps
- [ ] Task 8: Wave 0 applications
- [ ] Task 9: Wave 1 applications
- [ ] Task 10: Wave 2 applications
- [ ] Task 11: Wave 3 applications
- [ ] Task 12: Wave 4 applications
- [ ] Task 13: Terraform template
- [ ] Task 14: Platform install template
- [ ] Task 15: ArgoCD sync script
- [ ] Task 16: Main pipeline
- [ ] Task 17: infra/staging branch
- [ ] Task 18: infra/prod branch
- [ ] Task 19: Documentation update
- [ ] Task 20: PR preparation
