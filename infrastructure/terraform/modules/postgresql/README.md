# Azure PostgreSQL Flexible Server Terraform Module

Production-ready Terraform module for deploying Azure PostgreSQL Flexible Server with support for high availability, geo-redundant backups, and private networking for the NexusGames Platform.

## Features

- **PostgreSQL Flexible Server**: Modern, fully managed PostgreSQL service (not legacy Single Server)
- **High Availability**: Zone-redundant HA with automatic failover for production environments
- **Geo-Redundant Backups**: Cross-region backup replication for disaster recovery
- **Private Networking**: VNet integration via delegated subnets for secure database access
- **Performance Tuning**: Configurable PostgreSQL parameters for optimal performance
- **Multiple Databases**: Support for creating multiple databases for microservices architecture
- **Security**: Azure AD authentication, firewall rules, SSL/TLS enforcement
- **Monitoring**: Optional Log Analytics integration for diagnostics and metrics

## Usage

### Production Environment

```hcl
module "postgresql_prod" {
  source = "../../modules/postgresql"

  # Basic Configuration
  name_prefix         = "nexusgames-prod"
  resource_group_name = azurerm_resource_group.main.name
  location            = "eastus"

  # Authentication
  administrator_login    = "pgadmin"
  administrator_password = var.postgres_admin_password # From Azure Key Vault

  # SKU - General Purpose 2 vCPUs, 8 GB RAM
  sku_name = "GP_Standard_D2s_v3"

  # PostgreSQL Version
  postgres_version = "15"

  # Storage - 128 GB with P15 performance tier
  storage_mb   = 131072 # 128 GB
  storage_tier = "P15"

  # Backup - 35 days retention with geo-redundancy
  backup_retention_days = 35
  geo_redundant_backup  = true

  # High Availability - Zone redundant
  enable_high_availability = true
  availability_zone        = "1"
  standby_zone            = "2"

  # Network - Private endpoint
  enable_private_access = true
  subnet_id            = azurerm_subnet.database.id
  private_dns_zone_id  = azurerm_private_dns_zone.postgresql.id

  # Databases for microservices
  databases = [
    "gammatrix_core",
    "casino_engine",
    "money_matrix",
    "partner_matrix",
    "bonus_engine",
    "data_hub"
  ]

  # Performance Tuning
  enable_performance_tuning = true
  shared_buffers           = "2097152" # 2 GB
  work_mem                 = "16384"   # 16 MB
  max_connections          = "200"

  # Maintenance Window - Sunday 2:00 AM
  maintenance_window = {
    day_of_week  = 0
    start_hour   = 2
    start_minute = 0
  }

  # Azure AD Authentication
  enable_azure_ad_auth = true

  # Monitoring
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id

  # Tags
  tags = {
    Environment = "Production"
    ManagedBy   = "Terraform"
    Project     = "NexusGames"
    CostCenter  = "Engineering"
  }
}

# Output connection information
output "postgres_connection_info" {
  value = {
    host      = module.postgresql_prod.server_fqdn
    port      = module.postgresql_prod.port
    databases = module.postgresql_prod.database_names
  }
}

# Sensitive connection strings
output "postgres_connection_strings" {
  value     = module.postgresql_prod.database_connection_strings
  sensitive = true
}
```

### Staging Environment

```hcl
module "postgresql_staging" {
  source = "../../modules/postgresql"

  # Basic Configuration
  name_prefix         = "nexusgames-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = "eastus"

  # Authentication
  administrator_login    = "pgadmin"
  administrator_password = var.postgres_admin_password

  # SKU - Burstable (cheapest tier for staging)
  sku_name = "B_Standard_B1ms"

  # PostgreSQL Version
  postgres_version = "15"

  # Storage - 32 GB minimum
  storage_mb   = 32768 # 32 GB
  storage_tier = "P10"

  # Backup - 7 days local only
  backup_retention_days = 7
  geo_redundant_backup  = false

  # No High Availability for staging
  enable_high_availability = false

  # Network - Public access with firewall
  enable_private_access = false

  # Firewall rules for developer access
  firewall_rules = {
    "AllowOfficeIP" = {
      start_ip = "203.0.113.0"
      end_ip   = "203.0.113.255"
    }
    "AllowCI_CD" = {
      start_ip = "198.51.100.10"
      end_ip   = "198.51.100.10"
    }
  }

  # Databases
  databases = [
    "gammatrix_core",
    "casino_engine",
    "money_matrix"
  ]

  # Basic tuning
  enable_performance_tuning = false

  # Tags
  tags = {
    Environment = "Staging"
    ManagedBy   = "Terraform"
    Project     = "NexusGames"
  }
}
```

