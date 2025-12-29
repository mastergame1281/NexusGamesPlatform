# infrastructure/terraform/layers/layer0-foundation/environments/production.tfvars
environment        = "production"
location           = "centralindia"
project_name       = "nexusgames"
vnet_address_space = "10.1.0.0/16"

# Subnet CIDRs (must be within VNet 10.1.0.0/16)
public_lb_subnet_cidr         = "10.1.0.0/24"
aks_subnet_cidr               = "10.1.16.0/20"
database_subnet_cidr          = "10.1.32.0/24"
private_endpoints_subnet_cidr = "10.1.35.0/24"
bastion_subnet_cidr           = "10.1.254.0/26"
gateway_subnet_cidr           = "10.1.255.0/27"

# Production: Enable private endpoints for security
enable_private_endpoint = false  # Disabled for pipeline access
is_production           = true
enable_jumpbox_ssh      = true   # Allow SSH from internet to jumpbox

# VPN Gateway disabled - using Jump Box VM instead (stoppable, ~$15/mo)
enable_vpn_gateway = false

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
