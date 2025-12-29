# ==============================================================================
# Azure Kubernetes Service (AKS) Cluster
# ==============================================================================

locals {
  is_automatic = var.sku_tier == "Automatic"
}

resource "azurerm_kubernetes_cluster" "main" {
  name                              = "${var.name_prefix}-aks"
  location                          = var.location
  resource_group_name               = var.resource_group_name
  dns_prefix                        = "${var.name_prefix}-aks"
  kubernetes_version                = local.is_automatic ? null : var.kubernetes_version
  automatic_channel_upgrade         = local.is_automatic ? "stable" : var.automatic_channel_upgrade
  sku_tier                          = var.sku_tier
  private_cluster_enabled           = var.enable_private_cluster
  private_dns_zone_id               = var.private_dns_zone_id
  api_server_authorized_ip_ranges   = var.enable_private_cluster ? [] : var.authorized_ip_ranges
  azure_policy_enabled              = var.enable_azure_policy
  local_account_disabled            = var.local_account_disabled
  workload_identity_enabled         = var.enable_workload_identity
  oidc_issuer_enabled               = var.enable_oidc_issuer
  image_cleaner_enabled             = local.is_automatic ? true : var.enable_image_cleaner
  image_cleaner_interval_hours      = var.image_cleaner_interval_hours
  node_resource_group               = "${var.name_prefix}-aks-nodes-rg"

  # System Node Pool - simplified for Automatic mode
  default_node_pool {
    name                         = "system"
    vm_size                      = local.is_automatic ? "Standard_DS4_v2" : var.system_node_vm_size
    os_disk_type                 = local.is_automatic ? "Managed" : var.system_node_os_disk_type
    os_disk_size_gb              = local.is_automatic ? 128 : var.system_node_os_disk_size_gb
    vnet_subnet_id               = var.vnet_subnet_id
    pod_subnet_id                = var.pod_subnet_id
    auto_scaling_enabled         = true
    min_count                    = local.is_automatic ? 1 : var.system_node_min_count
    max_count                    = local.is_automatic ? 3 : var.system_node_max_count
    node_count                   = local.is_automatic ? 1 : var.system_node_count
    max_pods                     = var.network_plugin == "azure" ? 30 : 110
    only_critical_addons_enabled = true
    orchestrator_version         = local.is_automatic ? null : var.kubernetes_version

    upgrade_settings {
      max_surge = "10%"
    }

    node_labels = {
      "node-role" = "system"
      "mode"      = "system"
    }

    tags = merge(
      var.tags,
      {
        "NodePool" = "system"
        "Mode"     = "System"
      }
    )
  }

  # Network Profile
  network_profile {
    network_plugin     = var.network_plugin
    network_policy     = var.network_policy
    load_balancer_sku  = var.load_balancer_sku
    outbound_type      = var.outbound_type
    service_cidr       = var.service_cidr
    dns_service_ip     = var.dns_service_ip

    dynamic "load_balancer_profile" {
      for_each = var.outbound_type == "loadBalancer" ? [1] : []
      content {
        managed_outbound_ip_count = 1
        idle_timeout_in_minutes   = 30
      }
    }
  }

  # Identity
  identity {
    type = "SystemAssigned"
  }

  # Azure Active Directory Integration
  dynamic "azure_active_directory_role_based_access_control" {
    for_each = var.enable_aad_integration ? [1] : []
    content {
      managed                = true
      azure_rbac_enabled     = var.enable_azure_rbac
      admin_group_object_ids = var.admin_group_object_ids
    }
  }

  # Maintenance Window
  maintenance_window {
    dynamic "allowed" {
      for_each = var.maintenance_window_allowed
      content {
        day   = allowed.value.day
        hours = allowed.value.hours
      }
    }

    dynamic "not_allowed" {
      for_each = var.maintenance_window_not_allowed
      content {
        start = not_allowed.value.start
        end   = not_allowed.value.end
      }
    }
  }

  # Auto Scaler Profile
  auto_scaler_profile {
    balance_similar_node_groups      = true
    expander                         = "random"
    max_graceful_termination_sec     = 600
    max_node_provisioning_time       = "15m"
    max_unready_nodes                = 3
    max_unready_percentage           = 45
    new_pod_scale_up_delay           = "10s"
    scale_down_delay_after_add       = "10m"
    scale_down_delay_after_delete    = "10s"
    scale_down_delay_after_failure   = "3m"
    scan_interval                    = "10s"
    scale_down_unneeded              = "10m"
    scale_down_unready               = "20m"
    scale_down_utilization_threshold = 0.5
    skip_nodes_with_local_storage    = false
    skip_nodes_with_system_pods      = true
  }

  # Microsoft Defender for Containers
  dynamic "microsoft_defender" {
    for_each = var.enable_defender ? [1] : []
    content {
      log_analytics_workspace_id = var.log_analytics_workspace_id
    }
  }

  tags = merge(
    var.tags,
    {
      "Environment" = var.environment
      "ManagedBy"   = "Terraform"
    }
  )

  lifecycle {
    ignore_changes = [
      default_node_pool[0].node_count,
      kubernetes_version
    ]
  }
}

