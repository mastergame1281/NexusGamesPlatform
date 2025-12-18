# Azure Portal Dashboard
resource "azurerm_portal_dashboard" "main" {
  count               = var.enable_dashboard ? 1 : 0
  name                = "${var.name_prefix}-dashboard"
  resource_group_name = var.resource_group_name
  location            = var.location

  dashboard_properties = templatefile("${path.module}/templates/dashboard.tpl.json", {
    subscription_id         = var.subscription_id
    resource_group_name     = var.resource_group_name
    log_analytics_workspace = azurerm_log_analytics_workspace.main.name
    application_insights    = azurerm_application_insights.main.name
    aks_cluster_name        = var.aks_cluster_name != "" ? var.aks_cluster_name : "N/A"
    location                = var.location
  })

  tags = var.tags
}