### Development Environment (Minimal)

```hcl
module "postgresql_dev" {
  source = "../../modules/postgresql"

  name_prefix         = "nexusgames-dev"
  resource_group_name = azurerm_resource_group.dev.name
  location            = "eastus"

  administrator_login    = "devadmin"
  administrator_password = var.postgres_dev_password

  # Smallest SKU for development
  sku_name         = "B_Standard_B1ms"
  postgres_version = "15"
  storage_mb       = 32768

  # Minimal backup
  backup_retention_days = 7
  geo_redundant_backup  = false

  # Public access
  enable_private_access = false

  # Single test database
  databases = ["nexusgames_dev"]

  tags = {
    Environment = "Development"
    ManagedBy   = "Terraform"
  }
}
```

## Requirements

| Name | Version |
|------|---------|
| terraform | >= 1.5.0 |
| azurerm | >= 3.80.0 |

## Providers

| Name | Version |
|------|---------|
| azurerm | >= 3.80.0 |

## Resources Created

| Resource | Type |
|----------|------|
| azurerm_postgresql_flexible_server | PostgreSQL Flexible Server |
| azurerm_postgresql_flexible_server_database | PostgreSQL Databases |
| azurerm_postgresql_flexible_server_configuration | PostgreSQL Configuration Parameters |
| azurerm_postgresql_flexible_server_firewall_rule | Firewall Rules (public access only) |
| azurerm_monitor_diagnostic_setting | Diagnostic Settings (optional) |

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|----------|
| name_prefix | Prefix for naming resources | `string` | n/a | yes |
| resource_group_name | Resource group name | `string` | n/a | yes |
| location | Azure region | `string` | n/a | yes |
| administrator_login | Admin username | `string` | n/a | yes |
| administrator_password | Admin password (sensitive) | `string` | n/a | yes |
| databases | List of database names | `list(string)` | n/a | yes |
| sku_name | PostgreSQL SKU | `string` | n/a | yes |
| postgres_version | PostgreSQL version | `string` | `"15"` | no |
| storage_mb | Storage size in MB | `number` | `32768` | no |
| storage_tier | Storage performance tier | `string` | `"P10"` | no |
| backup_retention_days | Backup retention days (7-35) | `number` | `7` | no |
| geo_redundant_backup | Enable geo-redundant backups | `bool` | `false` | no |
| enable_high_availability | Enable zone-redundant HA | `bool` | `false` | no |
| standby_zone | Standby availability zone | `string` | `"2"` | no |
| availability_zone | Primary availability zone | `string` | `"1"` | no |
| enable_private_access | Enable private endpoint | `bool` | `false` | no |
| subnet_id | Delegated subnet ID | `string` | `null` | no |
| private_dns_zone_id | Private DNS zone ID | `string` | `null` | no |
| firewall_rules | Firewall rules (public access) | `map(object)` | `{}` | no |
| enable_performance_tuning | Enable custom tuning | `bool` | `false` | no |
| shared_buffers | PostgreSQL shared_buffers | `string` | `"2097152"` | no |
| work_mem | PostgreSQL work_mem | `string` | `"4096"` | no |
| max_connections | Maximum connections | `string` | `null` | no |
| timezone | PostgreSQL timezone | `string` | `"UTC"` | no |
| maintenance_window | Maintenance window config | `object` | `null` | no |
| enable_azure_ad_auth | Enable Azure AD auth | `bool` | `false` | no |
| log_analytics_workspace_id | Log Analytics workspace ID | `string` | `null` | no |
| tags | Resource tags | `map(string)` | `{}` | no |

