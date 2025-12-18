# NexusGames Platform - Terraform Modules Summary

## Overview

This directory contains production-ready Terraform modules for deploying the NexusGames Platform infrastructure on Azure. Each module is designed with environment-specific configurations supporting both staging and production deployments.

## Available Modules

### 1. Key Vault Module (`key-vault/`)

**Purpose**: Secure secrets management for the platform

**Key Features**:
- RBAC-based authorization (replaces legacy access policies)
- Configurable soft delete retention (7 days staging, 90 days production)
- Optional purge protection (production only)
- Private endpoint support for secure connectivity
- Network ACLs with deny-by-default for production

**Files**:
- `main.tf` - Key Vault resource with private endpoint configuration
- `variables.tf` - Input variables with validation rules
- `outputs.tf` - Resource IDs, URIs, and endpoint information
- `README.md` - Comprehensive usage documentation

**Production Features**:
- Private endpoint on private-endpoints subnet
- 90-day soft delete retention
- Purge protection enabled (cannot be disabled once set)
- Network deny-by-default with Azure Services bypass

**Staging Features**:
- Public network access
- 7-day soft delete retention
- No purge protection for easier cleanup

### 2. Azure Container Registry Module (`acr/`)

**Purpose**: Docker container image storage and distribution

**Key Features**:
- Multiple SKU support (Basic for staging, Premium for production)
- Zone redundancy for high availability (Premium only)
- Optional admin user for local development (staging only)
- Private endpoint support for secure image pulls
- Automatic DNS registration via Private DNS Zone Groups

**Files**:
- `main.tf` - Container Registry with private endpoint configuration
- `variables.tf` - Input variables with SKU validation
- `outputs.tf` - Login server, credentials, and endpoint information
- `README.md` - Usage examples and SKU comparison

**Production Features**:
- Premium SKU with unlimited storage
- Zone redundancy enabled
- Private endpoint for secure access
- Admin user disabled (Azure AD authentication only)
- Public network access disabled

**Staging Features**:
- Basic SKU (10 GB storage, cost-optimized)
- Admin user enabled for local Docker login
- Public network access for easier development
- No zone redundancy (not available in Basic)

### 3. Networking Module (`networking/`)

**Purpose**: Virtual network infrastructure with subnets and security

**Key Features**:
- VNet with customizable address space
- Multiple subnet configurations (AKS, data, private endpoints)
- Network Security Groups with environment-specific rules
- Private DNS Zones for private endpoint resolution
- Service endpoint support

**Files**:
- `main.tf` - VNet and basic configuration
- `subnets.tf` - Subnet definitions
- `nsg.tf` - Network Security Group rules
- `private-dns.tf` - Private DNS Zone configuration
- `variables.tf` - Network configuration variables
- `outputs.tf` - Network IDs and subnet information

### 4. Bastion Module (`bastion/`)

**Purpose**: Secure remote access to Azure VMs (work in progress)

**Status**: Module structure created, implementation pending

## Module Structure

Each module follows a standard structure:

```
module-name/
├── main.tf           # Primary resource definitions
├── variables.tf      # Input variables with validation
├── outputs.tf        # Output values for consumption
└── README.md         # Usage documentation
```

## Common Patterns

### Private Endpoint Pattern

All modules requiring private connectivity use this consistent pattern:

```hcl
resource "azurerm_private_endpoint" "resource" {
  count               = var.enable_private_endpoint ? 1 : 0
  name                = "${var.name_prefix}-<resource>-pe"
  location            = var.location
  resource_group_name = var.resource_group_name
  subnet_id           = var.subnet_id

  private_service_connection {
    name                           = "${var.name_prefix}-<resource>-psc"
    private_connection_resource_id = azurerm_<resource>.main.id
    subresource_names              = ["<subresource>"]
    is_manual_connection           = false
  }
}

resource "azurerm_private_dns_zone_group" "resource" {
  count               = var.enable_private_endpoint ? 1 : 0
  name                = "${var.name_prefix}-<resource>-dns-group"
  private_endpoint_id = azurerm_private_endpoint.resource[0].id
  private_dns_zone_ids = [var.private_dns_zone_id]
}
```

### Environment Configuration Pattern

All modules use feature flags for environment-specific behavior:

```hcl
# Staging
enable_private_endpoint = false
enable_admin            = true
soft_delete_days        = 7
enable_purge_protection = false
sku                     = "Basic"

# Production
enable_private_endpoint = true
enable_admin            = false
soft_delete_days        = 90
enable_purge_protection = true
sku                     = "Premium"
```

### Validation Pattern

All modules include input validation:

```hcl
variable "name_prefix" {
  validation {
    condition     = length(var.name_prefix) > 0 && length(var.name_prefix) <= 20
    error_message = "Name prefix must be between 1 and 20 characters."
  }

  validation {
    condition     = can(regex("^[a-z0-9-]+$", var.name_prefix))
    error_message = "Name prefix must contain only lowercase letters, numbers, and hyphens."
  }
}
```

