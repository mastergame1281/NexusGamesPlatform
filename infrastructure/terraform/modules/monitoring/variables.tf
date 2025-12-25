variable "name_prefix" {
  description = "Prefix for resource names"
  type        = string
  validation {
    condition     = length(var.name_prefix) <= 20
    error_message = "Name prefix must be 20 characters or less"
  }
}

variable "resource_group_name" {
  description = "Name of the resource group"
  type        = string
}

variable "location" {
  description = "Azure region for resources"
  type        = string
}

variable "subscription_id" {
  description = "Azure subscription ID for dashboard"
  type        = string
}

variable "tags" {
  description = "Tags to apply to resources"
  type        = map(string)
  default     = {}
}

# Log Analytics Configuration
variable "log_retention_days" {
  description = "Number of days to retain logs (30-730)"
  type        = number
  default     = 90
  validation {
    condition     = var.log_retention_days >= 30 && var.log_retention_days <= 730
    error_message = "Log retention must be between 30 and 730 days"
  }
}

variable "daily_quota_gb" {
  description = "Daily ingestion quota in GB (-1 for unlimited)"
  type        = number
  default     = -1
}

# Application Insights Configuration
variable "sampling_percentage" {
  description = "Percentage of telemetry to sample (0-100)"
  type        = number
  default     = 100
  validation {
    condition     = var.sampling_percentage >= 0 && var.sampling_percentage <= 100
    error_message = "Sampling percentage must be between 0 and 100"
  }
}

# AKS Monitoring
variable "aks_cluster_id" {
  description = "Resource ID of the AKS cluster to monitor"
  type        = string
  default     = ""
}

variable "aks_cluster_name" {
  description = "Name of the AKS cluster for dashboard"
  type        = string
  default     = ""
}

# Database Monitoring
variable "postgresql_server_id" {
  description = "Resource ID of PostgreSQL server to monitor"
  type        = string
  default     = ""
}

variable "db_connection_threshold" {
  description = "Alert threshold for database active connections"
  type        = number
  default     = 80
}

# Alert Thresholds
variable "cpu_warning_threshold" {
  description = "CPU usage percentage threshold for warnings"
  type        = number
  default     = 70
}

variable "cpu_critical_threshold" {
  description = "CPU usage percentage threshold for critical alerts"
  type        = number
  default     = 90
}

variable "memory_warning_threshold" {
  description = "Memory usage percentage threshold for warnings"
  type        = number
  default     = 75
}

variable "memory_critical_threshold" {
  description = "Memory usage percentage threshold for critical alerts"
  type        = number
  default     = 90
}

variable "error_count_threshold" {
  description = "Number of errors in 15 minutes to trigger alert"
  type        = number
  default     = 10
}

variable "latency_threshold_ms" {
  description = "P99 latency threshold in milliseconds"
  type        = number
  default     = 5000
}

# Alert Receivers
variable "critical_email_receivers" {
  description = "List of email receivers for critical alerts"
  type = list(object({
    name  = string
    email = string
  }))
  default = []
}

variable "warning_email_receivers" {
  description = "List of email receivers for warning alerts"
  type = list(object({
    name  = string
    email = string
  }))
  default = []
}

variable "pagerduty_integration_url" {
  description = "PagerDuty webhook URL for critical alerts"
  type        = string
  default     = ""
  sensitive   = true
}

variable "slack_webhook_url" {
  description = "Slack webhook URL for alerts"
  type        = string
  default     = ""
  sensitive   = true
}

# Azure Cache for Redis (optional)
variable "redis_cache_id" {
  description = "Resource ID of Azure Cache for Redis to monitor"
  type        = string
  default     = ""
}

# Service Bus (optional)
variable "servicebus_namespace_id" {
  description = "Resource ID of Service Bus namespace to monitor"
  type        = string
  default     = ""
}

# Enable/Disable Features
variable "enable_dashboard" {
  description = "Whether to create Azure Portal dashboard"
  type        = bool
  default     = true
}

variable "enable_log_alerts" {
  description = "Whether to create log-based alerts"
  type        = bool
  default     = true
}

variable "enable_metric_alerts" {
  description = "Whether to create metric-based alerts"
  type        = bool
  default     = true
}
