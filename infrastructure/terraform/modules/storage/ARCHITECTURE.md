# Azure Storage Module - Architecture

## Module Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       Azure Storage Account Module                           │
│                                                                               │
│  Input Variables (variables.tf)                                              │
│  ├── Naming & Location                                                       │
│  ├── Storage Configuration (tier, replication, access tier)                 │
│  ├── Security Settings (TLS, encryption, network rules)                     │
│  ├── Blob Properties (versioning, soft delete, CORS)                        │
│  ├── Container Flags (tfstate, velero, assets, audit, db backups)          │
│  ├── Lifecycle Policies (retention, tiering)                                │
│  ├── Private Endpoint Configuration                                          │
│  └── Monitoring Settings                                                     │
│                                                                               │
│  ┌─────────────────────────────────────────────────────────────────┐        │
│  │                      main.tf                                     │        │
│  │                                                                   │        │
│  │  ┌─────────────────────────────────────────────────────┐        │        │
│  │  │   azurerm_storage_account.main                      │        │        │
│  │  │                                                       │        │        │
│  │  │  • Account Tier: Standard/Premium                    │        │        │
│  │  │  • Replication: LRS/ZRS/GRS/GZRS                    │        │        │
│  │  │  • Security: TLS 1.2+, encryption                    │        │        │
│  │  │  • Blob Properties: versioning, soft delete          │        │        │
│  │  │  • Network Rules: subnet/IP restrictions             │        │        │
│  │  │  • Identity: System/User Assigned                    │        │        │
│  │  └─────────────────────────────────────────────────────┘        │        │
│  │                           │                                       │        │
│  │                           ├──► Container: tfstate (optional)     │        │
│  │                           ├──► Container: velero (optional)      │        │
│  │                           ├──► Container: assets (optional)      │        │
│  │                           ├──► Container: audit-logs (optional)  │        │
│  │                           ├──► Container: db-backups (optional)  │        │
│  │                           └──► Container: custom (dynamic)       │        │
│  │                                                                   │        │
│  │  ┌─────────────────────────────────────────────────────┐        │        │
│  │  │   azurerm_monitor_diagnostic_setting               │        │        │
│  │  │   • Storage Account Diagnostics                     │        │        │
│  │  │   • Blob Service Diagnostics                        │        │        │
│  │  │   • Log Analytics Integration                        │        │        │
│  │  └─────────────────────────────────────────────────────┘        │        │
│  └─────────────────────────────────────────────────────────────────┘        │
│                                                                               │
│  ┌─────────────────────────────────────────────────────────────────┐        │
│  │                    lifecycle.tf                                  │        │
│  │                                                                   │        │
│  │  ┌─────────────────────────────────────────────────────┐        │        │
│  │  │   azurerm_storage_management_policy                │        │        │
│  │  │                                                       │        │        │
│  │  │  Rules:                                              │        │        │
│  │  │  ┌─────────────────────────────────────────┐        │        │        │
│  │  │  │ Audit Logs                               │        │        │        │
│  │  │  │  • 30d → Cool                            │        │        │        │
│  │  │  │  • 90d → Archive                         │        │        │        │
│  │  │  │  • 365d → Delete                         │        │        │        │
│  │  │  └─────────────────────────────────────────┘        │        │        │
│  │  │  ┌─────────────────────────────────────────┐        │        │        │
│  │  │  │ Velero Backups                          │        │        │        │
│  │  │  │  • Configurable days → Delete            │        │        │        │
│  │  │  └─────────────────────────────────────────┘        │        │        │
│  │  │  ┌─────────────────────────────────────────┐        │        │        │
│  │  │  │ Database Backups                        │        │        │        │
│  │  │  │  • 7d → Cool                            │        │        │        │
│  │  │  │  • 30d → Archive                         │        │        │        │
│  │  │  │  • 90d → Delete                          │        │        │        │
│  │  │  └─────────────────────────────────────────┘        │        │        │
│  │  │  ┌─────────────────────────────────────────┐        │        │        │
│  │  │  │ Terraform State Versions                │        │        │        │
│  │  │  │  • 90d → Delete old versions             │        │        │        │
│  │  │  └─────────────────────────────────────────┘        │        │        │
│  │  └─────────────────────────────────────────────────────┘        │        │
│  │                                                                   │        │
│  │  ┌─────────────────────────────────────────────────────┐        │        │
│  │  │   azurerm_storage_blob_inventory_policy            │        │        │
│  │  │   • Weekly inventory for compliance                 │        │        │
│  │  │   • Blob metadata and properties                    │        │        │
│  │  └─────────────────────────────────────────────────────┘        │        │
│  └─────────────────────────────────────────────────────────────────┘        │
│                                                                               │
│  ┌─────────────────────────────────────────────────────────────────┐        │
│  │                     private.tf                                   │        │
│  │                                                                   │        │
│  │  ┌─────────────────────────────────────────────────────┐        │        │
│  │  │   azurerm_private_endpoint.storage_blob            │        │        │
│  │  │                                                       │        │        │
│  │  │  • Subnet Integration                               │        │        │
│  │  │  • Private Service Connection                        │        │        │
│  │  │  • Private DNS Zone Group                           │        │        │
│  │  │  • Subresource: blob                                │        │        │
│  │  └─────────────────────────────────────────────────────┘        │        │
│  │                           │                                       │        │
│  │                           └──► Private DNS Zone                  │        │
│  │                                 privatelink.blob.core.windows.net│        │
│  └─────────────────────────────────────────────────────────────────┘        │
│                                                                               │
│  Outputs (outputs.tf)                                                        │
│  ├── Storage Account Info (id, name, endpoints)                             │
│  ├── Access Credentials (sensitive)                                          │
│  ├── Container Details (ids, names)                                          │
│  ├── Managed Identity (principal_id, tenant_id)                             │
│  ├── Private Endpoint Info                                                   │
│  ├── Velero Configuration                                                    │
│  └── Terraform Backend Configuration                                         │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Network Architecture

