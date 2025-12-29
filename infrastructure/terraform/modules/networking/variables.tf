# ==============================================================================
# Azure Networking Module - Variables
# ==============================================================================

# ------------------------------------------------------------------------------
# Core Configuration
# ------------------------------------------------------------------------------

variable "project_name" {
  description = "Project name prefix for all resources"
  type        = string
  default     = "nexusgames"

  validation {
    condition     = can(regex("^[a-z0-9-]+$", var.project_name))
    error_message = "Project name must contain only lowercase letters, numbers, and hyphens"
  }
}

variable "environment" {
  description = "Environment name (production, staging, development)"
  type        = string

  validation {
    condition     = contains(["production", "staging", "development"], var.environment)
    error_message = "Environment must be production, staging, or development"
  }
}

variable "is_production" {
  description = "Boolean flag indicating if this is production environment (enables additional features)"
  type        = bool
  default     = false
}

variable "enable_jumpbox_ssh" {
  description = "Enable SSH access from internet to jumpbox VM"
  type        = bool
  default     = false
}

variable "location" {
  description = "Azure region for resources"
  type        = string

  validation {
    condition     = contains(["southeastasia", "eastus", "westeurope", "westus2", "centralindia"], var.location)
    error_message = "Location must be one of: southeastasia, eastus, westeurope, westus2, centralindia"
  }
}

variable "resource_group_name" {
  description = "Name of the resource group for networking resources"
  type        = string
}

variable "tags" {
  description = "Common tags to apply to all resources"
  type        = map(string)
  default     = {}
}

# ------------------------------------------------------------------------------
# Network Configuration
# ------------------------------------------------------------------------------

variable "vnet_address_space" {
  description = "Address space for the Virtual Network (CIDR notation)"
  type        = string

  validation {
    condition     = can(cidrhost(var.vnet_address_space, 0))
    error_message = "VNet address space must be valid CIDR notation"
  }
}

variable "enable_nat_gateway" {
  description = "Enable NAT Gateway for static outbound IP (recommended for production)"
  type        = bool
  default     = true
}

variable "enable_network_watcher" {
  description = "Enable Network Watcher for flow logs and diagnostics"
  type        = bool
  default     = true
}

variable "enable_ddos_protection" {
  description = "Enable DDoS Protection Plan (recommended for production, additional cost)"
  type        = bool
  default     = false
}

# ------------------------------------------------------------------------------
# Subnet Configuration - Production
# ------------------------------------------------------------------------------

variable "public_lb_subnet_cidr" {
  description = "CIDR block for public load balancer subnet (Kong ingress)"
  type        = string
  default     = "10.0.0.0/24"
}

variable "aks_subnet_cidr" {
  description = "CIDR block for AKS nodes subnet (includes Redis/Kafka pods)"
  type        = string
  default     = "10.0.16.0/20"
}

variable "database_subnet_cidr" {
  description = "CIDR block for Azure PostgreSQL Flexible Server subnet"
  type        = string
  default     = "10.0.32.0/24"
}

variable "private_endpoints_subnet_cidr" {
  description = "CIDR block for private endpoints (ACR, KeyVault, Storage)"
  type        = string
  default     = "10.0.35.0/24"
}

variable "bastion_subnet_cidr" {
  description = "CIDR block for Azure Bastion subnet (must be /26 or larger)"
  type        = string
  default     = "10.0.254.0/26"
}

# ------------------------------------------------------------------------------
# Network Security Configuration
# ------------------------------------------------------------------------------

variable "allowed_source_ip_ranges" {
  description = "List of allowed source IP ranges for public load balancer (empty = allow all)"
  type        = list(string)
  default     = []
}

variable "enable_nsg_flow_logs" {
  description = "Enable NSG flow logs for security monitoring (requires storage account)"
  type        = bool
  default     = false
}

variable "nsg_flow_logs_storage_account_id" {
  description = "Storage account ID for NSG flow logs (required if enable_nsg_flow_logs = true)"
  type        = string
  default     = null
}

variable "nsg_flow_logs_retention_days" {
  description = "Retention period in days for NSG flow logs"
  type        = number
  default     = 90

  validation {
    condition     = var.nsg_flow_logs_retention_days >= 0 && var.nsg_flow_logs_retention_days <= 365
    error_message = "Retention days must be between 0 and 365"
  }
}

# ------------------------------------------------------------------------------
# Private DNS Configuration
# ------------------------------------------------------------------------------

variable "enable_private_dns_zones" {
  description = "Create private DNS zones for Azure services (production only)"
  type        = bool
  default     = false
}

variable "private_dns_zone_subscription_id" {
  description = "Subscription ID for private DNS zones (if different from current)"
  type        = string
  default     = null
}

# ------------------------------------------------------------------------------
# AKS Integration
# ------------------------------------------------------------------------------

variable "aks_service_cidr" {
  description = "CIDR range for Kubernetes service IPs (must not overlap with VNet)"
  type        = string
  default     = "172.16.0.0/16"
}

variable "aks_dns_service_ip" {
  description = "IP address for Kubernetes DNS service (must be within service CIDR)"
  type        = string
  default     = "172.16.0.10"
}

variable "aks_docker_bridge_cidr" {
  description = "CIDR notation for Docker bridge network (must not overlap)"
  type        = string
  default     = "172.17.0.1/16"
}

# ------------------------------------------------------------------------------
# Diagnostic Settings
# ------------------------------------------------------------------------------

variable "log_analytics_workspace_id" {
  description = "Log Analytics workspace ID for diagnostic logs"
  type        = string
  default     = null
}

variable "enable_diagnostic_logs" {
  description = "Enable diagnostic logs for VNet and NSGs"
  type        = bool
  default     = true
}

# ------------------------------------------------------------------------------
# VPN Gateway Configuration
# ------------------------------------------------------------------------------

variable "enable_vpn_gateway" {
  description = "Enable VPN Gateway for private AKS access"
  type        = bool
  default     = false
}

variable "gateway_subnet_cidr" {
  description = "CIDR block for Gateway Subnet (must be /27 or larger)"
  type        = string
  default     = "10.0.255.0/27"
}

variable "vpn_gateway_sku" {
  description = "VPN Gateway SKU (Basic, VpnGw1, VpnGw2)"
  type        = string
  default     = "VpnGw1"

  validation {
    condition     = contains(["Basic", "VpnGw1", "VpnGw2", "VpnGw3"], var.vpn_gateway_sku)
    error_message = "VPN Gateway SKU must be Basic, VpnGw1, VpnGw2, or VpnGw3."
  }
}

variable "vpn_client_address_space" {
  description = "Address space for VPN clients (P2S)"
  type        = list(string)
  default     = ["172.20.0.0/24"]
}

variable "vpn_root_certificate_name" {
  description = "Name of root certificate for P2S authentication"
  type        = string
  default     = null
}

variable "vpn_root_certificate_data" {
  description = "Base64-encoded root certificate public data"
  type        = string
  default     = null
}
