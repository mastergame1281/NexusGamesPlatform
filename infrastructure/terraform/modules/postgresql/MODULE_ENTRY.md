# PostgreSQL Module Entry for MODULE-SUMMARY.md

Add this section after the Networking module and before the Bastion module:

---

### 4. PostgreSQL Flexible Server Module (`postgresql/`)

**Purpose**: Managed PostgreSQL database service for microservices

**Key Features**:
- Azure PostgreSQL Flexible Server (not deprecated Single Server)
- Zone-redundant high availability with automatic failover (99.99% SLA)
- Geo-redundant backups for disaster recovery
- Private endpoint support for secure database access
- Multiple database creation for microservices architecture
- Performance tuning (shared_buffers, work_mem, max_connections)
- Configurable maintenance windows
- Optional Log Analytics integration

**Files**:
- `main.tf` - PostgreSQL Flexible Server with HA and diagnostic configuration
- `variables.tf` - Input variables with extensive validation (28 variables)
- `outputs.tf` - Connection strings, server information, Kubernetes secret data (32 outputs)
- `versions.tf` - Terraform and provider version requirements
- `README.md` - Comprehensive documentation with SKU comparison and usage examples
- `QUICK_START.md` - Quick reference guide for common configurations
- `.terraform-docs.yml` - Terraform-docs configuration

**Production Features**:
- GP_Standard_D2s_v3 SKU (2 vCPU, 8 GB RAM, ~$150/month)
- Zone-redundant HA (RTO < 120 seconds, RPO = 0)
- 35 days backup retention with geo-redundancy
- Private endpoint on database subnet (Microsoft.DBforPostgreSQL/flexibleServers delegation)
- Private DNS zone integration (privatelink.postgres.database.azure.com)
- Azure AD authentication enabled
- Performance tuning with optimized parameters
- Log Analytics workspace integration
- Azure Monitor metric alerts (CPU, storage, connections)

**Staging Features**:
- B_Standard_B1ms SKU (1 vCPU, 2 GB RAM, ~$12/month)
- No high availability (single instance)
- 7 days backup retention, local backups only
- Public network access with firewall rules
- Password authentication only
- No performance tuning (default parameters)
- Optional auto-shutdown schedule for 50% cost savings

**Example Usage**:
- `examples/production.tf` - Full production deployment with HA, monitoring, and alerts
- `examples/staging.tf` - Cost-optimized staging with auto-shutdown automation
- `examples/development.tf` - Minimal development configuration
- `examples/tests.tftest.hcl` - Terraform test suite with validation tests

**SKU Options**:
- **Burstable**: B_Standard_B1ms ($12/mo), B_Standard_B2s ($35/mo)
- **General Purpose**: GP_Standard_D2s_v3 ($150/mo), GP_Standard_D4s_v3 ($300/mo)
- **Memory Optimized**: MO_Standard_E2s_v3 (high performance workloads)

**Storage Configuration**:
- Size: 32 GB - 16 TB (32768 - 16777216 MB)
- Tiers: P4 (120 IOPS) to P80 (20,000 IOPS)
- Auto-grow enabled by default

**Networking Requirements**:
- Production: Delegated subnet (database-subnet) + Private DNS Zone
- Staging: Public access + Firewall rules
- SSL/TLS required for all connections (sslmode=require)

---

This module integrates with the Networking module for private endpoint support.
