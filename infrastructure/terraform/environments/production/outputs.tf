# Production Environment - Output Values
# Exposes critical resource information for downstream consumers

# ============================================================================
# RESOURCE GROUP
# ============================================================================

output "resource_group_name" {
  description = "Name of the production resource group"
  value       = azurerm_resource_group.main.name
}

output "resource_group_id" {
  description = "ID of the production resource group"
  value       = azurerm_resource_group.main.id
}

output "location" {
  description = "Azure region for production resources"
  value       = var.location
}

# ============================================================================
# NETWORKING
# ============================================================================

output "vnet_id" {
  description = "Virtual Network ID"
  value       = module.networking.vnet_id
}

output "vnet_name" {
  description = "Virtual Network name"
  value       = module.networking.vnet_name
}

output "subnet_ids" {
  description = "Map of subnet names to subnet IDs"
  value       = module.networking.subnet_ids
}

output "aks_subnet_id" {
  description = "AKS subnet ID"
  value       = module.networking.subnet_ids["aks"]
}

output "database_subnet_id" {
  description = "Database subnet ID"
  value       = module.networking.subnet_ids["database"]
}

# ============================================================================
# AKS CLUSTER
# ============================================================================

output "aks_cluster_name" {
  description = "AKS cluster name"
  value       = module.aks.cluster_name
}

output "aks_cluster_id" {
  description = "AKS cluster ID"
  value       = module.aks.cluster_id
}

output "aks_cluster_fqdn" {
  description = "AKS cluster FQDN"
  value       = module.aks.cluster_fqdn
}

output "aks_node_resource_group" {
  description = "AKS node resource group name"
  value       = module.aks.node_resource_group
}

output "aks_kubelet_identity_object_id" {
  description = "Kubelet managed identity object ID (for RBAC)"
  value       = module.aks.kubelet_identity_object_id
  sensitive   = true
}

output "aks_oidc_issuer_url" {
  description = "AKS OIDC issuer URL (for workload identity)"
  value       = module.aks.oidc_issuer_url
}

# Kubeconfig for kubectl access (sensitive)
output "kube_config" {
  description = "Kubernetes configuration for kubectl"
  value       = module.aks.kube_config
  sensitive   = true
}

# ============================================================================
# AZURE CONTAINER REGISTRY (ACR)
# ============================================================================

output "acr_name" {
  description = "Azure Container Registry name"
  value       = module.acr.acr_name
}

output "acr_id" {
  description = "Azure Container Registry ID"
  value       = module.acr.acr_id
}

output "acr_login_server" {
  description = "ACR login server URL (for docker login)"
  value       = module.acr.login_server
}

output "acr_admin_username" {
  description = "ACR admin username (if admin enabled)"
  value       = module.acr.admin_username
  sensitive   = true
}

# ============================================================================
# KEY VAULT
# ============================================================================

output "key_vault_name" {
  description = "Key Vault name"
  value       = module.key_vault.key_vault_name
}

output "key_vault_id" {
  description = "Key Vault ID"
  value       = module.key_vault.key_vault_id
}

output "key_vault_uri" {
  description = "Key Vault URI (for application configuration)"
  value       = module.key_vault.vault_uri
}

# ============================================================================
# POSTGRESQL DATABASE
# ============================================================================

output "postgresql_server_name" {
  description = "PostgreSQL server name"
  value       = module.postgresql.server_name
}

output "postgresql_server_id" {
  description = "PostgreSQL server ID"
  value       = module.postgresql.server_id
}

output "postgresql_server_fqdn" {
  description = "PostgreSQL server FQDN (for connection strings)"
  value       = module.postgresql.server_fqdn
}

output "postgresql_admin_username" {
  description = "PostgreSQL administrator username"
  value       = module.postgresql.admin_username
  sensitive   = true
}

output "postgresql_databases" {
  description = "List of created PostgreSQL databases"
  value       = module.postgresql.database_names
}

output "postgresql_connection_strings" {
  description = "PostgreSQL connection strings for each database"
  value = {
    for db in var.postgresql_databases :
    db => "postgresql://${module.postgresql.admin_username}@${module.postgresql.server_fqdn}:5432/${db}?sslmode=require"
  }
  sensitive = true
}

# ============================================================================
# STORAGE ACCOUNT
# ============================================================================

output "storage_account_name" {
  description = "Storage account name"
  value       = module.storage.storage_account_name
}

output "storage_account_id" {
  description = "Storage account ID"
  value       = module.storage.storage_account_id
}

output "storage_primary_blob_endpoint" {
  description = "Primary blob endpoint (for blob access)"
  value       = module.storage.primary_blob_endpoint
}

output "storage_primary_connection_string" {
  description = "Storage account primary connection string"
  value       = module.storage.primary_connection_string
  sensitive   = true
}

output "storage_containers" {
  description = "List of created storage containers"
  value       = module.storage.container_names
}

# ============================================================================
# MONITORING
# ============================================================================

output "log_analytics_workspace_id" {
  description = "Log Analytics Workspace ID"
  value       = module.monitoring.log_analytics_workspace_id
}

output "log_analytics_workspace_name" {
  description = "Log Analytics Workspace name"
  value       = module.monitoring.log_analytics_workspace_name
}

