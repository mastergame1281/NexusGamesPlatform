# Azure Bastion Terraform Module

Terraform module for deploying Azure Bastion for the NexusGames Platform. Provides secure RDP/SSH access to Azure VMs without exposing public IPs or opening inbound ports 22/3389 to the internet.

## Features

- **Secure Access**: Connect to VMs via RDP/SSH without public IPs
- **Pay-per-Use**: Standard SKU with tunneling enables ~$0.19/hr pricing (vs ~$140/month fixed)
- **Native Client Support**: Use Azure CLI for SSH/RDP tunneling
- **Production-Only**: Conditional deployment for cost optimization
- **Zone-Redundant**: High availability across availability zones
- **Full Monitoring**: Integrated diagnostic logs and metrics

## Prerequisites

- AzureBastionSubnet created by networking module (must be named `AzureBastionSubnet`)
- Minimum subnet size: /26 (64 IP addresses)
- Network Security Group with required Bastion rules (created by networking module)

## Usage

### Basic Usage (Production Only)

```hcl
module "bastion" {
  source = "./modules/bastion"

  enabled             = var.is_production
  project_name        = "nexusgames"
  environment         = var.environment
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name
  subnet_id           = module.networking.bastion_subnet_id

  tags = local.common_tags
}
```

### Standard SKU with Tunneling (Recommended)

```hcl
module "bastion" {
  source = "./modules/bastion"

  enabled             = var.is_production
  project_name        = "nexusgames"
  environment         = var.environment
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name
  subnet_id           = module.networking.bastion_subnet_id

  # Standard SKU for pay-per-use
  sku                = "Standard"
  scale_units        = 2
  tunneling_enabled  = true  # Enable pay-per-use pricing

  # Optional features
  copy_paste_enabled = true
  file_copy_enabled  = false

  # Diagnostics
  log_analytics_workspace_id = module.monitoring.workspace_id
  enable_diagnostic_logs     = true

  tags = local.common_tags
}
```

### Basic SKU (Fixed Cost)

```hcl
module "bastion" {
  source = "./modules/bastion"

  enabled             = var.is_production
  project_name        = "nexusgames"
  environment         = var.environment
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name
  subnet_id           = module.networking.bastion_subnet_id

  # Basic SKU - fixed cost, portal-only access
  sku = "Basic"

  tags = local.common_tags
}
```

## Connecting to VMs

### Via Azure Portal

1. Navigate to the target VM in Azure Portal
2. Click **Connect** > **Bastion**
3. Enter credentials and connect

### Via Azure CLI (Standard SKU with Tunneling)

**SSH Connection:**
```bash
# Create tunnel
az network bastion tunnel \
  --name nexusgames-production-bastion \
  --resource-group nexusgames-production-rg \
  --target-resource-id /subscriptions/.../resourceGroups/.../providers/Microsoft.Compute/virtualMachines/vm-name \
  --resource-port 22 \
  --port 2222

# In another terminal, connect via localhost
ssh user@localhost -p 2222
```

**RDP Connection:**
```bash
# Create tunnel
az network bastion tunnel \
  --name nexusgames-production-bastion \
  --resource-group nexusgames-production-rg \
  --target-resource-id /subscriptions/.../resourceGroups/.../providers/Microsoft.Compute/virtualMachines/vm-name \
  --resource-port 3389 \
  --port 3389

# Connect via RDP client to localhost:3389
```

## SKU Comparison

| Feature | Basic | Standard |
|---------|-------|----------|
| **Cost** | ~$140/month fixed | ~$0.19/hr pay-per-use (with tunneling) |
| **Portal Access** | Yes | Yes |
| **Native Client (CLI)** | No | Yes (with tunneling) |
| **Copy/Paste** | No | Yes |
| **File Transfer** | No | Yes (optional) |
| **IP-based Connection** | No | Yes (optional) |
| **Shareable Links** | No | Yes (optional) |
| **Scale Units** | Fixed | 2-50 (20 connections/unit) |
| **Concurrent Connections** | ~20 | Up to 1000 |

## Cost Optimization

### Recommended Configuration (Production)

- **SKU**: Standard
- **Tunneling**: Enabled
- **Scale Units**: 2 (minimum)
- **Cost**: ~$0.19/hr only when actively used
- **Savings**: ~$4,000/year vs Basic SKU (assuming 4 hrs/day usage)

