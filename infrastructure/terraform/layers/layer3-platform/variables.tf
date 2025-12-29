# infrastructure/terraform/layers/layer3-platform/variables.tf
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
  description = "Project name"
  type        = string
  default     = "nexusgames"
}

# Log Analytics Configuration
variable "log_retention_days" {
  description = "Log retention in days"
  type        = number
  default     = 30
}

variable "daily_quota_gb" {
  description = "Daily ingestion quota in GB (-1 for unlimited)"
  type        = number
  default     = 1
}

# Application Insights Configuration
variable "sampling_percentage" {
  description = "Telemetry sampling percentage"
  type        = number
  default     = 100
}

# Alert Receivers
variable "critical_email_receivers" {
  description = "Email receivers for critical alerts"
  type = list(object({
    name  = string
    email = string
  }))
  default = []
}

variable "warning_email_receivers" {
  description = "Email receivers for warning alerts"
  type = list(object({
    name  = string
    email = string
  }))
  default = []
}

# Feature Flags
variable "enable_dashboard" {
  description = "Enable Azure Portal dashboard"
  type        = bool
  default     = false
}

variable "enable_log_alerts" {
  description = "Enable log-based alerts"
  type        = bool
  default     = false
}

variable "enable_metric_alerts" {
  description = "Enable metric-based alerts"
  type        = bool
  default     = false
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