# ==============================================================================
# User Node Pool (Application Workloads)
# ==============================================================================

resource "azurerm_kubernetes_cluster_node_pool" "user" {
  count = var.user_node_pool_enabled && !local.is_automatic ? 1 : 0

  name                  = "user"
  kubernetes_cluster_id = azurerm_kubernetes_cluster.main.id
  vm_size               = var.user_node_vm_size
  os_disk_type          = var.user_node_os_disk_type
  os_disk_size_gb       = var.user_node_os_disk_size_gb
  vnet_subnet_id        = var.vnet_subnet_id
  pod_subnet_id         = var.pod_subnet_id
  enable_auto_scaling   = true
  min_count             = var.user_node_min_count
  max_count             = var.user_node_max_count
  max_pods              = var.network_plugin == "azure" ? 30 : 110
  orchestrator_version  = var.kubernetes_version
  mode                  = "User"
  node_labels           = var.user_node_labels
  node_taints           = var.user_node_taints

  upgrade_settings {
    max_surge = "33%"
  }

  tags = merge(
    var.tags,
    {
      "NodePool"    = "user"
      "Mode"        = "User"
      "Environment" = var.environment
    }
  )

  lifecycle {
    ignore_changes = [
      node_count,
      orchestrator_version
    ]
  }
}

# ==============================================================================
# Spot Node Pool (Cost-Optimized for Batch Workloads)
# ==============================================================================

resource "azurerm_kubernetes_cluster_node_pool" "spot" {
  count = var.enable_spot_pool && !local.is_automatic ? 1 : 0

  name                  = "spot"
  kubernetes_cluster_id = azurerm_kubernetes_cluster.main.id
  vm_size               = var.spot_node_vm_size
  os_disk_type          = "Ephemeral"
  os_disk_size_gb       = var.spot_node_os_disk_size_gb
  vnet_subnet_id        = var.vnet_subnet_id
  pod_subnet_id         = var.pod_subnet_id
  enable_auto_scaling   = true
  min_count             = var.spot_node_min_count
  max_count             = var.spot_node_max_count
  max_pods              = var.network_plugin == "azure" ? 30 : 110
  orchestrator_version  = var.kubernetes_version
  mode                  = "User"
  priority              = "Spot"
  eviction_policy       = "Delete"
  spot_max_price        = var.spot_max_price

  node_labels = {
    "kubernetes.azure.com/scalesetpriority" = "spot"
    "workload"                              = "batch"
  }

  node_taints = [
    "kubernetes.azure.com/scalesetpriority=spot:NoSchedule"
  ]

  upgrade_settings {
    max_surge = "33%"
  }

  tags = merge(
    var.tags,
    {
      "NodePool"    = "spot"
      "Mode"        = "User"
      "Priority"    = "Spot"
      "Environment" = var.environment
    }
  )

  lifecycle {
    ignore_changes = [
      node_count,
      orchestrator_version
    ]
  }
}
