# ==============================================================================
# General Configuration
# ==============================================================================

variable "name_prefix" {
  description = "Prefix for resource naming (e.g., 'nexus-prod', 'nexus-staging')"
  type        = string

  validation {
    condition     = length(var.name_prefix) <= 20 && can(regex("^[a-z0-9-]+$", var.name_prefix))
    error_message = "Name prefix must be lowercase alphanumeric with hyphens, max 20 characters."
  }
}

variable "resource_group_name" {
  description = "Name of the resource group where AKS will be created"
  type        = string
}

variable "location" {
  description = "Azure region for the AKS cluster"
  type        = string
}

variable "environment" {
  description = "Environment name (production, staging, development)"
  type        = string

  validation {
    condition     = contains(["production", "staging", "development"], var.environment)
    error_message = "Environment must be production, staging, or development."
  }
}

variable "tags" {
  description = "Tags to apply to all resources"
  type        = map(string)
  default     = {}
}

# ==============================================================================
# Kubernetes Configuration
# ==============================================================================

variable "kubernetes_version" {
  description = "Kubernetes version for the AKS cluster (e.g., '1.28', '1.29')"
  type        = string
  default     = "1.28"

  validation {
    condition     = can(regex("^[0-9]+\\.[0-9]+$", var.kubernetes_version))
    error_message = "Kubernetes version must be in format 'X.Y' (e.g., '1.28')."
  }
}

variable "automatic_channel_upgrade" {
  description = "Upgrade channel for AKS cluster (stable, rapid, node-image, patch, none)"
  type        = string
  default     = "stable"

  validation {
    condition     = contains(["stable", "rapid", "node-image", "patch", "none"], var.automatic_channel_upgrade)
    error_message = "Automatic channel upgrade must be stable, rapid, node-image, patch, or none."
  }
}

variable "sku_tier" {
  description = "SKU tier for AKS cluster (Free, Standard, Premium, Automatic)"
  type        = string
  default     = "Standard"

  validation {
    condition     = contains(["Free", "Standard", "Premium", "Automatic"], var.sku_tier)
    error_message = "SKU tier must be Free, Standard, Premium, or Automatic."
  }
}

variable "enable_node_auto_provisioning" {
  description = "Enable Node Auto Provisioning (required for AKS Automatic)"
  type        = bool
  default     = false
}

# ==============================================================================
# Networking Configuration
# ==============================================================================

variable "vnet_subnet_id" {
  description = "Subnet ID for AKS nodes (must be pre-created)"
  type        = string

  validation {
    condition     = can(regex("^/subscriptions/.+/resourceGroups/.+/providers/Microsoft.Network/virtualNetworks/.+/subnets/.+$", var.vnet_subnet_id))
    error_message = "Must be a valid Azure subnet resource ID."
  }
}

variable "pod_subnet_id" {
  description = "Optional dedicated subnet ID for pods (for Azure CNI Overlay)"
  type        = string
  default     = null
}

variable "network_plugin" {
  description = "Network plugin to use (azure or kubenet)"
  type        = string
  default     = "azure"

  validation {
    condition     = contains(["azure", "kubenet"], var.network_plugin)
    error_message = "Network plugin must be azure or kubenet."
  }
}

variable "network_policy" {
  description = "Network policy provider (azure, calico, or null)"
  type        = string
  default     = "azure"

  validation {
    condition     = var.network_policy == null || contains(["azure", "calico"], var.network_policy)
    error_message = "Network policy must be azure, calico, or null."
  }
}

variable "service_cidr" {
  description = "CIDR for Kubernetes services"
  type        = string
  default     = "10.240.0.0/16"

  validation {
    condition     = can(cidrhost(var.service_cidr, 0))
    error_message = "Service CIDR must be a valid IPv4 CIDR block."
  }
}

variable "dns_service_ip" {
  description = "IP address for kube-dns service (must be within service_cidr)"
  type        = string
  default     = "10.240.0.10"

  validation {
    condition     = can(regex("^(?:[0-9]{1,3}\\.){3}[0-9]{1,3}$", var.dns_service_ip))
    error_message = "DNS service IP must be a valid IPv4 address."
  }
}

variable "load_balancer_sku" {
  description = "SKU for load balancer (basic or standard)"
  type        = string
  default     = "standard"

  validation {
    condition     = contains(["basic", "standard"], var.load_balancer_sku)
    error_message = "Load balancer SKU must be basic or standard."
  }
}

variable "outbound_type" {
  description = "Outbound routing method (loadBalancer, userDefinedRouting, managedNATGateway)"
  type        = string
  default     = "loadBalancer"

  validation {
    condition     = contains(["loadBalancer", "userDefinedRouting", "managedNATGateway"], var.outbound_type)
    error_message = "Outbound type must be loadBalancer, userDefinedRouting, or managedNATGateway."
  }
}

