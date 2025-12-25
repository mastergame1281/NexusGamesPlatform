# Azure Storage Module - Deployment Checklist

## Pre-Deployment Checklist

### 1. Azure Prerequisites
- [ ] Azure subscription active and accessible
- [ ] Azure CLI installed and authenticated (`az login`)
- [ ] Terraform installed (>= 1.5.0)
- [ ] Resource group created
- [ ] Appropriate permissions (Contributor or Storage Account Contributor)
- [ ] Subscription quota verified (storage accounts per region)

### 2. Naming & Planning
- [ ] Storage account name chosen (globally unique, lowercase, 3-24 chars)
- [ ] Environment determined (dev/staging/prod)
- [ ] Region/location selected
- [ ] Replication type decided (LRS/ZRS/GRS/GZRS)
- [ ] Tags defined for cost tracking

### 3. Network Planning (Production)
- [ ] Virtual Network created (if using private endpoints)
- [ ] Private endpoint subnet created with service endpoint delegation
- [ ] Private DNS Zone created (`privatelink.blob.core.windows.net`)
- [ ] DNS zone linked to VNet
- [ ] Network rules and IP whitelist defined
- [ ] VPN or ExpressRoute configured for on-premises access

### 4. Security Configuration
- [ ] TLS version policy defined (1.2 minimum)
- [ ] Authentication method chosen (Managed Identity vs Keys)
- [ ] RBAC roles identified for applications
- [ ] Encryption requirements documented
- [ ] Compliance requirements reviewed

### 5. Data Management
- [ ] Container requirements identified
- [ ] Versioning needs determined
- [ ] Soft delete retention periods defined
- [ ] Lifecycle policies planned
- [ ] Backup retention periods defined
- [ ] Data classification completed (hot/cool/archive)

## Development Environment Deployment

### Step 1: Configure Variables
```bash
# Copy example configuration
cp examples.tfvars dev.tfvars

# Edit configuration
nano dev.tfvars
```

**Checklist**:
- [ ] `name_prefix` set (max 10 chars)
- [ ] `environment = "dev"`
- [ ] `resource_group_name` set
- [ ] `location` set
- [ ] `account_tier = "Standard"`
- [ ] `replication_type = "LRS"` (cost-effective for dev)
- [ ] Required containers enabled
- [ ] `enable_private_endpoint = false`
- [ ] Tags configured

### Step 2: Initialize Terraform
```bash
terraform init
```

**Checklist**:
- [ ] Providers downloaded successfully
- [ ] Backend configured (if using remote state)
- [ ] No initialization errors

### Step 3: Validate Configuration
```bash
# Run validation script
.\validate.ps1

# Or manually
terraform validate
terraform fmt -check
```

**Checklist**:
- [ ] Syntax validation passed
- [ ] Variable validation passed
- [ ] Format check passed
- [ ] No warnings or errors

### Step 4: Plan Deployment
```bash
terraform plan -var-file="dev.tfvars" -out=dev.tfplan
```

**Checklist**:
- [ ] Plan shows expected resources
- [ ] No unexpected deletions
- [ ] Storage account name is unique
- [ ] Container configuration correct
- [ ] Network rules appropriate for dev
- [ ] Tags present
- [ ] Review output carefully

### Step 5: Apply Configuration
```bash
terraform apply dev.tfplan
```

**Checklist**:
- [ ] Apply completed successfully
- [ ] Storage account created
- [ ] Containers created
- [ ] No errors in output

### Step 6: Validate Deployment
```bash
# Get storage account name
STORAGE_ACCOUNT=$(terraform output -raw storage_account_name)

# List containers
az storage container list \
  --account-name $STORAGE_ACCOUNT \
  --auth-mode login

# Test upload
echo "test" > test.txt
az storage blob upload \
  --account-name $STORAGE_ACCOUNT \
  --container-name assets \
  --name test.txt \
  --file test.txt \
  --auth-mode login

# Test download
az storage blob download \
  --account-name $STORAGE_ACCOUNT \
  --container-name assets \
  --name test.txt \
  --file downloaded.txt \
  --auth-mode login
```

**Checklist**:
- [ ] Storage account accessible
- [ ] Containers exist
- [ ] Upload test successful
- [ ] Download test successful
- [ ] Cleanup test files

## Staging/Production Environment Deployment

### Step 1: Additional Prerequisites
- [ ] Private DNS Zone created and configured
- [ ] Private endpoint subnet created
- [ ] Network security groups configured
- [ ] Service principals or managed identities created
- [ ] RBAC roles assigned
- [ ] Monitoring workspace (Log Analytics) created

### Step 2: Configure Variables
```bash
cp examples.tfvars prod.tfvars
nano prod.tfvars
```

**Production-specific checklist**:
- [ ] `environment = "prod"`
- [ ] `replication_type = "GZRS"` (or "ZRS" minimum)
- [ ] `enable_private_endpoint = true`
- [ ] `private_endpoint_subnet_id` set
- [ ] `private_dns_zone_id` set
- [ ] `public_network_access_enabled = false`
- [ ] `enable_network_rules = true`
- [ ] `allowed_subnet_ids` configured
- [ ] `enable_versioning = true`
- [ ] `infrastructure_encryption_enabled = true`
- [ ] `enable_diagnostic_settings = true`
- [ ] `log_analytics_workspace_id` set
- [ ] Lifecycle policies configured
- [ ] Compliance tags added