## Outputs

| Name | Description | Sensitive |
|------|-------------|-----------|
| server_id | PostgreSQL server ID | No |
| server_name | PostgreSQL server name | No |
| server_fqdn | Server FQDN | No |
| connection_string | Connection string | Yes |
| connection_string_template | Connection string template | No |
| jdbc_connection_string | JDBC connection string | No |
| host | PostgreSQL hostname | No |
| port | PostgreSQL port | No |
| administrator_login | Admin username | No |
| database_names | List of database names | No |
| database_ids | Map of database IDs | No |
| database_connection_strings | Map of connection strings | Yes |
| database_connection_string_templates | Connection templates | No |
| kubernetes_secret_data | K8s secret data | Yes |
| environment_variables | Environment variables | No |

## SKU Options

### Burstable (Development/Staging)
- **B_Standard_B1ms**: 1 vCPU, 2 GB RAM (cheapest)
- **B_Standard_B2s**: 2 vCPU, 4 GB RAM
- **B_Standard_B2ms**: 2 vCPU, 8 GB RAM

### General Purpose (Production)
- **GP_Standard_D2s_v3**: 2 vCPU, 8 GB RAM (recommended for production)
- **GP_Standard_D4s_v3**: 4 vCPU, 16 GB RAM
- **GP_Standard_D8s_v3**: 8 vCPU, 32 GB RAM
- **GP_Standard_D16s_v3**: 16 vCPU, 64 GB RAM

### Memory Optimized (High Performance)
- **MO_Standard_E2s_v3**: 2 vCPU, 16 GB RAM
- **MO_Standard_E4s_v3**: 4 vCPU, 32 GB RAM
- **MO_Standard_E8s_v3**: 8 vCPU, 64 GB RAM

## Storage Tiers

| Tier | IOPS | Throughput | Use Case |
|------|------|------------|----------|
| P4 | 120 | 25 MB/s | Development |
| P6 | 240 | 50 MB/s | Light staging |
| P10 | 500 | 100 MB/s | Staging |
| P15 | 1,100 | 125 MB/s | Small production |
| P20 | 2,300 | 150 MB/s | Production |
| P30 | 5,000 | 200 MB/s | High performance |
| P40+ | 7,500+ | 250+ MB/s | Enterprise |

## High Availability

When enabled, PostgreSQL Flexible Server provides:

- **Zone-Redundant HA**: Standby replica in different availability zone
- **Automatic Failover**: < 120 seconds RTO (Recovery Time Objective)
- **Synchronous Replication**: Zero data loss (RPO = 0)
- **Transparent to Applications**: Same connection string during failover

**Important**: HA is only available in regions with availability zones (eastus, westeurope, etc.)

## Backup and Restore

- **Automated Backups**: Daily full backups + continuous transaction logs
- **Point-in-Time Restore**: Restore to any point within retention period
- **Geo-Redundant**: Optional replication to paired Azure region
- **Retention**: 7-35 days (7 for staging, 35 for production recommended)

## Networking

### Private Access (Production)
- Requires delegated subnet: `Microsoft.DBforPostgreSQL/flexibleServers`
- Requires private DNS zone: `privatelink.postgres.database.azure.com`
- No public IP address assigned
- Access only from within VNet or via VPN/ExpressRoute

### Public Access (Staging/Development)
- Public IP address assigned
- Protected by firewall rules
- SSL/TLS required for all connections
- Azure service firewall rule optional

## Security Best Practices

1. **Use Private Endpoints in Production**: Prevent public internet access
2. **Enable Azure AD Authentication**: Use managed identities instead of passwords
3. **Rotate Credentials Regularly**: Store passwords in Azure Key Vault
4. **Enable Geo-Redundant Backups**: Disaster recovery for critical data
5. **Use Strong Administrator Password**: Minimum 16 characters with complexity
6. **Enable Diagnostic Logging**: Monitor suspicious activities
7. **Apply Network Security Groups**: Additional layer of network protection
8. **Use SSL/TLS**: Always enforce secure connections (sslmode=require)