### Public Access (Development)
```
┌─────────────┐
│   Internet  │
└──────┬──────┘
       │ HTTPS (TLS 1.2+)
       │ Optional IP Whitelist
       │
┌──────▼────────────────────────┐
│  Storage Account              │
│  • Public Endpoint            │
│  • Network Rules (optional)   │
│  ├── Container: velero        │
│  ├── Container: assets        │
│  └── Container: audit-logs    │
└───────────────────────────────┘
```

### Private Endpoint (Production)
```
┌─────────────────────────────────────────────────────────┐
│  Azure Virtual Network (VNet)                           │
│                                                          │
│  ┌────────────────┐         ┌─────────────────────┐    │
│  │  AKS Cluster   │         │  App Services       │    │
│  │  10.0.1.0/24   │         │  10.0.2.0/24        │    │
│  └────────┬───────┘         └──────────┬──────────┘    │
│           │                             │               │
│           │  Private IP: 10.0.3.10      │               │
│           │                             │               │
│  ┌────────▼─────────────────────────────▼──────────┐   │
│  │  Private Endpoint Subnet                        │   │
│  │  10.0.3.0/24                                    │   │
│  │  ┌──────────────────────────────────────┐      │   │
│  │  │  Private Endpoint                    │      │   │
│  │  │  • No public access                  │      │   │
│  │  │  • Private DNS resolution            │      │   │
│  │  └──────────────┬───────────────────────┘      │   │
│  └─────────────────┼──────────────────────────────┘   │
└────────────────────┼──────────────────────────────────┘
                     │ Private Link
                     │
              ┌──────▼──────────────────┐
              │  Storage Account        │
              │  • Private Only         │
              │  • No Internet Access   │
              │  ├── velero             │
              │  ├── assets             │
              │  └── audit-logs         │
              └─────────────────────────┘

┌──────────────────────────────────────────┐
│  Private DNS Zone                        │
│  privatelink.blob.core.windows.net       │
│  • Linked to VNet                        │
│  • Auto-registration                     │
│  • nexusprodsa → 10.0.3.10              │
└──────────────────────────────────────────┘
```

## Data Flow

### Write Operation
```
Application
    │
    │ 1. Authenticate (Managed Identity or Key)
    ├──► Azure AD (if using Managed Identity)
    │
    │ 2. Write blob data
    ▼
Storage Account
    │
    ├──► Replication (LRS/ZRS/GRS/GZRS)
    │    └──► Secondary Region (if GRS/GZRS)
    │
    ├──► Versioning (if enabled)
    │    └──► Create new version
    │
    ├──► Encryption (at rest)
    │    └──► AES-256
    │
    └──► Logging
         └──► Log Analytics Workspace
```

