# infrastructure/terraform/layers/layer1-data/variables.tf
variable "environment" {
  description = "Environment name (staging, prod)"
  type        = string

  validation {
    condition     = contains(["staging", "prod"], var.environment)
    error_message = "Environment must be staging or prod."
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

# PostgreSQL Configuration
variable "postgres_sku_name" {
  description = "PostgreSQL SKU (B_Standard_B1ms for staging, GP_Standard_D2s_v3 for prod)"
  type        = string
  default     = "B_Standard_B1ms"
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

variable "postgres_admin_password" {
  description = "PostgreSQL admin password"
  type        = string
  sensitive   = true
}

variable "postgres_databases" {
  description = "List of databases to create for all microservices (hyphenated names require quoting in PostgreSQL)"
  type        = list(string)
  default = [
    "gammatrix-core",
    "money-matrix",
    "casino-engine",
    "bonus-engine",
    "data-hub",
    "auth-service",
    "partner-matrix",
    "white-label-engine",
    "odds-matrix",
    "analytics-platform",
    "compliance-engine",
    "notification-gateway",
    "api-gateway"
  ]
}

variable "postgres_version" {
  description = "PostgreSQL version"
  type        = string
  default     = "15"
}

variable "enable_postgres_ha" {
  description = "Enable PostgreSQL high availability"
  type        = bool
  default     = false
}

# Storage Configuration
variable "storage_replication_type" {
  description = "Storage replication type"
  type        = string
  default     = "LRS"
}

variable "is_production" {
  description = "Whether this is a production environment"
  type        = bool
  default     = false
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default     = {}
}