### When to Use Basic SKU

- Frequent daily access (>8 hours/day)
- Prefer portal-based access
- Don't need advanced features
- Fixed cost budgeting preferred

### When to Use Standard SKU

- Occasional/emergency access
- Development/troubleshooting workflows
- Need native client support (CLI/scripts)
- Want advanced features (file transfer, IP-based)

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|----------|
| enabled | Enable Bastion deployment | bool | false | yes |
| project_name | Project name prefix | string | "nexusgames" | no |
| environment | Environment name | string | - | yes |
| location | Azure region | string | - | yes |
| resource_group_name | Resource group name | string | - | yes |
| subnet_id | AzureBastionSubnet ID | string | null | yes (if enabled) |
| sku | Bastion SKU (Basic/Standard) | string | "Basic" | no |
| scale_units | Scale units (Standard only) | number | 2 | no |
| tunneling_enabled | Enable native client support | bool | true | no |
| copy_paste_enabled | Enable copy/paste | bool | true | no |
| file_copy_enabled | Enable file transfer | bool | false | no |
| log_analytics_workspace_id | Log Analytics workspace ID | string | null | no |
| tags | Resource tags | map(string) | {} | no |

## Outputs

| Name | Description |
|------|-------------|
| bastion_id | Bastion host ID |
| bastion_name | Bastion host name |
| bastion_dns_name | Bastion DNS name |
| bastion_public_ip_address | Public IP address |
| bastion_connection_info | Connection instructions |
| deployment_summary | Deployment configuration summary |
| cost_optimization_notes | Cost optimization recommendations |

## Security Considerations

1. **Network Security Groups**: Required rules are created by networking module
2. **Private VMs Only**: VMs should NOT have public IPs when using Bastion
3. **Audit Logging**: All connections logged to Log Analytics
4. **Just-In-Time Access**: Consider combining with Azure JIT VM Access
5. **RBAC**: Use Azure RBAC to control who can use Bastion

## Network Requirements

### Required NSG Rules (Created by Networking Module)

**Inbound:**
- HTTPS (443) from Internet
- HTTPS (443) from GatewayManager
- HTTPS (443) from AzureLoadBalancer
- Ports 8080, 5701 from VirtualNetwork (Bastion data plane)

**Outbound:**
- SSH (22), RDP (3389) to VirtualNetwork
- HTTPS (443) to AzureCloud
- Ports 8080, 5701 to VirtualNetwork
- HTTP (80) to Internet (session/certificate validation)

## Monitoring and Alerts

### Key Metrics to Monitor

- **Connection Success Rate**: Track failed connection attempts
- **Concurrent Sessions**: Optimize scale_units
- **Data Transfer**: Monitor bandwidth usage
- **Session Duration**: Understand usage patterns

### Sample Query (Log Analytics)

```kusto
BastionAuditLogs
| where TimeGenerated > ago(7d)
| summarize Count=count() by UserName, Protocol, bin(TimeGenerated, 1h)
| order by TimeGenerated desc
```

## Troubleshooting

### Common Issues

1. **Connection Fails**
   - Verify NSG rules on Bastion subnet
   - Check VM is in same VNet or peered VNet
   - Verify subnet is named "AzureBastionSubnet"

2. **Tunneling Not Working**
   - Ensure Standard SKU is deployed
   - Verify `tunneling_enabled = true`
   - Update Azure CLI: `az upgrade`

3. **High Costs**
   - Check if Basic SKU is deployed
   - Enable tunneling on Standard SKU
   - Monitor usage in Azure Cost Management

## Future Enhancements

- **Developer SKU**: When GA, lower cost option for dev/test
- **Private-only Bastion**: Connect without public IP
- **Custom domain**: Use custom DNS name
- **Session Recording**: Record sessions for compliance

## References

- [Azure Bastion Documentation](https://learn.microsoft.com/en-us/azure/bastion/)
- [Bastion Pricing](https://azure.microsoft.com/en-us/pricing/details/azure-bastion/)
- [Native Client Support](https://learn.microsoft.com/en-us/azure/bastion/native-client)
- [NSG Requirements](https://learn.microsoft.com/en-us/azure/bastion/bastion-nsg)

## License

Copyright (c) 2025 NexusGames Platform Team
