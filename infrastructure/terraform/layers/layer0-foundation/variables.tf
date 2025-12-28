# infrastructure/terraform/layers/layer0-foundation/variables.tf
variable "environment" {
  description = "Environment name (staging, production)"
  type        = string

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "Environment must be staging or production."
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
