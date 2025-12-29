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
jumpbox_ssh_public_key       = "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAACAQCwQE1ZyoxcPpapdOLFhY9q1VlBy5Dl4DTQ1X9hEMZHTG3ecvlJ/BC/M7KLKgDBGTrKQEtiXqdWT4lOQLLPPIya7WHmATS3WKqxNzO/HFV5mV/DJazZvBsfTxNAi8uedqvpam0GTxpfVlmm6xDl8VAK/PWIyvfkGuWUrj2kUV0RVqqMzbKj+r25/BvwjaX6lf26BrjDVcGkH3byroiAorpD4bYUVwKszZ0pBnC01ktI6BAL/UCsp6GQ2aMnevTUmtBVHwECUdqsqy1hkixTDhnUTeBCtRHOG34r2j0YxjvwHXc8kYWv5sbrb7jHm+sDipFvW3r/SG2l9c7q9K7C0f6U0rc4coO0QTxWaKp1o/ldfxbWmhrNeiCz7VzhjezcUqtMCvZw/7BuLkdefyHvhClbQHxmrCWvwNAZBhSXQELNPZArwEn+WY+MkActZ3CmiiYdKI1yscrQFBm4m1n/zEB+3/bZk7h1FQNO1clzNjf/EFh3yB94r4aV6Zrzct2tj7vqGRXKfHxQJU/oHsF+IjF/iRsYFbRbywQqR+S1FBJB+HN0DCi7PdedoXL7z8QbioA/HANh5CfYYHhbHIETpDsPcGqrGHqfoureXw5SEBAQ8BpR9FxtfGJqJb24fVUNCBbRUTjvwfSL0JhBqd3vt3BV80juE4b1EOB4kbs0YVJSlw== mehedi@prod-dekstop"

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