### Step 3: Security Review
**Checklist**:
- [ ] No public blob access allowed
- [ ] TLS 1.2+ enforced
- [ ] Infrastructure encryption enabled
- [ ] Private endpoint configured
- [ ] Network rules restrictive
- [ ] Managed identity preferred over keys
- [ ] Diagnostic logging enabled
- [ ] Soft delete enabled
- [ ] Versioning enabled for critical containers

### Step 4: Compliance Review
**Checklist**:
- [ ] Data classification documented
- [ ] Retention periods compliant
- [ ] Geo-redundancy meets DR requirements
- [ ] Audit logging configured
- [ ] Immutability policies considered
- [ ] Data residency requirements met
- [ ] Cost allocation tags present

### Step 5: Plan & Review
```bash
terraform plan -var-file="prod.tfvars" -out=prod.tfplan
```

**Critical review checklist**:
- [ ] Private endpoint will be created
- [ ] Public access will be disabled
- [ ] Network rules are correct
- [ ] Geo-redundancy configured
- [ ] Lifecycle policies appropriate
- [ ] No sensitive data exposed
- [ ] Cost estimates acceptable
- [ ] **Get approval from team lead before applying**

### Step 6: Apply with Change Management
```bash
# Document change
echo "Deploying storage account for NexusGames production" > change_log.txt
date >> change_log.txt

# Apply
terraform apply prod.tfplan

# Document completion
echo "Deployment completed at $(date)" >> change_log.txt
```

**Checklist**:
- [ ] Change ticket created
- [ ] Approval obtained
- [ ] Maintenance window scheduled
- [ ] Apply successful
- [ ] Change ticket updated

### Step 7: Post-Deployment Validation

#### Connectivity Tests
```bash
# From within VNet (e.g., AKS pod or VM)
STORAGE_ACCOUNT=$(terraform output -raw storage_account_name)

# Test DNS resolution
nslookup ${STORAGE_ACCOUNT}.blob.core.windows.net
# Should resolve to private IP (10.x.x.x)

# Test upload
az storage blob upload \
  --account-name $STORAGE_ACCOUNT \
  --container-name assets \
  --name test.txt \
  --file test.txt \
  --auth-mode login
```

**Checklist**:
- [ ] DNS resolves to private IP
- [ ] Upload from VNet successful
- [ ] Public access blocked (test from internet)
- [ ] Network rules effective
- [ ] Managed identity authentication works

#### RBAC Validation
```bash
# Assign test identity
az role assignment create \
  --role "Storage Blob Data Contributor" \
  --assignee <managed-identity-id> \
  --scope /subscriptions/<sub>/resourceGroups/<rg>/providers/Microsoft.Storage/storageAccounts/<account>

# Test access with identity
# (run from pod/app with managed identity)
```

**Checklist**:
- [ ] RBAC roles assigned
- [ ] Applications can authenticate
- [ ] Least privilege principle followed
- [ ] Service accounts documented

#### Monitoring Validation
```bash
# Check diagnostic settings
az monitor diagnostic-settings show \
  --resource /subscriptions/<sub>/resourceGroups/<rg>/providers/Microsoft.Storage/storageAccounts/<account> \
  --name storage-diagnostics
```

**Checklist**:
- [ ] Diagnostic logs flowing to Log Analytics
- [ ] Metrics visible in Azure Monitor
- [ ] Alerts configured
- [ ] Dashboards created
- [ ] Test alert notification

## Special Use Case Deployments

### Terraform State Storage

**Pre-deployment checklist**:
- [ ] Separate resource group created (nexus-tfstate-rg)
- [ ] Lock applied to resource group
- [ ] Backup strategy defined
- [ ] Access restricted to CI/CD

**Configuration checklist**:
- [ ] `create_tfstate_container = true`
- [ ] `enable_versioning = true` (CRITICAL!)
- [ ] `replication_type = "ZRS"` minimum
- [ ] `soft_delete_retention_days >= 30`
- [ ] Network rules for CI/CD IPs
- [ ] Tags: `Critical = "true"`, `Backup = "daily"`

**Post-deployment checklist**:
- [ ] Backend configuration created
- [ ] State migrated (if applicable)
- [ ] CI/CD pipeline updated
- [ ] Access tested from pipeline
- [ ] Manual state manipulation locked down
- [ ] Disaster recovery tested

### Velero Backup Storage

**Pre-deployment checklist**:
- [ ] Velero version compatibility checked
- [ ] AKS cluster identified
- [ ] Network connectivity planned
- [ ] Backup schedule defined

**Configuration checklist**:
- [ ] `create_velero_container = true`
- [ ] `replication_type = "GRS"` for DR
- [ ] `backup_retention_days` set appropriately
- [ ] AKS subnet in `allowed_subnet_ids`
- [ ] Shared access key enabled (Velero requirement)