output "log_analytics_workspace_key" {
  description = "Log Analytics Workspace primary shared key"
  value       = module.monitoring.log_analytics_primary_shared_key
  sensitive   = true
}

output "application_insights_id" {
  description = "Application Insights ID"
  value       = var.enable_application_insights ? module.monitoring.application_insights_id : null
}

output "application_insights_instrumentation_key" {
  description = "Application Insights instrumentation key"
  value       = var.enable_application_insights ? module.monitoring.application_insights_instrumentation_key : null
  sensitive   = true
}

output "application_insights_connection_string" {
  description = "Application Insights connection string"
  value       = var.enable_application_insights ? module.monitoring.application_insights_connection_string : null
  sensitive   = true
}

# ============================================================================
# BASTION
# ============================================================================

output "bastion_name" {
  description = "Azure Bastion name"
  value       = module.bastion.bastion_name
}

output "bastion_id" {
  description = "Azure Bastion ID"
  value       = module.bastion.bastion_id
}

output "bastion_dns_name" {
  description = "Azure Bastion DNS name"
  value       = module.bastion.dns_name
}

# ============================================================================
# REDIS (KUBERNETES)
# ============================================================================

output "redis_connection_info" {
  description = "Redis connection information"
  value = {
    service_name = "redis-master.data.svc.cluster.local"
    port         = 6379
    namespace    = "data"
  }
}

# ============================================================================
# KAFKA (KUBERNETES)
# ============================================================================

output "kafka_connection_info" {
  description = "Kafka connection information"
  value = {
    bootstrap_servers = "nexusgames-kafka-kafka-bootstrap.kafka.svc.cluster.local:9092"
    bootstrap_servers_tls = "nexusgames-kafka-kafka-bootstrap.kafka.svc.cluster.local:9093"
    namespace         = "kafka"
  }
}

# ============================================================================
# COMPLIANCE AND TAGGING
# ============================================================================

output "common_tags" {
  description = "Common tags applied to all resources"
  value       = local.common_tags
}

output "compliance_frameworks" {
  description = "Compliance frameworks for this environment"
  value       = var.compliance_frameworks
}

# ============================================================================
# DISASTER RECOVERY
# ============================================================================

output "disaster_recovery_config" {
  description = "Disaster recovery configuration"
  value = {
    primary_region      = var.location
    secondary_region    = var.location_secondary
    geo_redundant_backup = var.postgresql_geo_redundant_backup
    acr_geo_replication = var.acr_geo_replication_locations
    storage_replication = var.storage_replication_type
  }
}

# ============================================================================
# COST OPTIMIZATION
# ============================================================================

output "cost_optimization_features" {
  description = "Enabled cost optimization features"
  value = {
    aks_autoscaling     = true
    spot_instances      = var.enable_spot_node_pool
    storage_tiering     = var.enable_storage_versioning
    log_archival        = true
  }
}

# ============================================================================
# KUBECTL CONFIGURATION COMMAND
# ============================================================================

output "kubectl_config_command" {
  description = "Command to configure kubectl"
  value       = "az aks get-credentials --resource-group ${azurerm_resource_group.main.name} --name ${module.aks.cluster_name}"
}

# ============================================================================
# QUICK START GUIDE
# ============================================================================

# ============================================================================
# LOKI STORAGE
# ============================================================================

output "loki_storage_account_name" {
  description = "Loki storage account name"
  value       = module.loki_storage.storage_account_name
}

output "loki_storage_account_id" {
  description = "Loki storage account ID"
  value       = module.loki_storage.storage_account_id
}

output "loki_container_name" {
  description = "Loki logs container name"
  value       = module.loki_storage.container_name
}

output "loki_azure_config" {
  description = "Loki Azure storage configuration"
  value       = module.loki_storage.loki_azure_config
}

output "quick_start_guide" {
  description = "Quick start commands for production environment"
  value = <<-EOT
    Production Environment Quick Start
    ==================================

    1. Configure kubectl:
       az aks get-credentials --resource-group ${azurerm_resource_group.main.name} --name ${module.aks.cluster_name}

    2. Verify cluster access:
       kubectl get nodes
       kubectl get namespaces

    3. Login to ACR:
       az acr login --name ${module.acr.acr_name}

    4. PostgreSQL connection:
       Server: ${module.postgresql.server_fqdn}
       Port: 5432
       Admin: ${module.postgresql.admin_username}
       SSL: Required

    5. Access Key Vault:
       az keyvault secret list --vault-name ${module.key_vault.key_vault_name}

    6. View monitoring:
       Log Analytics: ${module.monitoring.log_analytics_workspace_name}
       Application Insights: ${var.enable_application_insights ? module.monitoring.application_insights_id : "N/A"}

    7. Bastion access:
       Connect via Azure Portal: ${module.bastion.bastion_name}

    Important Notes:
    - All resources are private by default (zero-trust networking)
    - Use Azure Bastion for secure VM access
    - Store secrets in Key Vault, not in code
    - Monitor costs with Azure Cost Management
    - Review compliance requirements: ${join(", ", var.compliance_frameworks)}
  EOT
}