## Performance Tuning

### Shared Buffers
Allocate 25% of available RAM:
- B_Standard_B1ms (2 GB): `524288` (512 MB)
- GP_Standard_D2s_v3 (8 GB): `2097152` (2 GB)
- GP_Standard_D4s_v3 (16 GB): `4194304` (4 GB)

### Work Memory
Per query/operation memory:
- Light workload: `4096` (4 MB)
- Medium workload: `16384` (16 MB)
- Heavy workload: `65536` (64 MB)

### Max Connections
Balance between concurrency and resources:
- Burstable: 50-100 connections
- General Purpose: 100-500 connections
- Memory Optimized: 500-1000 connections

## Cost Optimization

### Staging Environment
```hcl
sku_name                  = "B_Standard_B1ms"  # ~$12/month
storage_mb                = 32768              # 32 GB minimum
geo_redundant_backup      = false              # Save 50% on backups
enable_high_availability  = false              # Save ~2x compute cost
backup_retention_days     = 7                  # Minimum retention
```

### Production Environment
```hcl
sku_name                  = "GP_Standard_D2s_v3"  # ~$150/month
storage_mb                = 131072                # 128 GB
geo_redundant_backup      = true                  # DR protection
enable_high_availability  = true                  # ~2x cost but 99.99% SLA
backup_retention_days     = 35                    # Maximum retention
```

## Troubleshooting

### Connection Issues

**Problem**: Cannot connect to PostgreSQL server

**Solutions**:
1. Check firewall rules (for public access)
2. Verify private endpoint configuration (for private access)
3. Ensure SSL mode is set to `require` or `verify-full`
4. Check NSG rules on subnet
5. Verify DNS resolution for private endpoint

### High Availability Failover

**Problem**: Application errors during failover

**Solutions**:
1. Implement retry logic in application
2. Use connection pooling (e.g., pgBouncer)
3. Set appropriate connection timeouts
4. Monitor failover events in diagnostic logs

### Performance Issues

**Problem**: Slow query performance

**Solutions**:
1. Upgrade to higher SKU tier
2. Increase storage tier for better IOPS
3. Tune PostgreSQL parameters (shared_buffers, work_mem)
4. Analyze slow queries with pg_stat_statements
5. Add appropriate indexes

## Integration with Kubernetes

Store connection information in Kubernetes secrets:

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: postgresql-credentials
  namespace: nexusgames
type: Opaque
stringData:
  host: nexusgames-prod-psql.postgres.database.azure.com
  port: "5432"
  database: gammatrix_core
  username: pgadmin
  password: ${POSTGRES_PASSWORD}
  connection-string: postgresql://pgadmin:${POSTGRES_PASSWORD}@nexusgames-prod-psql.postgres.database.azure.com:5432/gammatrix_core?sslmode=require
```

Use in pod:

```yaml
env:
  - name: POSTGRES_HOST
    valueFrom:
      secretKeyRef:
        name: postgresql-credentials
        key: host
  - name: POSTGRES_PASSWORD
    valueFrom:
      secretKeyRef:
        name: postgresql-credentials
        key: password
```

## Migration from Single Server

If migrating from deprecated PostgreSQL Single Server:

1. **Export data** using pg_dump
2. **Create new Flexible Server** using this module
3. **Import data** using pg_restore
4. **Update connection strings** in applications
5. **Test thoroughly** before cutover
6. **Delete old Single Server** after verification

## Support

For issues or questions:
- Azure PostgreSQL Documentation: https://docs.microsoft.com/azure/postgresql/
- NexusGames Platform Team: platform-team@nexusgames.com
- Terraform Azure Provider: https://registry.terraform.io/providers/hashicorp/azurerm/

## License

Copyright (c) 2025 NexusGames Platform. All rights reserved.