# ==============================================================================
# Security Configuration
# ==============================================================================

variable "enable_private_cluster" {
  description = "Enable private cluster (recommended for production)"
  type        = bool
  default     = true
}

variable "private_dns_zone_id" {
  description = "Private DNS zone ID for private cluster (optional, will create if not provided)"
  type        = string
  default     = null
}

variable "authorized_ip_ranges" {
  description = "IP ranges authorized to access the API server"
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for cidr in var.authorized_ip_ranges : can(cidrhost(cidr, 0))])
    error_message = "All authorized IP ranges must be valid CIDR blocks."
  }
}

variable "enable_azure_policy" {
  description = "Enable Azure Policy addon"
  type        = bool
  default     = true
}

variable "enable_defender" {
  description = "Enable Microsoft Defender for Containers"
  type        = bool
  default     = true
}

variable "enable_image_cleaner" {
  description = "Enable image cleaner to automatically remove unused images"
  type        = bool
  default     = true
}

variable "image_cleaner_interval_hours" {
  description = "Interval in hours for image cleaner"
  type        = number
  default     = 168 # 1 week

  validation {
    condition     = var.image_cleaner_interval_hours >= 24 && var.image_cleaner_interval_hours <= 2160
    error_message = "Image cleaner interval must be between 24 and 2160 hours."
  }
}

# ==============================================================================
# Identity & RBAC Configuration
# ==============================================================================

variable "enable_azure_rbac" {
  description = "Enable Azure RBAC for Kubernetes authorization"
  type        = bool
  default     = true
}

variable "enable_aad_integration" {
  description = "Enable Azure Active Directory integration"
  type        = bool
  default     = true
}

variable "admin_group_object_ids" {
  description = "AAD group object IDs for cluster admin access"
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for id in var.admin_group_object_ids : can(regex("^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$", id))])
    error_message = "All admin group object IDs must be valid GUIDs."
  }
}

variable "local_account_disabled" {
  description = "Disable local accounts (recommended for production with AAD)"
  type        = bool
  default     = false
}

# ==============================================================================
# System Node Pool Configuration
# ==============================================================================

variable "system_node_count" {
  description = "Number of nodes in the system node pool"
  type        = number
  default     = 1

  validation {
    condition     = var.system_node_count >= 1 && var.system_node_count <= 10
    error_message = "System node count must be between 1 and 10."
  }
}

variable "system_node_min_count" {
  description = "Minimum nodes for system pool autoscaling"
  type        = number
  default     = 1

  validation {
    condition     = var.system_node_min_count >= 1 && var.system_node_min_count <= 10
    error_message = "System node min count must be between 1 and 10."
  }
}

variable "system_node_max_count" {
  description = "Maximum nodes for system pool autoscaling"
  type        = number
  default     = 3

  validation {
    condition     = var.system_node_max_count >= 1 && var.system_node_max_count <= 10
    error_message = "System node max count must be between 1 and 10."
  }
}

variable "system_node_vm_size" {
  description = "VM size for system node pool"
  type        = string
  default     = "Standard_B4als_v2"
}

variable "system_node_os_disk_type" {
  description = "OS disk type for system nodes (Managed, Ephemeral)"
  type        = string
  default     = "Managed"

  validation {
    condition     = contains(["Managed", "Ephemeral"], var.system_node_os_disk_type)
    error_message = "OS disk type must be Managed or Ephemeral."
  }
}

variable "system_node_os_disk_size_gb" {
  description = "OS disk size in GB for system nodes"
  type        = number
  default     = 128

  validation {
    condition     = var.system_node_os_disk_size_gb >= 30 && var.system_node_os_disk_size_gb <= 2048
    error_message = "OS disk size must be between 30 and 2048 GB."
  }
}

# ==============================================================================
# User Node Pool Configuration
# ==============================================================================

variable "user_node_pool_enabled" {
  description = "Enable user node pool for application workloads"
  type        = bool
  default     = true
}

variable "user_node_min_count" {
  description = "Minimum nodes for user pool autoscaling"
  type        = number
  default     = 2

  validation {
    condition     = var.user_node_min_count >= 0 && var.user_node_min_count <= 100
    error_message = "User node min count must be between 0 and 100."
  }
}

variable "user_node_max_count" {
  description = "Maximum nodes for user pool autoscaling"
  type        = number
  default     = 10

  validation {
    condition     = var.user_node_max_count >= 1 && var.user_node_max_count <= 100
    error_message = "User node max count must be between 1 and 100."
  }
}

variable "user_node_vm_size" {
  description = "VM size for user node pool"
  type        = string
  default     = "Standard_B4als_v2"
}

