# infrastructure/terraform/layers/layer3-platform/environments/staging.tfvars
environment  = "staging"
location     = "westus2"
project_name = "nexusgames"

# Log Analytics - Cost-optimized
log_retention_days  = 30
daily_quota_gb      = 1
sampling_percentage = 100

# Disable expensive features for staging
enable_dashboard     = false
enable_log_alerts    = false
enable_metric_alerts = false

is_production = false

tags = {
  Environment = "staging"
  CostCenter  = "development"
}
