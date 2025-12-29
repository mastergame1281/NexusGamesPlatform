# infrastructure/terraform/layers/layer2-compute/environments/production.tfvars
environment  = "production"
location           = "centralindia"
project_name = "nexusgames"

# AKS Automatic - fully managed node provisioning
aks_sku_tier           = "Automatic"
enable_private_cluster = true  # Private API server for production security

# ACR - Premium for production (geo-replication, private endpoints)
acr_sku                     = "Premium"
enable_acr_private_endpoint = false  # Can enable for enhanced security

is_production = true

# Jump Box VM for private AKS access (~$15/mo, stoppable)
enable_jumpbox              = true
jumpbox_vm_size             = "Standard_B2s"
jumpbox_enable_auto_shutdown = true
jumpbox_auto_shutdown_time  = "2000"  # 8 PM IST
# TODO: Add your SSH public key below
jumpbox_ssh_public_key      = "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQ... your-key-here"

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
