# infrastructure/terraform/layers/layer2-compute/environments/production.tfvars
environment  = "production"
location           = "centralindia"
project_name = "nexusgames"

# AKS Standard tier for production SLA
aks_sku_tier           = "Standard"
aks_kubernetes_version = "1.33"  # Default version (1.30 is LTS-only)
enable_private_cluster = true    # Private API server

# Use D-series VMs (has 10 vCPU quota in CentralIndia)
aks_system_node_vm_size = "Standard_D2s_v3"  # 2 vCPU, 8GB RAM
aks_system_node_count   = 2                   # 2 nodes = 4 vCPU
aks_user_node_vm_size   = "Standard_D2s_v3"  # 2 vCPU, 8GB RAM
aks_user_node_min_count = 2                   # 2 nodes = 4 vCPU
aks_user_node_max_count = 2                   # No auto-scale (quota limit)

# Disable defender until Log Analytics workspace is created in layer3
enable_defender = false

# Disable role assignments - pipeline SP lacks User Access Administrator role
enable_aks_role_assignments = false

# ACR - Basic for cost optimization (~$5/mo)
acr_sku                     = "Basic"
enable_acr_private_endpoint = false

is_production = true

# Jumpbox for private AKS access - using D-series (has quota)
enable_jumpbox               = true
jumpbox_vm_size              = "Standard_D2s_v3"  # 2 vCPU (D-series has quota)
jumpbox_enable_auto_shutdown = true
jumpbox_auto_shutdown_time   = "2000"  # 8 PM IST
jumpbox_ssh_public_key       = "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQDDgl/8sS86Zcj5TBQXQhH8UFKI2OZItS5hDAXy1kFcQOuF/iipfiF0lqDAxJ67kNk8CYa6k5p6zBSS50DlKpXcZa8ru0JeMVOM/gmSc7lweFqp8PEtkBducve9+j48weWLNn+96500qis9CZEC0EennqwIXz9tFia3VeNbpuqfpNaCw9CofSdTRE4uCKaMHphZrta0Po+Q3v3WKR5VZiC2WZLR0L5ySI84ouGkd4hdLfPdWRERz2P9cfNOue6P7YEyot2cmxu5rqySqnFo6BelhdnmWYSPHxjfANS3wyDK6hRp2tWWsjTUNKw+EFMcPkQtVKUsoYNbHhzG2igJBQX5 mehedi@prod-dekstop"

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
