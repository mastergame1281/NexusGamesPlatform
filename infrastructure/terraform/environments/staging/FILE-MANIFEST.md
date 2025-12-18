# Staging Environment - File Manifest

Complete list of files created for the NexusGames Platform staging environment.

## Directory Structure

```
staging/
├── Configuration Files
│   ├── backend.tf                    - Remote state backend configuration
│   ├── versions.tf                   - Terraform and provider versions
│   ├── variables.tf                  - Variable definitions
│   ├── main.tf                       - Main infrastructure configuration
│   ├── outputs.tf                    - Output definitions
│   ├── terraform.tfvars              - Variable values (DO NOT COMMIT)
│   ├── terraform.tfvars.example      - Template for tfvars
│   └── .gitignore                    - Git ignore rules
│
├── Documentation
│   ├── README.md                     - Comprehensive documentation
│   ├── QUICK-START.md                - Fast track deployment guide
│   ├── DEPLOYMENT-GUIDE.md           - Step-by-step deployment walkthrough
│   └── FILE-MANIFEST.md              - This file
│
└── Scripts
    ├── stop-staging.sh               - Bash script to stop AKS (Linux/Mac)
    ├── start-staging.sh              - Bash script to start AKS (Linux/Mac)
    ├── stop-staging.ps1              - PowerShell script to stop AKS (Windows)
    └── start-staging.ps1             - PowerShell script to start AKS (Windows)
```

## File Descriptions

### Core Terraform Files

#### backend.tf
- **Purpose**: Configure Azure Storage backend for Terraform state
- **Size**: ~1.6 KB
- **Key Features**:
  - Remote state storage in Azure Blob Storage
  - State locking enabled
  - Setup instructions included

#### versions.tf
- **Purpose**: Define Terraform and provider version constraints
- **Size**: ~2.5 KB
- **Key Features**:
  - Terraform >= 1.6.0
  - Azure providers (azurerm, azuread)
  - Kubernetes provider configuration
  - Provider feature flags for staging

#### variables.tf
- **Purpose**: Define all input variables with validation
- **Size**: ~7.3 KB
- **Key Features**:
  - 30+ variables covering all aspects
  - Input validation rules
  - Default values for staging
  - Documentation for each variable

#### main.tf
- **Purpose**: Main infrastructure configuration
- **Size**: ~15 KB
- **Key Features**:
  - Resource group creation
  - 9 module integrations (networking, AKS, PostgreSQL, etc.)
  - Cost-optimized settings for staging
  - IAM role assignments
  - Key Vault secret storage

#### outputs.tf
- **Purpose**: Export important values after deployment
- **Size**: ~9.3 KB
- **Key Features**:
  - 50+ output values
  - Resource IDs, names, FQDNs
  - Connection strings and credentials
  - Quick reference commands
  - Cost optimization info

#### terraform.tfvars
- **Purpose**: Staging-specific variable values
- **Size**: ~5.6 KB
- **Security**: DO NOT COMMIT - Contains sensitive data
- **Key Features**:
  - Azure subscription/tenant IDs
  - PostgreSQL credentials
  - Network configuration
  - Cost-optimized defaults

#### terraform.tfvars.example
- **Purpose**: Template for terraform.tfvars
- **Size**: ~3.9 KB
- **Key Features**:
  - Example values
  - Safe to commit
  - Detailed comments

#### .gitignore
- **Purpose**: Prevent committing sensitive files
- **Size**: ~0.9 KB
- **Key Features**:
  - Exclude *.tfvars
  - Exclude state files
  - Exclude credentials

### Documentation Files

#### README.md
- **Purpose**: Comprehensive documentation for staging environment
- **Size**: ~16 KB
- **Sections**:
  - Overview and cost optimization
  - Architecture diagram
  - Prerequisites
  - Quick start guide
  - Post-deployment setup
  - Cost management
  - Maintenance procedures
  - Troubleshooting
  - Cleanup instructions

#### QUICK-START.md
- **Purpose**: Fast track deployment in 5 minutes
- **Size**: ~3.8 KB
- **Sections**:
  - 5-step deployment
  - Daily operations (start/stop)
  - Common commands
  - Quick reference table
  - Cost savings guide

#### DEPLOYMENT-GUIDE.md
- **Purpose**: Step-by-step deployment walkthrough
- **Size**: ~14 KB
- **Sections**:
  - 8-phase deployment process
  - Detailed instructions for each step
  - Verification procedures
  - Post-deployment configuration
  - Cost management setup
  - Monitoring setup
  - Troubleshooting common issues
  - Next steps

#### FILE-MANIFEST.md
- **Purpose**: Complete file listing and descriptions
- **Size**: ~4 KB
- **This file**: You are here!

### Start/Stop Scripts

