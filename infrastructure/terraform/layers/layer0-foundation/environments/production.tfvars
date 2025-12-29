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
enable_private_endpoint = true
is_production           = true

# VPN Gateway for private AKS access (~$140/mo for VpnGw1)
enable_vpn_gateway = true
vpn_gateway_sku    = "VpnGw1"

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
