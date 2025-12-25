# Azure Container Registry Module

Terraform module for deploying Azure Container Registry with support for both staging and production configurations.

## Features

- Multiple SKU tiers (Basic for staging, Premium for production)
- Zone redundancy for high availability (Premium only)
- Optional admin user for local development
- Private endpoint support for secure connectivity
- Automatic DNS registration via Private DNS Zone Groups
- Public network access control

## Usage

### Staging Environment

```hcl
module "acr_staging" {
  source = "../../modules/acr"

  name_prefix         = "nexus-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = "eastus"

  # Staging configuration: Basic SKU with admin user
  sku                     = "Basic"
  enable_admin            = true
  enable_private_endpoint = false

  tags = {
    Environment = "staging"
    ManagedBy   = "terraform"
  }
}
```

### Production Environment

```hcl
module "acr_prod" {
  source = "../../modules/acr"

  name_prefix         = "nexus-prod"
  resource_group_name = azurerm_resource_group.prod.name
  location            = "eastus"

  # Production configuration: Premium SKU with private endpoint
  sku                     = "Premium"
  enable_admin            = false
  enable_private_endpoint = true
  subnet_id               = module.networking.private_endpoints_subnet_id
  private_dns_zone_id     = azurerm_private_dns_zone.acr.id

  tags = {
    Environment = "production"
    ManagedBy   = "terraform"
  }
}
```

## Variables

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|----------|
| name_prefix | Prefix for resource naming | string | - | yes |
| resource_group_name | Resource group name | string | - | yes |
| location | Azure region | string | - | yes |
| sku | ACR SKU (Basic/Standard/Premium) | string | "Basic" | no |
| subnet_id | Subnet ID for private endpoint | string | null | no |
| enable_private_endpoint | Enable private endpoint | bool | false | no |
| enable_admin | Enable admin user | bool | false | no |
| private_dns_zone_id | Private DNS Zone ID | string | null | no |
| tags | Resource tags | map(string) | {} | no |

## Outputs

| Name | Description |
|------|-------------|
| acr_id | Azure resource ID of the Container Registry |
| acr_login_server | Login server URL |
| acr_name | Container Registry resource name |
| acr_admin_username | Admin username (if enabled, sensitive) |
| acr_admin_password | Admin password (if enabled, sensitive) |
| private_endpoint_id | Private endpoint resource ID (if enabled) |
| private_endpoint_ip | Private endpoint IP address (if enabled) |

## Environment-Specific Configurations

### Staging
- **SKU**: Basic (cost-optimized, 10 GB storage)
- **Admin User**: Enabled (for local Docker login)
- **Network Access**: Public (allow from anywhere)
- **Zone Redundancy**: Not available
- **Private Endpoint**: Not required

### Production
- **SKU**: Premium (unlimited storage, 10 Gbps bandwidth)
- **Admin User**: Disabled (use Azure AD authentication)
- **Network Access**: Private only (via private endpoint)
- **Zone Redundancy**: Enabled (high availability)
- **Private Endpoint**: Required (secure connectivity)

## SKU Comparison

| Feature | Basic | Standard | Premium |
|---------|-------|----------|---------|
| Storage | 10 GB | 100 GB | Unlimited |
| Bandwidth | 1 Gbps | 2 Gbps | 10 Gbps |
| Webhooks | 2 | 10 | 500 |
| Geo-replication | No | No | Yes |
| Private Endpoints | No | No | Yes |
| Zone Redundancy | No | No | Yes |
| Content Trust | No | No | Yes |

## Authentication Methods

### Admin User (Staging Only)

```bash
# Get admin credentials
az acr credential show --name nexus-staging-acr

# Docker login
docker login nexusstagingacr.azurecr.io -u <username> -p <password>
```

### Azure AD Authentication (Production)

```bash
# Login with Azure AD
az acr login --name nexus-prod-acr

# Or use service principal
docker login nexusprodacr.azurecr.io \
  -u <service-principal-id> \
  -p <service-principal-password>
```

### AKS Integration

```hcl
resource "azurerm_role_assignment" "aks_acr_pull" {
  scope                = module.acr_prod.acr_id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_kubernetes_cluster.main.kubelet_identity[0].object_id
}
```

## Private DNS Zone Setup

When using private endpoints, create the Private DNS Zone:

```hcl
resource "azurerm_private_dns_zone" "acr" {
  name                = "privatelink.azurecr.io"
  resource_group_name = azurerm_resource_group.networking.name
}

resource "azurerm_private_dns_zone_virtual_network_link" "acr" {
  name                  = "acr-dns-link"
  resource_group_name   = azurerm_resource_group.networking.name
  private_dns_zone_name = azurerm_private_dns_zone.acr.name
  virtual_network_id    = azurerm_virtual_network.main.id
}
```

## Container Image Management

### Build and Push

```bash
# Build image
docker build -t nexusprodacr.azurecr.io/api-gateway:v1.0.0 .

# Push to ACR
docker push nexusprodacr.azurecr.io/api-gateway:v1.0.0
```

### ACR Tasks (CI/CD)

```bash
# Build image in ACR (no local Docker required)
az acr build --registry nexus-prod-acr \
  --image api-gateway:v1.0.0 \
  --file Dockerfile .
```

## Security Considerations

1. **Disable Admin User in Production**: Use Azure AD authentication instead
2. **Private Endpoints**: Ensure all access goes through private network
3. **Content Trust**: Enable for production to sign and verify images
4. **Vulnerability Scanning**: Use Azure Defender for Container Registries
5. **RBAC Roles**: Assign least-privilege roles (AcrPull, AcrPush)

## Required RBAC Roles

- **AcrPull**: Pull images (read-only)
- **AcrPush**: Push images (write)
- **AcrDelete**: Delete images
- **Owner/Contributor**: Full management access

## Cost Optimization

1. **Use Basic SKU for staging** - Reduces costs significantly
2. **Disable geo-replication** - Only enable if multi-region deployment required
3. **Implement image retention policies** - Clean up old images automatically
4. **Use Azure Spot VMs for builds** - Reduce build costs

## Monitoring and Diagnostics

Enable diagnostic settings to track:
- Repository events (push, pull, delete)
- Authentication events
- Network access logs
- Performance metrics

```hcl
resource "azurerm_monitor_diagnostic_setting" "acr" {
  name                       = "acr-diagnostics"
  target_resource_id         = module.acr_prod.acr_id
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id

  log {
    category = "ContainerRegistryRepositoryEvents"
    enabled  = true
  }

  log {
    category = "ContainerRegistryLoginEvents"
    enabled  = true
  }

  metric {
    category = "AllMetrics"
    enabled  = true
  }
}
```