### Read Operation
```
Application
    │
    │ 1. Authenticate
    ├──► Azure AD or Access Key
    │
    │ 2. Request blob
    ▼
Storage Account
    │
    ├──► Check Access Tier
    │    ├──► Hot: Immediate access
    │    ├──► Cool: Small delay
    │    └──► Archive: Rehydrate (hours)
    │
    ├──► Return data
    │
    └──► Log access
         └──► Last Access Time Updated
```

### Lifecycle Management Flow
```
Blob Created (Hot Tier)
    │
    ├──► Day 1-29: Hot Tier
    │    • Fast access
    │    • Higher cost
    │
    ├──► Day 30: Move to Cool Tier
    │    • Slower access
    │    • 50% lower storage cost
    │    • Higher access cost
    │
    ├──► Day 90: Move to Archive Tier
    │    • Very slow access (hours)
    │    • 80% lower storage cost
    │    • High rehydration cost
    │
    └──► Day 365: Delete
         • Permanent deletion
         • Cost = $0
```

## Container Use Cases

### Terraform State (tfstate)
```
┌─────────────────────────────────────────┐
│  Container: tfstate                     │
│                                         │
│  Purpose: Terraform state storage      │
│                                         │
│  Configuration:                         │
│  • Versioning: ENABLED (critical!)     │
│  • Soft Delete: 30 days                │
│  • Replication: ZRS minimum            │
│  • Network Rules: CI/CD IPs only       │
│  • Lifecycle: Delete versions > 90d    │
│                                         │
│  Files:                                 │
│  ├── prod.terraform.tfstate             │
│  ├── staging.terraform.tfstate          │
│  └── dev.terraform.tfstate              │
└─────────────────────────────────────────┘
```

### Velero Backups (velero)
```
┌─────────────────────────────────────────┐
│  Container: velero                      │
│                                         │
│  Purpose: Kubernetes cluster backups   │
│                                         │
│  Configuration:                         │
│  • Versioning: Disabled                │
│  • Soft Delete: 7 days                 │
│  • Replication: GRS (DR)               │
│  • Network Rules: AKS subnet only      │
│  • Lifecycle: Delete after 30 days     │
│                                         │
│  Structure:                             │
│  ├── backups/                           │
│  │   ├── daily-20251218.tar.gz         │
│  │   └── daily-20251217.tar.gz         │
│  ├── restic/                            │
│  └── metadata/                          │
└─────────────────────────────────────────┘
```

### Application Assets (assets)
```
┌─────────────────────────────────────────┐
│  Container: assets                      │
│                                         │
│  Purpose: Static assets, images, docs  │
│                                         │
│  Configuration:                         │
│  • Versioning: Enabled                 │
│  • Soft Delete: 30 days                │
│  • Replication: ZRS                    │
│  • Access: SAS tokens or Managed ID    │
│  • CORS: Enabled for web access        │
│  • Lifecycle: None (persistent)        │
│                                         │
│  Structure:                             │
│  ├── images/                            │
│  │   ├── game-icons/                   │
│  │   └── user-avatars/                 │
│  ├── documents/                         │
│  └── videos/                            │
└─────────────────────────────────────────┘
```

### Audit Logs (audit-logs)
```
┌─────────────────────────────────────────┐
│  Container: audit-logs                  │
│                                         │
│  Purpose: Compliance and audit trails  │
│                                         │
│  Configuration:                         │
│  • Versioning: Enabled                 │
│  • Soft Delete: 30 days                │
│  • Replication: GZRS (compliance)      │
│  • Lifecycle:                           │
│    - 30d → Cool                        │
│    - 90d → Archive                     │
│    - 365d → Delete                     │
│  • Immutability: Consider WORM         │
│                                         │
│  Structure:                             │
│  ├── 2025/12/18/                        │
│  │   ├── application.log               │
│  │   ├── access.log                    │
│  │   └── security.log                  │
│  └── 2025/12/17/                        │
└─────────────────────────────────────────┘
```

### Database Backups (database-backups)
```
┌─────────────────────────────────────────┐
│  Container: database-backups            │
│                                         │
│  Purpose: Database dumps and backups   │
│                                         │
│  Configuration:                         │
│  • Versioning: Enabled                 │
│  • Soft Delete: 7 days                 │
│  • Replication: GRS (DR)               │
│  • Lifecycle:                           │
│    - 7d → Cool                         │
│    - 30d → Archive                     │
│    - 90d → Delete                      │
│                                         │
│  Structure:                             │
│  ├── postgres/                          │
│  │   ├── daily/                         │
│  │   ├── weekly/                        │
│  │   └── monthly/                       │
│  └── redis/                             │
│      └── snapshots/                     │
└─────────────────────────────────────────┘
```