**Post-deployment checklist**:
- [ ] Velero installed in cluster
- [ ] Backup location configured
- [ ] Test backup created
- [ ] Test restore performed
- [ ] Scheduled backups working
- [ ] Retention policy tested
- [ ] Disaster recovery documented

## Post-Deployment Tasks

### 1. Documentation
- [ ] Update architecture diagrams
- [ ] Document storage account details
- [ ] Record container purposes
- [ ] Document access patterns
- [ ] Update runbooks
- [ ] Create disaster recovery plan

### 2. Access Management
- [ ] Grant application access (RBAC or keys)
- [ ] Configure service principals
- [ ] Set up managed identities
- [ ] Rotate initial access keys
- [ ] Document access procedures
- [ ] Set up key rotation schedule

### 3. Monitoring Setup
- [ ] Create Azure Monitor dashboards
- [ ] Configure alerts:
  - [ ] Storage capacity > 80%
  - [ ] Availability < 99.9%
  - [ ] Unusual access patterns
  - [ ] Failed authentication attempts
- [ ] Set up cost alerts
- [ ] Configure Log Analytics queries
- [ ] Test alert notifications

### 4. Backup & DR
- [ ] Document backup procedures
- [ ] Test restore procedures
- [ ] Validate geo-replication
- [ ] Document failover process
- [ ] Test disaster recovery
- [ ] Schedule regular DR drills

### 5. Cost Optimization
- [ ] Review lifecycle policies
- [ ] Analyze access patterns
- [ ] Optimize tier allocation
- [ ] Set up cost budgets
- [ ] Review monthly costs
- [ ] Identify optimization opportunities

### 6. Compliance
- [ ] Verify retention policies
- [ ] Audit access logs
- [ ] Review security configurations
- [ ] Document compliance mappings
- [ ] Schedule compliance reviews
- [ ] Implement immutability if required

## Ongoing Operations Checklist

### Daily
- [ ] Check monitoring dashboards
- [ ] Review any alerts
- [ ] Verify backups completed

### Weekly
- [ ] Review access logs
- [ ] Check cost trends
- [ ] Verify lifecycle policies executing

### Monthly
- [ ] Review RBAC assignments
- [ ] Audit container usage
- [ ] Analyze costs and optimize
- [ ] Review and rotate keys
- [ ] Check soft-deleted items
- [ ] Update documentation

### Quarterly
- [ ] Security review
- [ ] Disaster recovery test
- [ ] Compliance audit
- [ ] Capacity planning
- [ ] Cost optimization review
- [ ] Update procedures

## Troubleshooting Checklist

### Storage Account Not Accessible
- [ ] Check network rules
- [ ] Verify firewall configuration
- [ ] Confirm private endpoint connectivity
- [ ] Check DNS resolution
- [ ] Verify authentication credentials
- [ ] Review RBAC assignments
- [ ] Check service health

### High Costs
- [ ] Review storage capacity by tier
- [ ] Analyze transaction counts
- [ ] Check lifecycle policies
- [ ] Review access patterns
- [ ] Identify orphaned resources
- [ ] Optimize tier allocation

### Private Endpoint Issues
- [ ] Verify subnet configuration
- [ ] Check Private DNS Zone
- [ ] Confirm VNet link
- [ ] Test DNS resolution
- [ ] Review NSG rules
- [ ] Check route tables

### Backup/Restore Issues
- [ ] Verify Velero configuration
- [ ] Check storage account access
- [ ] Review network connectivity
- [ ] Validate credentials
- [ ] Check retention policies
- [ ] Review logs

## Decommissioning Checklist

### Pre-Decommissioning
- [ ] Verify storage account is no longer needed
- [ ] Identify all dependent applications
- [ ] Export critical data
- [ ] Document data retention requirements
- [ ] Get approval for deletion

### Data Migration
- [ ] Identify data to preserve
- [ ] Copy to new location
- [ ] Verify data integrity
- [ ] Update application configurations
- [ ] Test applications with new storage

### Cleanup
- [ ] Remove RBAC assignments
- [ ] Delete private endpoints
- [ ] Remove network rules
- [ ] Delete diagnostic settings
- [ ] Soft delete storage account
- [ ] Update documentation
- [ ] Remove from Terraform state
- [ ] Delete resource group (if dedicated)

### Post-Decommissioning
- [ ] Verify applications not impacted
- [ ] Confirm no orphaned dependencies
- [ ] Update architecture diagrams
- [ ] Archive documentation
- [ ] Verify cost reduction

## Sign-Off

### Development Deployment
- [ ] Developer: _______________  Date: _________
- [ ] Tech Lead: _______________  Date: _________

### Production Deployment
- [ ] Developer: _______________  Date: _________
- [ ] Security Review: __________  Date: _________
- [ ] Compliance Review: ________  Date: _________
- [ ] Tech Lead: _______________  Date: _________
- [ ] Operations: ______________  Date: _________

---

**Version**: 1.0.0
**Last Updated**: 2025-12-18
**Next Review**: Quarterly or on significant changes
