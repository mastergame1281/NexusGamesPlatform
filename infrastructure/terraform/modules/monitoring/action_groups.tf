# Critical Alert Action Group
resource "azurerm_monitor_action_group" "critical" {
  name                = "${var.name_prefix}-critical-ag"
  resource_group_name = var.resource_group_name
  short_name          = "critical"

  dynamic "email_receiver" {
    for_each = var.critical_email_receivers
    content {
      name                    = email_receiver.value.name
      email_address           = email_receiver.value.email
      use_common_alert_schema = true
    }
  }

  dynamic "webhook_receiver" {
    for_each = var.pagerduty_integration_url != "" ? [1] : []
    content {
      name                    = "pagerduty"
      service_uri             = var.pagerduty_integration_url
      use_common_alert_schema = true
    }
  }

  dynamic "webhook_receiver" {
    for_each = var.slack_webhook_url != "" ? [1] : []
    content {
      name        = "slack-critical"
      service_uri = var.slack_webhook_url
    }
  }

  tags = var.tags
}

# Warning Alert Action Group
resource "azurerm_monitor_action_group" "warning" {
  name                = "${var.name_prefix}-warning-ag"
  resource_group_name = var.resource_group_name
  short_name          = "warning"

  dynamic "email_receiver" {
    for_each = var.warning_email_receivers
    content {
      name                    = email_receiver.value.name
      email_address           = email_receiver.value.email
      use_common_alert_schema = true
    }
  }

  dynamic "webhook_receiver" {
    for_each = var.slack_webhook_url != "" ? [1] : []
    content {
      name        = "slack-warning"
      service_uri = var.slack_webhook_url
    }
  }

  tags = var.tags
}

# Info Alert Action Group (for non-critical notifications)
resource "azurerm_monitor_action_group" "info" {
  name                = "${var.name_prefix}-info-ag"
  resource_group_name = var.resource_group_name
  short_name          = "info"

  # Only email for informational alerts
  dynamic "email_receiver" {
    for_each = var.warning_email_receivers
    content {
      name                    = email_receiver.value.name
      email_address           = email_receiver.value.email
      use_common_alert_schema = true
    }
  }

  tags = var.tags
}
