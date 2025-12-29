# infrastructure/terraform/layers/layer3-platform/environments/production.tfvars
environment  = "production"
location           = "centralindia"
project_name = "nexusgames"

# Log Analytics - Extended retention for compliance
log_retention_days  = 90
daily_quota_gb      = -1  # Unlimited
sampling_percentage = 50  # Reduced for cost optimization at scale

# Enable all monitoring features for production
enable_dashboard     = true
enable_log_alerts    = true
enable_metric_alerts = true

is_production = true

# Alert receivers (configure actual emails in pipeline)
critical_email_receivers = []
warning_email_receivers  = []

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