## Environment-Specific Configurations

### Staging Environment Characteristics

**Purpose**: Development, testing, and staging deployments

**Network**: Public access enabled for easier development
**Security**: Reduced retention periods, no purge protection
**Cost**: Optimized for lower costs (Basic SKUs)
**Features**:
- Admin users enabled for local development
- Shorter soft delete retention (7 days)
- No private endpoints
- Basic/Standard SKUs
- Public network access

### Production Environment Characteristics

**Purpose**: Live production workloads

**Network**: Private endpoints with deny-by-default rules
**Security**: Maximum retention, purge protection enabled
**Cost**: Optimized for reliability and performance
**Features**:
- Azure AD authentication only (no admin users)
- Extended soft delete retention (90 days)
- Private endpoints required
- Premium SKUs with zone redundancy
- Public network access disabled

## Integration Examples

### Full Stack Deployment

See `USAGE-EXAMPLES.md` for complete examples including:
- Staging environment with public access
- Production environment with private endpoints
- ACR + AKS integration with RBAC
- Key Vault + Application integration
- Private DNS Zone setup
- RBAC role assignments

## Naming Conventions

All resources follow this naming pattern:

```
{name_prefix}-{resource-type}-{suffix}

Examples:
- nexus-prod-kv          (Key Vault)
- nexusprodacr           (Container Registry, no hyphens)
- nexus-prod-kv-pe       (Private Endpoint)
- nexus-prod-kv-psc      (Private Service Connection)
- nexus-prod-kv-dns-group (DNS Zone Group)
```

## Security Best Practices

### Key Vault
1. Always use RBAC authorization (not access policies)
2. Enable purge protection in production
3. Use private endpoints for production access
4. Grant least-privilege roles (Secrets User, not Administrator)
5. Enable soft delete (cannot be disabled)

### Container Registry
1. Disable admin user in production
2. Use Azure AD authentication
3. Enable zone redundancy for production
4. Use private endpoints in production
5. Grant AcrPull (not AcrPush) to application identities

### Networking
1. Use private endpoints for all PaaS services in production
2. Configure Network Security Groups with least-privilege rules
3. Enable service endpoints where private endpoints not available
4. Use Private DNS Zones for automatic name resolution
5. Implement deny-by-default network policies

## RBAC Roles Reference

### Key Vault Roles
- **Key Vault Administrator**: Full management (use for DevOps only)
- **Key Vault Secrets Officer**: Create/update/delete secrets
- **Key Vault Secrets User**: Read secrets (use for applications)
- **Key Vault Certificates Officer**: Manage certificates
- **Key Vault Crypto Officer**: Manage encryption keys

### Container Registry Roles
- **AcrPull**: Pull images (read-only, use for AKS)
- **AcrPush**: Push images (CI/CD pipelines)
- **AcrDelete**: Delete images (cleanup automation)
- **Owner/Contributor**: Full management

## Cost Optimization

### Staging Environment
- Use Basic SKU for ACR (saves ~$140/month vs Premium)
- Disable private endpoints (saves ~$7/month per endpoint)
- Use shorter retention periods
- Share resources across teams where possible

### Production Environment
- Premium SKU required for private endpoints and zone redundancy
- Consider geo-replication only if truly needed
- Implement image retention policies in ACR
- Use Azure Cost Management for monitoring

## Deployment Workflow

1. **Initialize**: `terraform init`
2. **Validate**: `terraform validate`
3. **Plan**: `terraform plan -out=tfplan`
4. **Review**: `terraform show tfplan`
5. **Apply**: `terraform apply tfplan`
6. **Verify**: `terraform output`

## Troubleshooting

### Common Issues

**Private Endpoint DNS Not Resolving**
- Verify Private DNS Zone is linked to VNet
- Check DNS Zone Group is created
- Test with `nslookup` from within VNet

**ACR Authentication Failures**
- Verify RBAC role assignment (AcrPull)
- Check private endpoint connectivity
- Ensure managed identity is properly configured

**Key Vault Access Denied**
- Verify RBAC role assignment
- Check network ACLs if using private endpoint
- Ensure client is accessing from allowed network

## Future Enhancements

- AKS module with system/user node pools
- PostgreSQL Flexible Server module
- Redis Cache module
- Application Gateway module
- Log Analytics Workspace module
- Azure Monitor module
- Bastion module completion

## Documentation

- `key-vault/README.md` - Detailed Key Vault usage
- `acr/README.md` - Detailed ACR usage
- `USAGE-EXAMPLES.md` - Complete integration examples
- `MODULE-SUMMARY.md` - This file

## Version Requirements

- Terraform >= 1.0
- Azure Provider ~> 3.0
- Azure CLI >= 2.40.0 (for manual operations)

## Support

For issues or questions:
1. Review module README files
2. Check USAGE-EXAMPLES.md for integration patterns
3. Consult Azure documentation for service-specific issues
4. Review Terraform plan output carefully before applying
