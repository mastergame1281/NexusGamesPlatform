# Linode Infrastructure - Terraform

Terraform configuration for NexusGames Platform production environment on Linode.

## Prerequisites

- [Terraform](https://terraform.io) >= 1.6.0
- [Linode Account](https://cloud.linode.com)
- [Terraform Cloud Account](https://app.terraform.io)
- Linode API Token

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Linode Cloud (ap-south)                       │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                   LKE Cluster                             │   │
│  │  ┌─────────┐  ┌─────────┐  ┌─────────┐                   │   │
│  │  │ Node 1  │  │ Node 2  │  │ Node 3  │  (Dedicated 8GB)  │   │
│  │  └─────────┘  └─────────┘  └─────────┘                   │   │
│  └──────────────────────────────────────────────────────────┘   │
│                              │                                   │
│                              ▼                                   │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              Managed PostgreSQL (HA)                      │   │
│  │         ┌─────────┐    ┌─────────┐                       │   │
│  │         │ Primary │    │ Standby │   (Dedicated 4GB)     │   │
│  │         └─────────┘    └─────────┘                       │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                   Object Storage                          │   │
│  │         ┌─────────────┐    ┌─────────────┐               │   │
│  │         │   Backups   │    │   Assets    │               │   │
│  │         └─────────────┘    └─────────────┘               │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## Resources Created

| Resource | Type | Monthly Cost |
|----------|------|--------------|
| LKE Cluster | 3x Dedicated 8GB | $216 |
| PostgreSQL | HA 2x Dedicated 4GB | $143 |
| Object Storage | ~100GB | ~$20 |
| NodeBalancer | Standard | $10 |
| **Total** | | **~$389** |

## Terraform Cloud Setup

This configuration uses Terraform Cloud for:
- Remote state management
- VCS-driven workflow
- Manual approval for applies

### Workspace Configuration

| Setting | Value |
|---------|-------|
| Workspace | `nexusgames-linode-prod` |
| VCS Branch | `prod` |
| Working Directory | `infrastructure/terraform/linode` |
| Auto-apply | Disabled |

### Required Variables

Set these in Terraform Cloud workspace:

**Environment Variables:**
| Variable | Description | Sensitive |
|----------|-------------|-----------|
| `LINODE_TOKEN` | Linode API token | Yes |

**Terraform Variables:**
| Variable | Description | Default |
|----------|-------------|---------|
| `environment` | Environment name | `production` |
| `region` | Linode region | `ap-south` |
| `lke_node_count` | Number of LKE nodes | `3` |
| `db_node_count` | Number of DB nodes | `2` |

## Local Development

For testing locally (not recommended for production):

```bash
# Export Linode token
export LINODE_TOKEN="your-token-here"

# Initialize (comment out cloud block in versions.tf)
terraform init

# Plan
terraform plan -var-file=production.tfvars

# Apply
terraform apply -var-file=production.tfvars
```

## Post-Provisioning

After Terraform applies successfully:

1. **Get kubeconfig:**
   ```bash
   ./scripts/setup-kubeconfig.sh
   ```

2. **Verify cluster:**
   ```bash
   kubectl get nodes
   kubectl get pods -A
   ```

3. **Get database credentials:**
   ```bash
   terraform output -raw database_connection_string
   ```

4. **Get object storage keys:**
   ```bash
   terraform output -raw object_storage_access_key
   terraform output -raw object_storage_secret_key
   ```

## Outputs

| Output | Description |
|--------|-------------|
| `lke_cluster_id` | LKE cluster ID |
| `lke_kubeconfig` | Base64 encoded kubeconfig |
| `database_host` | PostgreSQL primary host |
| `database_connection_string` | Full connection string |
| `object_storage_endpoint` | S3-compatible endpoint |

## Module Structure

```
linode/
├── main.tf              # Root module
├── variables.tf         # Input variables
├── outputs.tf           # Outputs
├── providers.tf         # Provider config
├── versions.tf          # Terraform & provider versions
├── production.tfvars    # Production values
├── README.md            # This file
├── modules/
│   ├── lke/             # LKE cluster module
│   ├── database/        # Managed PostgreSQL module
│   ├── object-storage/  # Object storage module
│   └── firewall/        # Cloud firewall module
└── scripts/
    └── setup-kubeconfig.sh
```

## Security Notes

- Database allows connections only from specified IPs
- Cloud Firewall restricts inbound traffic
- SSH access requires explicit IP allowlisting
- All secrets managed via Terraform Cloud (sensitive)

## Support

For issues, contact the Platform Engineering team.