## Security Layers

```
┌───────────────────────────────────────────────────────────────┐
│  Layer 1: Network Security                                     │
│  ├── Private Endpoint (no internet exposure)                  │
│  ├── Network Rules (subnet/IP restrictions)                   │
│  ├── Azure Services Bypass                                    │
│  └── Firewall Rules                                           │
└───────────────────────────────────────────────────────────────┘
                          │
┌───────────────────────────────────────────────────────────────┐
│  Layer 2: Authentication                                       │
│  ├── Azure AD (Managed Identity preferred)                    │
│  ├── Shared Access Signatures (SAS tokens)                    │
│  └── Access Keys (legacy, avoid)                              │
└───────────────────────────────────────────────────────────────┘
                          │
┌───────────────────────────────────────────────────────────────┐
│  Layer 3: Authorization                                        │
│  ├── RBAC (Role-Based Access Control)                         │
│  │   ├── Storage Blob Data Owner                              │
│  │   ├── Storage Blob Data Contributor                        │
│  │   └── Storage Blob Data Reader                             │
│  └── Container-level ACLs                                     │
└───────────────────────────────────────────────────────────────┘
                          │
┌───────────────────────────────────────────────────────────────┐
│  Layer 4: Data Protection                                      │
│  ├── Encryption at Rest (AES-256)                             │
│  ├── Infrastructure Encryption (double encryption)            │
│  ├── Encryption in Transit (TLS 1.2+)                         │
│  └── Customer Managed Keys (optional)                         │
└───────────────────────────────────────────────────────────────┘
                          │
┌───────────────────────────────────────────────────────────────┐
│  Layer 5: Data Resilience                                      │
│  ├── Soft Delete (7-365 days)                                 │
│  ├── Versioning (point-in-time recovery)                      │
│  ├── Geo-Replication (disaster recovery)                      │
│  └── Immutability (WORM policies)                             │
└───────────────────────────────────────────────────────────────┘
                          │
┌───────────────────────────────────────────────────────────────┐
│  Layer 6: Monitoring & Compliance                              │
│  ├── Diagnostic Logs                                          │
│  ├── Metrics & Alerts                                         │
│  ├── Blob Inventory                                           │
│  └── Audit Trails                                             │
└───────────────────────────────────────────────────────────────┘
```

## Cost Optimization Strategy

```
┌─────────────────────────────────────────────────────────┐
│  Data Classification                                     │
│                                                           │
│  ┌─────────────┐  ┌─────────────┐  ┌────────────────┐  │
│  │ Hot Data    │  │ Warm Data   │  │ Cold Data      │  │
│  │ < 30 days   │  │ 30-90 days  │  │ > 90 days      │  │
│  │ Daily       │  │ Weekly      │  │ Monthly        │  │
│  │ access      │  │ access      │  │ access         │  │
│  └─────┬───────┘  └─────┬───────┘  └────────┬───────┘  │
└────────┼────────────────┼────────────────────┼──────────┘
         │                │                    │
         │                │                    │
┌────────▼────────┐ ┌─────▼─────────┐ ┌───────▼─────────┐
│  Hot Tier       │ │  Cool Tier    │ │  Archive Tier   │
│  $0.018/GB     │ │  $0.010/GB    │ │  $0.002/GB     │
│  $0.00/10k ops │ │  $0.01/10k    │ │  Rehydrate     │
│                 │ │  operations   │ │  required      │
│  Use Case:      │ │  Use Case:    │ │  Use Case:     │
│  • Assets       │ │  • Backups    │ │  • Archives    │
│  • Active logs  │ │  • Old logs   │ │  • Compliance  │
│  • State files  │ │  • Snapshots  │ │  • Long-term   │
└─────────────────┘ └───────────────┘ └─────────────────┘

Lifecycle Policy automatically moves data through tiers
        Cost Savings: 40-80% over keeping all data Hot
```

## Disaster Recovery Architecture