variable "user_node_os_disk_type" {
  description = "OS disk type for user nodes (Managed, Ephemeral)"
  type        = string
  default     = "Managed"

  validation {
    condition     = contains(["Managed", "Ephemeral"], var.user_node_os_disk_type)
    error_message = "OS disk type must be Managed or Ephemeral."
  }
}

variable "user_node_os_disk_size_gb" {
  description = "OS disk size in GB for user nodes"
  type        = number
  default     = 128

  validation {
    condition     = var.user_node_os_disk_size_gb >= 30 && var.user_node_os_disk_size_gb <= 2048
    error_message = "OS disk size must be between 30 and 2048 GB."
  }
}

variable "user_node_labels" {
  description = "Labels to apply to user node pool"
  type        = map(string)
  default = {
    workload = "general"
  }
}

variable "user_node_taints" {
  description = "Taints to apply to user node pool"
  type        = list(string)
  default     = []
}

# ==============================================================================
# Spot Node Pool Configuration
# ==============================================================================

variable "enable_spot_pool" {
  description = "Enable spot instance node pool for batch/non-critical workloads"
  type        = bool
  default     = false
}

variable "spot_node_min_count" {
  description = "Minimum nodes for spot pool autoscaling"
  type        = number
  default     = 0

  validation {
    condition     = var.spot_node_min_count >= 0 && var.spot_node_min_count <= 100
    error_message = "Spot node min count must be between 0 and 100."
  }
}

variable "spot_node_max_count" {
  description = "Maximum nodes for spot pool autoscaling"
  type        = number
  default     = 5

  validation {
    condition     = var.spot_node_max_count >= 0 && var.spot_node_max_count <= 100
    error_message = "Spot node max count must be between 0 and 100."
  }
}

variable "spot_node_vm_size" {
  description = "VM size for spot node pool"
  type        = string
  default     = "Standard_B4als_v2"
}

variable "spot_max_price" {
  description = "Max price for spot instances (-1 for market price)"
  type        = number
  default     = -1
}

variable "spot_node_os_disk_size_gb" {
  description = "OS disk size in GB for spot nodes"
  type        = number
  default     = 128

  validation {
    condition     = var.spot_node_os_disk_size_gb >= 30 && var.spot_node_os_disk_size_gb <= 2048
    error_message = "OS disk size must be between 30 and 2048 GB."
  }
}

# ==============================================================================
# Addon Configuration
# ==============================================================================

variable "enable_key_vault_secrets_provider" {
  description = "Enable Azure Key Vault Secrets Provider CSI driver"
  type        = bool
  default     = true
}

variable "enable_secret_rotation" {
  description = "Enable secret rotation for Key Vault Secrets Provider"
  type        = bool
  default     = true
}

variable "secret_rotation_interval" {
  description = "Rotation interval for secrets (e.g., '2m')"
  type        = string
  default     = "2m"
}

variable "enable_open_service_mesh" {
  description = "Enable Open Service Mesh addon"
  type        = bool
  default     = false
}

variable "enable_ingress_application_gateway" {
  description = "Enable Application Gateway Ingress Controller"
  type        = bool
  default     = false
}

variable "application_gateway_id" {
  description = "Application Gateway ID for ingress controller"
  type        = string
  default     = null
}

variable "application_gateway_subnet_id" {
  description = "Subnet ID for Application Gateway (if creating new)"
  type        = string
  default     = null
}

variable "enable_monitoring" {
  description = "Enable Azure Monitor for containers (oms_agent)"
  type        = bool
  default     = true
}

variable "log_analytics_workspace_id" {
  description = "Log Analytics workspace ID for monitoring"
  type        = string
  default     = null
}

# ==============================================================================
# Maintenance Configuration
# ==============================================================================

variable "maintenance_window_allowed" {
  description = "Allowed maintenance windows"
  type = list(object({
    day   = string
    hours = list(number)
  }))
  default = [
    {
      day   = "Sunday"
      hours = [2, 3, 4, 5]
    }
  ]
}

variable "maintenance_window_not_allowed" {
  description = "Not allowed maintenance windows"
  type = list(object({
    start = string
    end   = string
  }))
  default = []
}

# ==============================================================================
# Workload Identity Configuration
# ==============================================================================

variable "enable_workload_identity" {
  description = "Enable workload identity (recommended for pod identity)"
  type        = bool
  default     = true
}

variable "enable_oidc_issuer" {
  description = "Enable OIDC issuer for workload identity"
  type        = bool
  default     = true
}

# ==============================================================================
# Role Assignments Configuration
# ==============================================================================

variable "enable_role_assignments" {
  description = "Enable AKS role assignments (requires User Access Administrator role on SP)"
  type        = bool
  default     = true
}
