# PostgreSQL Module - Quick Start Guide

## 1-Minute Setup

### Production (High Availability)

```hcl
module "postgresql" {
  source = "./modules/postgresql"

  name_prefix         = "nexusgames-prod"
  resource_group_name = azurerm_resource_group.main.name
  location            = "eastus"

  administrator_login    = "pgadmin"
  administrator_password = var.postgres_password

  # Production SKU: $150/month (HA doubles this)
  sku_name                 = "GP_Standard_D2s_v3"
  storage_mb               = 131072 # 128 GB
  backup_retention_days    = 35
  geo_redundant_backup     = true
  enable_high_availability = true

  # Private networking
  enable_private_access = true
  subnet_id            = module.networking.database_subnet_id
  private_dns_zone_id  = module.networking.postgres_private_dns_zone_id

  databases = ["gammatrix", "casino", "money"]

  tags = { Environment = "Production" }
}
```

### Staging (Cost Optimized)

```hcl
module "postgresql" {
  source = "./modules/postgresql"

  name_prefix         = "nexusgames-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = "eastus"

  administrator_login    = "pgadmin"
  administrator_password = var.postgres_password

  # Cheapest SKU: ~$12/month
  sku_name                 = "B_Standard_B1ms"
  storage_mb               = 32768 # 32 GB min
  backup_retention_days    = 7
  enable_high_availability = false

  # Public access with firewall
  enable_private_access = false
  firewall_rules = {
    "Office" = { start_ip = "1.2.3.4", end_ip = "1.2.3.4" }
  }

  databases = ["gammatrix"]

  tags = { Environment = "Staging" }
}
```

## Connection Strings

### From Outputs

```hcl
# Get connection string
output "connection" {
  value     = module.postgresql.database_connection_strings["gammatrix"]
  sensitive = true
}

# Get individual components
locals {
  db_config = {
    host     = module.postgresql.server_fqdn
    port     = module.postgresql.port
    username = module.postgresql.administrator_login
    database = "gammatrix"
  }
}
```

### In Application

```bash
postgresql://pgadmin:PASSWORD@server.postgres.database.azure.com:5432/gammatrix?sslmode=require
```

## Cost Comparison

| SKU | vCPU | RAM | Monthly Cost | Use Case |
|-----|------|-----|--------------|----------|
| B_Standard_B1ms | 1 | 2 GB | ~$12 | Dev/Staging |
| B_Standard_B2s | 2 | 4 GB | ~$35 | Light Staging |
| GP_Standard_D2s_v3 | 2 | 8 GB | ~$150 | Small Production |
| GP_Standard_D4s_v3 | 4 | 16 GB | ~$300 | Production |

**Note**: High Availability roughly doubles compute costs

## Key Features

- **PostgreSQL 15**: Latest stable version
- **Geo-Redundant Backups**: Cross-region disaster recovery
- **Zone-Redundant HA**: 99.99% SLA with automatic failover
- **Private Networking**: VNet integration for security
- **Performance Tuning**: Configurable shared_buffers, work_mem
- **Auto-Monitoring**: Optional Log Analytics integration

## Required Infrastructure

### For Private Access (Production)

```hcl
# From networking module
module.networking.database_subnet_id        # Delegated subnet
module.networking.postgres_private_dns_zone_id  # Private DNS zone
```

### For Public Access (Staging)

```hcl
# Just firewall rules
firewall_rules = {
  "MyIP" = { start_ip = "X.X.X.X", end_ip = "X.X.X.X" }
}
```

## Complete Examples

- **Production**: `examples/production.tf` - HA, private networking, monitoring
- **Staging**: `examples/staging.tf` - Public access, auto-shutdown schedule
- **Development**: `examples/development.tf` - Minimal configuration

## Validation

Run tests:

```bash
cd infrastructure/terraform/modules/postgresql
terraform init
terraform test
```

## Common Issues

### Connection Refused

**Private Access**: Ensure NSG allows traffic from AKS subnet to database subnet
**Public Access**: Check firewall rules include your IP

### High Costs

- Use `B_Standard_B1ms` for non-production ($12/month)
- Disable HA in staging (saves 50%)
- Use local backups instead of geo-redundant (saves 50% on backup costs)
- Enable auto-shutdown schedule for staging (see `examples/staging.tf`)

### Performance

- Upgrade SKU tier (more vCPU/RAM)
- Increase storage tier (P15, P20 for better IOPS)
- Enable performance tuning with `enable_performance_tuning = true`
- Tune shared_buffers (25% of RAM) and work_mem

## Next Steps

1. Review `README.md` for full documentation
2. Check `examples/` for complete configurations
3. See networking module for VNet setup
4. Store credentials in Azure Key Vault

## Support

- Module Documentation: `README.md`
- Azure Docs: https://docs.microsoft.com/azure/postgresql/
- Terraform Provider: https://registry.terraform.io/providers/hashicorp/azurerm/