### Geo-Redundant Storage (GRS/GZRS)
```
┌──────────────────────────────────────────────────────────────┐
│  Primary Region (East US)                                     │
│  ┌────────────────────────────────────────────────────┐      │
│  │  Storage Account (Read/Write)                      │      │
│  │  ├── Zone 1                                        │      │
│  │  ├── Zone 2                                        │      │
│  │  └── Zone 3                                        │      │
│  └────────────────┬───────────────────────────────────┘      │
└───────────────────┼──────────────────────────────────────────┘
                    │
                    │ Async Replication (15 min RPO)
                    │
┌───────────────────▼──────────────────────────────────────────┐
│  Secondary Region (West US)                                   │
│  ┌────────────────────────────────────────────────────┐      │
│  │  Storage Account (Read-Only)                       │      │
│  │  ├── Zone 1                                        │      │
│  │  ├── Zone 2                                        │      │
│  │  └── Zone 3                                        │      │
│  │                                                     │      │
│  │  Failover: Manual or Automatic (preview)           │      │
│  └─────────────────────────────────────────────────────┘      │
└──────────────────────────────────────────────────────────────┘

RPO (Recovery Point Objective): ~15 minutes
RTO (Recovery Time Objective): Manual failover ~1 hour
                                Auto failover: ~15 minutes (preview)
```

## Integration Points

```
┌─────────────────────────────────────────────────────────────┐
│  Storage Account                                             │
│                                                               │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────┐        │
│  │  tfstate    │  │  velero     │  │  assets      │        │
│  └──────┬──────┘  └──────┬──────┘  └──────┬───────┘        │
└─────────┼─────────────────┼─────────────────┼───────────────┘
          │                 │                 │
          │                 │                 │
    ┌─────▼──────┐    ┌────▼─────┐    ┌─────▼─────┐
    │ Terraform  │    │   AKS    │    │   Apps    │
    │  CI/CD     │    │  Cluster │    │  Services │
    └────────────┘    │          │    └───────────┘
                      │ ┌──────┐ │
                      │ │Velero│ │
                      │ └──────┘ │
                      └──────────┘
          │
          │ Diagnostics
          │
    ┌─────▼──────────────┐
    │  Log Analytics     │
    │  Workspace         │
    │  • Storage Logs    │
    │  • Metrics         │
    │  • Alerts          │
    └────────────────────┘
```

## Module Dependency Graph

```
versions.tf
    │
    └──► Terraform >= 1.5.0
         AzureRM Provider ~> 3.0

variables.tf
    │
    ├──► Name & Location
    ├──► Storage Config
    ├──► Security Settings
    ├──► Network Config
    └──► Lifecycle Config
         │
         └──► main.tf
              ├──► azurerm_storage_account
              ├──► azurerm_storage_container (x5)
              ├──► azurerm_monitor_diagnostic_setting
              └──► Locals
                   │
                   ├──► lifecycle.tf
                   │    ├──► azurerm_storage_management_policy
                   │    └──► azurerm_storage_blob_inventory_policy
                   │
                   ├──► private.tf
                   │    └──► azurerm_private_endpoint
                   │
                   └──► outputs.tf
                        ├──► Account Info
                        ├──► Credentials (sensitive)
                        ├──► Container Details
                        └──► Integration Configs
```

## Deployment Workflow

```
1. Variables Validation
   ├──► Name prefix (lowercase, max 10 chars)
   ├──► Environment (dev/staging/prod)
   ├──► Replication type
   └──► Retention policies

2. Resource Creation
   ├──► Resource Group (pre-existing)
   ├──► Storage Account
   │    ├──► Security settings
   │    ├──► Blob properties
   │    └──► Network rules
   ├──► Containers
   │    ├──► tfstate (optional)
   │    ├──► velero (optional)
   │    ├──► assets (optional)
   │    ├──► audit-logs (optional)
   │    └──► database-backups (optional)
   └──► Supporting Resources
        ├──► Lifecycle policies
        ├──► Private endpoint (optional)
        └──► Diagnostic settings (optional)

3. Configuration
   ├──► RBAC assignments
   ├──► DNS configuration
   └──► Application integration

4. Validation
   ├──► Connectivity tests
   ├──► Access tests
   └──► Monitoring validation
```

---

This architecture provides:
- **Resilience**: Multiple redundancy options (LRS/ZRS/GRS/GZRS)
- **Security**: Defense in depth with multiple security layers
- **Cost Optimization**: Automated lifecycle management
- **Compliance**: Audit trails and data retention
- **Scalability**: Supports multiple use cases and containers
- **Integration**: Works with AKS, Terraform, applications
