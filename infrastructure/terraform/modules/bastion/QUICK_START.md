# Azure Bastion Module - Quick Start Guide

## Overview

This module deploys Azure Bastion for secure RDP/SSH access to VMs without public IPs.

**Key Benefits:**
- No public IPs needed on VMs
- Pay-per-use pricing (~$0.19/hr with Standard SKU + tunneling)
- Production-only deployment for cost optimization
- Native client support via Azure CLI

## Prerequisites

1. **Networking Module Deployed**
   - AzureBastionSubnet created (minimum /26 CIDR)
   - Bastion NSG rules configured
   - VNet and resource group available

2. **Azure CLI Installed** (for tunneling)
   ```bash
   az --version  # Should be 2.40.0 or higher
   ```

3. **Production Environment**
   - Bastion only deploys when `enabled = true` (production only)

## Quick Deployment

### Step 1: Add Module to Your Terraform

```hcl
module "bastion" {
  source = "./modules/bastion"

  # Enable for production only
  enabled = var.is_production

  # Core configuration
  project_name        = "nexusgames"
  environment         = var.environment
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name

  # Network (from networking module)
  subnet_id = module.networking.bastion_subnet_id

  # Recommended: Standard SKU with tunneling
  sku               = "Standard"
  tunneling_enabled = true

  tags = local.common_tags
}
```

### Step 2: Deploy

```bash
# Initialize Terraform
terraform init

# Plan deployment
terraform plan -var="environment=production"

# Apply
terraform apply -var="environment=production"
```

### Step 3: Get Connection Info

```bash
# Show Bastion details
terraform output bastion_connection_guide
```

## Connecting to VMs

### Option 1: Azure Portal (All SKUs)

1. Navigate to your VM in Azure Portal
2. Click **Connect** → **Bastion**
3. Enter credentials
4. Connect via browser

### Option 2: Azure CLI Tunnel (Standard SKU Only)

**For SSH:**
```bash
# Create tunnel
az network bastion tunnel \
  --name nexusgames-production-bastion \
  --resource-group nexusgames-production-sea-rg \
  --target-resource-id /subscriptions/{sub}/resourceGroups/{rg}/providers/Microsoft.Compute/virtualMachines/{vm-name} \
  --resource-port 22 \
  --port 2222

# In another terminal, connect
ssh azureuser@localhost -p 2222
```

**For RDP:**
```bash
# Create tunnel
az network bastion tunnel \
  --name nexusgames-production-bastion \
  --resource-group nexusgames-production-sea-rg \
  --target-resource-id /subscriptions/{sub}/resourceGroups/{rg}/providers/Microsoft.Compute/virtualMachines/{vm-name} \
  --resource-port 3389 \
  --port 3389

# Connect RDP client to localhost:3389
```

## SKU Selection Guide

### Use Basic SKU When:
- You need frequent daily access (>8 hours/day)
- Portal-based access is sufficient
- Fixed cost budgeting preferred
- **Cost:** ~$140/month fixed

### Use Standard SKU When: ✅ RECOMMENDED
- Occasional/emergency access needed
- Want CLI/script-based access
- Need advanced features (file transfer)
- **Cost:** ~$0.19/hr when actively used

## Cost Optimization Tips

1. **Enable Tunneling** (Standard SKU)
   - Set `tunneling_enabled = true`
   - Switches from fixed to pay-per-use pricing
   - Save ~$4,000/year with occasional use

2. **Use CLI Instead of Portal**
   - Portal keeps session alive longer
   - CLI tunnel closes when you disconnect
   - Better control over usage time

3. **Monitor Usage**
   ```kusto
   BastionAuditLogs
   | where TimeGenerated > ago(30d)
   | summarize TotalHours=sum(Duration)/3600 by UserName
   | project UserName, TotalHours, EstimatedCost=TotalHours*0.19
   ```

4. **Right-size Scale Units**
   - Start with 2 units (supports ~40 concurrent connections)
   - Monitor concurrent sessions
   - Adjust based on actual usage

## Common Commands

### Get VM Resource ID
```bash
az vm show \
  --name my-vm \
  --resource-group my-rg \
  --query id \
  --output tsv
```

### List All VMs in Resource Group
```bash
az vm list \
  --resource-group nexusgames-production-sea-rg \
  --query "[].{Name:name, ID:id}" \
  --output table
```

### Check Bastion Status
```bash
az network bastion show \
  --name nexusgames-production-bastion \
  --resource-group nexusgames-production-sea-rg \
  --query "{Name:name, SKU:sku.name, Provisioning:provisioningState}" \
  --output table
```

## Troubleshooting

### Issue: "Cannot connect to VM"
**Solutions:**
- Verify VM is in same VNet (or peered VNet)
- Check NSG rules allow traffic from Bastion subnet
- Ensure VM is running
- Verify VM has network interface attached

### Issue: "Tunnel command not found"
**Solutions:**
- Update Azure CLI: `az upgrade`
- Verify Standard SKU is deployed
- Check `tunneling_enabled = true`

### Issue: "High costs"
**Solutions:**
- Check if Basic SKU is deployed (fixed cost)
- Enable tunneling on Standard SKU
- Review usage in Azure Cost Management
- Ensure sessions are closed after use

## Security Best Practices

1. **Remove VM Public IPs**
   ```bash
   az vm deallocate --name my-vm --resource-group my-rg
   az network nic ip-config update \
     --name ipconfig1 \
     --nic-name my-vm-nic \
     --resource-group my-rg \
     --remove PublicIpAddress
   ```

2. **Enable JIT VM Access**
   - Combine Bastion with Azure Security Center JIT
   - Time-limited access to VMs
   - Audit trail in Log Analytics

3. **Use Azure AD Authentication**
   - Configure Azure AD login for Linux VMs
   - Use Azure AD joined Windows VMs
   - Centralized identity management

4. **Monitor All Connections**
   ```kusto
   BastionAuditLogs
   | where TimeGenerated > ago(7d)
   | project TimeGenerated, UserName, ClientIpAddress, Protocol,
             TargetResourceId, Duration, Status
   | order by TimeGenerated desc
   ```

## Module Outputs Reference

| Output | Description |
|--------|-------------|
| `bastion_dns_name` | DNS name for Bastion |
| `bastion_public_ip_address` | Public IP of Bastion |
| `bastion_connection_info` | Complete connection guide |
| `cost_optimization_notes` | Cost recommendations |
| `deployment_summary` | Deployment configuration |

## Next Steps

1. **Deploy Bastion** using one of the examples
2. **Test Connection** to a VM via portal
3. **Setup CLI Tunneling** for cost optimization
4. **Configure Monitoring** alerts for failed connections
5. **Document Access Procedures** for your team

## Additional Resources

- [Full Documentation](./README.md)
- [Basic Example](./examples/basic.tf)
- [Standard SKU Example](./examples/standard-with-tunneling.tf)
- [Complete Integration](./examples/complete-integration.tf)
- [Azure Bastion Docs](https://learn.microsoft.com/en-us/azure/bastion/)
- [Pricing Calculator](https://azure.microsoft.com/en-us/pricing/details/azure-bastion/)

## Support

For issues or questions:
- Check [README.md](./README.md) for detailed documentation
- Review [examples](./examples/) for usage patterns
- Consult Azure Bastion official documentation
- Contact NexusGames Platform Team
