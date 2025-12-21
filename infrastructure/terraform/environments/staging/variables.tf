# ==============================================================================
# Terraform Variables - Staging Environment
# ==============================================================================
# Variable definitions for NexusGames Platform staging deployment
# Cost-optimized configuration for testing and QA
# ==============================================================================

# ------------------------------------------------------------------------------
# Azure Configuration
# ------------------------------------------------------------------------------

variable "subscription_id" {
  description = "Azure subscription ID for resource deployment"
  type        = string
  sensitive   = true
}

variable "tenant_id" {
  description = "Azure AD tenant ID for authentication"
  type        = string
  sensitive   = true
}

# ------------------------------------------------------------------------------
# Environment Configuration
# ------------------------------------------------------------------------------

variable "project_name" {
  description = "Project name prefix for all resources"
  type        = string
  default     = "nexusgames"
}

variable "environment" {
  description = "Environment name (staging)"
  type        = string
  default     = "staging"

  validation {
    condition     = var.environment == "staging"
    error_message = "This is the staging environment configuration"
  }
}

variable "location" {
  description = "Azure region for resource deployment"
  type        = string
  default     = "eastus"
}

# ------------------------------------------------------------------------------
# Networking Configuration
# ------------------------------------------------------------------------------

variable "vnet_address_space" {
  description = "Virtual Network address space (CIDR)"
  type        = string
  default     = "10.1.0.0/16"
}

variable "public_lb_subnet_cidr" {
  description = "Public load balancer subnet CIDR"
  type        = string
  default     = "10.1.0.0/24"
}

variable "aks_subnet_cidr" {
  description = "AKS nodes subnet CIDR"
  type        = string
  default     = "10.1.16.0/20"
}

variable "database_subnet_cidr" {
  description = "PostgreSQL subnet CIDR"
  type        = string
  default     = "10.1.32.0/24"
}

variable "private_endpoints_subnet_cidr" {
  description = "Private endpoints subnet CIDR"
  type        = string
  default     = "10.1.35.0/24"
}

variable "bastion_subnet_cidr" {
  description = "Azure Bastion subnet CIDR (must be /26 or larger)"
  type        = string
  default     = "10.1.254.0/26"
}

# ------------------------------------------------------------------------------
# AKS Configuration
# ------------------------------------------------------------------------------

variable "kubernetes_version" {
  description = "Kubernetes version for AKS cluster"
  type        = string
  default     = "1.28"
}

variable "aks_sku_tier" {
  description = "AKS SKU tier (Free for staging cost optimization)"
  type        = string
  default     = "Free"
}

variable "system_node_count" {
  description = "Initial number of system nodes"
  type        = number
  default     = 1
}

variable "system_node_vm_size" {
  description = "VM size for system nodes (free tier friendly)"
  type        = string
  default     = "Standard_B2ats_v2"
}

variable "user_node_min_count" {
  description = "Minimum user nodes for autoscaling"
  type        = number
  default     = 1
}

variable "user_node_max_count" {
  description = "Maximum user nodes for autoscaling"
  type        = number
  default     = 2
}

variable "user_node_vm_size" {
  description = "VM size for user nodes (free tier friendly)"
  type        = string
  default     = "Standard_B2ats_v2"
}

# ------------------------------------------------------------------------------
# PostgreSQL Configuration
# ------------------------------------------------------------------------------

variable "postgres_sku_name" {
  description = "PostgreSQL SKU (smallest for staging)"
  type        = string
  default     = "B_Standard_B1ms"
}

variable "postgres_version" {
  description = "PostgreSQL version"
  type        = string
  default     = "15"
}

variable "postgres_storage_mb" {
  description = "PostgreSQL storage in MB"
  type        = number
  default     = 32768  # 32 GB minimum
}

variable "postgres_backup_retention_days" {
  description = "Backup retention period in days"
  type        = number
  default     = 7  # Minimum for staging
}

variable "postgres_admin_username" {
  description = "PostgreSQL administrator username"
  type        = string
  default     = "nexusadmin"
}

variable "postgres_admin_password" {
  description = "PostgreSQL administrator password"
  type        = string
  sensitive   = true
}

variable "postgres_databases" {
  description = "List of databases to create"
  type        = list(string)
  default = [
    "gammatrix",
    "casinoengine",
    "moneymatrix",
    "partnermatrix",
    "bonusengine",
    "datahub",
    "auth-service"
  ]
}

# ------------------------------------------------------------------------------
# Storage Configuration
# ------------------------------------------------------------------------------

variable "storage_replication_type" {
  description = "Storage replication type (LRS for cost optimization)"
  type        = string
  default     = "Standard_LRS"
}

variable "backup_retention_days" {
  description = "Backup retention period in days"
  type        = number
  default     = 7
}

# ------------------------------------------------------------------------------
# Monitoring Configuration
# ------------------------------------------------------------------------------

variable "log_retention_days" {
  description = "Log Analytics retention period in days"
  type        = number
  default     = 30  # Minimum for cost optimization
}

variable "alert_email_receivers" {
  description = "Email addresses for alert notifications"
  type = list(object({
    name  = string
    email = string
  }))
  default = []
}

# ------------------------------------------------------------------------------
# Security Configuration
# ------------------------------------------------------------------------------

variable "enable_bastion" {
  description = "Enable Azure Bastion for secure access (disabled in staging for cost)"
  type        = bool
  default     = false
}

variable "enable_private_cluster" {
  description = "Enable AKS private cluster (disabled in staging for easier access)"
  type        = bool
  default     = false
}

variable "authorized_ip_ranges" {
  description = "IP ranges authorized to access AKS API server"
  type        = list(string)
  default     = []  # Empty = allow all (staging only)
}

# ------------------------------------------------------------------------------
# Tags
# ------------------------------------------------------------------------------

variable "tags" {
  description = "Common tags for all resources"
  type        = map(string)
  default = {
    Project     = "NexusGames"
    Environment = "Staging"
    ManagedBy   = "Terraform"
    CostCenter  = "Engineering"
    AutoShutdown = "Enabled"
  }
}