#### stop-staging.sh (Bash)
- **Purpose**: Stop AKS cluster to save costs (Linux/Mac)
- **Size**: ~4.6 KB
- **Features**:
  - Interactive confirmation
  - Azure CLI authentication check
  - Cluster state verification
  - Progress monitoring
  - Cost savings estimate
  - Execution time tracking

#### start-staging.sh (Bash)
- **Purpose**: Start AKS cluster (Linux/Mac)
- **Size**: ~6.3 KB
- **Features**:
  - Interactive confirmation
  - Azure CLI authentication check
  - Cluster state verification
  - Node readiness checking
  - kubectl integration
  - Next steps guidance

#### stop-staging.ps1 (PowerShell)
- **Purpose**: Stop AKS cluster to save costs (Windows)
- **Size**: ~5.1 KB
- **Features**:
  - Same as Bash version
  - Windows-native PowerShell
  - Color-coded output
  - Error handling

#### start-staging.ps1 (PowerShell)
- **Purpose**: Start AKS cluster (Windows)
- **Size**: ~7.2 KB
- **Features**:
  - Same as Bash version
  - Windows-native PowerShell
  - Color-coded output
  - Error handling

## Module Dependencies

This staging environment uses the following Terraform modules:

1. **networking** (../../modules/networking)
   - Creates VNet and subnets
   - Configures NSGs and route tables
   - Sets up network security

2. **monitoring** (../../modules/monitoring)
   - Log Analytics workspace
   - Application Insights
   - Metric alerts
   - Dashboard

3. **aks** (../../modules/aks)
   - AKS cluster with Free tier
   - System and user node pools
   - Azure CNI networking
   - Workload identity

4. **postgresql** (../../modules/postgresql)
   - PostgreSQL Flexible Server
   - Multiple databases
   - Firewall rules
   - Backup configuration

5. **storage** (../../modules/storage)
   - Storage account (Standard_LRS)
   - Blob containers
   - Lifecycle policies
   - Soft delete

6. **acr** (../../modules/acr)
   - Container registry (Basic SKU)
   - Admin access enabled
   - AKS integration

7. **key-vault** (../../modules/key-vault)
   - Key Vault (Standard)
   - Secret storage
   - Soft delete

8. **bastion** (../../modules/bastion)
   - Azure Bastion (optional, disabled by default)
   - Secure VM access

## Total Size

- **Terraform Files**: ~42 KB
- **Documentation**: ~38 KB
- **Scripts**: ~23 KB
- **Total**: ~103 KB

## File Integrity

All files have been created and are ready for use. No manual edits are required except for:

1. **terraform.tfvars** - Add your Azure credentials and settings
2. **alert_email_receivers** - Add your team email addresses

## Version Control

### Files to Commit

✅ All .tf files except terraform.tfvars
✅ terraform.tfvars.example
✅ All .md documentation files
✅ All scripts (.sh, .ps1)
✅ .gitignore

### Files to NOT Commit

❌ terraform.tfvars (contains secrets)
❌ .terraform/ directory
❌ *.tfstate files
❌ *.tfstate.backup files
❌ .terraform.lock.hcl
❌ Any credential files

## Security Notes

1. **Sensitive Files**:
   - terraform.tfvars contains passwords and subscription IDs
   - Never commit this file to version control
   - Use terraform.tfvars.example as a template

2. **Script Permissions**:
   - Bash scripts have execute permissions (chmod +x)
   - PowerShell scripts can be executed with `Set-ExecutionPolicy`

3. **Credentials Storage**:
   - Passwords are stored in Key Vault
   - ACR credentials stored as Kubernetes secrets
   - PostgreSQL credentials stored as environment variables

## Usage

1. **Initial Setup**:
   ```bash
   cp terraform.tfvars.example terraform.tfvars
   # Edit terraform.tfvars with your values
   ```

2. **Deploy**:
   ```bash
   terraform init
   terraform plan
   terraform apply
   ```

3. **Daily Operations**:
   ```bash
   # Windows
   .\scripts\start-staging.ps1
   .\scripts\stop-staging.ps1

   # Linux/Mac
   ./scripts/start-staging.sh
   ./scripts/stop-staging.sh
   ```

## Support

For questions about specific files:
- **Terraform**: Review comments in .tf files
- **Deployment**: See DEPLOYMENT-GUIDE.md
- **Quick Start**: See QUICK-START.md
- **General**: See README.md

## Changelog

### 2024-12-18 - Initial Creation
- Created complete staging environment configuration
- Added cost optimization features
- Implemented start/stop scripts
- Comprehensive documentation

---

**Generated**: 2024-12-18
**Environment**: Staging
**Platform**: NexusGames iGaming Platform
**Infrastructure**: Azure + Terraform + AKS
