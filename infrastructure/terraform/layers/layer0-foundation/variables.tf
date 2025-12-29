# infrastructure/terraform/layers/layer0-foundation/variables.tf
variable "environment" {
  description = "Environment name (staging, production)"
  type        = string

  validation {
    condition     = contains(["staging", "prod", "production"], var.environment)
    error_message = "Environment must be staging, prod, or production."
  }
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
  description = "VNet address space (CIDR notation)"
  type        = string
  default     = "10.0.0.0/16"
}

variable "is_production" {
  description = "Whether this is a production environment"
  type        = bool
  default     = false
}

variable "enable_jumpbox_ssh" {
  description = "Enable SSH access from internet to jumpbox VM"
  type        = bool
  default     = false
}

variable "tags" {
  description = "Common tags for all resources"
  type        = map(string)
  default     = {}
}

# Key Vault variables
variable "enable_private_endpoint" {
  description = "Enable private endpoint for Key Vault"
  type        = bool
  default     = false
}

variable "create_pipeline_role_assignment" {
  description = "Create User Access Administrator role assignment for pipeline SP on Key Vault. Set to false if already exists to avoid 409 conflict."
  type        = bool
  default     = false
}

# PostgreSQL variables (for connection string secret)
variable "postgres_admin_username" {
  description = "PostgreSQL admin username for connection string"
  type        = string
  default     = "pgadmin"
}

# Subnet CIDRs
variable "public_lb_subnet_cidr" {
  description = "CIDR block for public load balancer subnet"
  type        = string
  default     = "10.0.0.0/24"
}

variable "aks_subnet_cidr" {
  description = "CIDR block for AKS nodes subnet"
  type        = string
  default     = "10.0.16.0/20"
}

variable "database_subnet_cidr" {
  description = "CIDR block for database subnet"
  type        = string
  default     = "10.0.32.0/24"
}

variable "private_endpoints_subnet_cidr" {
  description = "CIDR block for private endpoints subnet"
  type        = string
  default     = "10.0.35.0/24"
}

variable "bastion_subnet_cidr" {
  description = "CIDR block for bastion subnet"
  type        = string
  default     = "10.0.254.0/26"
}

# VPN Gateway variables
variable "enable_vpn_gateway" {
  description = "Enable VPN Gateway for private AKS access"
  type        = bool
  default     = false
}

variable "gateway_subnet_cidr" {
  description = "CIDR block for Gateway Subnet"
  type        = string
  default     = "10.0.255.0/27"
}

variable "vpn_gateway_sku" {
  description = "VPN Gateway SKU (VpnGw1 for Basic tier pricing)"
  type        = string
  default     = "VpnGw1"
}
