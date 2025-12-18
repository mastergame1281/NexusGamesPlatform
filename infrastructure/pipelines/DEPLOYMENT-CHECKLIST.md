# Azure DevOps Pipeline Deployment Checklist

Use this checklist to ensure successful pipeline setup and first deployment.

## Pre-Deployment Checklist

### Azure Infrastructure ✓

- [ ] **Azure Subscription**
  - [ ] Active subscription with billing configured
  - [ ] Sufficient quota for AKS nodes
  - [ ] Resource providers registered (Microsoft.ContainerService, Microsoft.ContainerRegistry)

- [ ] **Resource Groups Created**
  - [ ] Staging resource group: `nexusgames-staging-rg`
  - [ ] Production resource group: `nexusgames-prod-rg`
  - [ ] Terraform state resource group: `nexusgames-terraform-rg`

- [ ] **AKS Clusters Provisioned**
  - [ ] Staging cluster running and accessible
  - [ ] Production cluster running and accessible
  - [ ] Clusters have adequate node pools
  - [ ] Network policies enabled
  - [ ] Azure CNI or kubenet configured

- [ ] **Azure Container Registry**
  - [ ] ACR created and accessible
  - [ ] Admin user enabled (for service principal access)
  - [ ] Attached to AKS clusters
  - [ ] Sufficient storage quota

- [ ] **Storage Account (Terraform State)**
  - [ ] Storage account created
  - [ ] Container `tfstate` created
  - [ ] Access keys available
  - [ ] Encryption enabled

### Azure DevOps Setup ✓

- [ ] **Project Created**
  - [ ] Project name: `NexusGames`
  - [ ] Version control: Git
  - [ ] Work item process: Agile/Scrum

- [ ] **Repository Configured**
  - [ ] Code repository cloned/imported
  - [ ] Branch policies on main/staging
  - [ ] Protected branches configured

- [ ] **Service Connections**
  - [ ] `nexusgames-azure-connection` (Azure RM)
  - [ ] `nexusgames-acr-connection` (ACR)
  - [ ] `nexusgames-aks-connection` (Kubernetes)
  - [ ] `nexusgames-sonarqube` (Optional)
  - [ ] `nexusgames-snyk` (Optional)
  - [ ] All connections granted pipeline access

- [ ] **Variable Groups**
  - [ ] `nexusgames-common` created with values
  - [ ] `nexusgames-staging-secrets` created with secrets
  - [ ] `nexusgames-prod-secrets` created with secrets
  - [ ] Secrets marked as protected
  - [ ] Variable groups linked to pipeline

- [ ] **Environments**
  - [ ] `nexusgames-staging` (no approval)
  - [ ] `nexusgames-production` (2 approvers, 72h timeout)
  - [ ] `nexusgames-production-rollback` (1 approver, 1h timeout)
  - [ ] `terraform-approval` (DevOps Lead, 24h timeout)

### Pipeline Configuration ✓

- [ ] **Main Pipeline File**
  - [ ] `azure-pipelines.yml` updated with correct values
  - [ ] ACR name configured
  - [ ] AKS cluster names configured
  - [ ] Resource group names configured
  - [ ] Terraform backend configured

- [ ] **Trigger Configuration**
  - [ ] Triggers set for develop/staging/main branches
  - [ ] Path exclusions configured
  - [ ] PR triggers configured

- [ ] **Stage Files**
  - [ ] Build stage reviewed
  - [ ] Security scan tools configured
  - [ ] Deploy stages reviewed
  - [ ] Rollback stage reviewed

### Security & Compliance ✓

- [ ] **RBAC Permissions**
  - [ ] Service principal has AKS admin role
  - [ ] Service principal has ACR push/pull permissions
  - [ ] Service principal has storage access for Terraform state
  - [ ] Least privilege principle applied

- [ ] **Secrets Management**
  - [ ] No secrets in code
  - [ ] All secrets in Azure Key Vault or variable groups
  - [ ] Secret rotation policy defined
  - [ ] Access audit trail enabled

- [ ] **Security Scanning Tools**
  - [ ] SonarQube configured (or disabled)
  - [ ] Snyk API key configured (or disabled)
  - [ ] Trivy installed in pipeline agent
  - [ ] Checkov configured

### Kubernetes Configuration ✓

- [ ] **Kustomize Overlays**
  - [ ] Base manifests present in `infrastructure/k8s/base/`
  - [ ] Staging overlay in `infrastructure/k8s/overlays/staging/`
  - [ ] Production overlay in `infrastructure/k8s/overlays/production/`
  - [ ] Image references configured

- [ ] **Namespaces**
  - [ ] `nexusgames-staging` namespace exists (or will be created)
  - [ ] `nexusgames-prod` namespace exists (or will be created)
  - [ ] Resource quotas defined
  - [ ] Network policies defined

- [ ] **Secrets in Kubernetes**
  - [ ] Database credentials (if not using managed identity)
  - [ ] Redis credentials
  - [ ] Kafka credentials
  - [ ] JWT secrets
  - [ ] API keys

## Pipeline Import Checklist

### Import Pipeline ✓

- [ ] **Navigate to Pipelines**
  - [ ] Azure DevOps → Pipelines → New Pipeline

- [ ] **Select Repository**
  - [ ] Choose your Git repository
  - [ ] Authorize access if needed

- [ ] **Select Pipeline File**
  - [ ] Existing Azure Pipelines YAML file
  - [ ] Branch: `main` or `azure-infra`
  - [ ] Path: `/infrastructure/pipelines/azure-pipelines.yml`

- [ ] **Review Pipeline**
  - [ ] Review stages and jobs
  - [ ] Verify variable values
  - [ ] Check service connection references

- [ ] **Save Pipeline**
  - [ ] Save without running
  - [ ] Or save and run for first test

### First Pipeline Run ✓

- [ ] **Trigger First Build**
  - [ ] Run pipeline manually or push to develop branch
  - [ ] Monitor pipeline execution

- [ ] **Grant Permissions**
  - [ ] Approve resource access when prompted
  - [ ] Grant access to service connections
  - [ ] Grant access to environments
  - [ ] Grant access to variable groups

- [ ] **Verify Build Stage**
  - [ ] Shared libraries build successfully
  - [ ] All 14 microservices build
  - [ ] Unit tests pass
  - [ ] Code coverage reports generated
  - [ ] Docker images built and pushed

- [ ] **Verify Security Scan**
  - [ ] SAST completes (or skipped if not configured)
  - [ ] npm audit runs
  - [ ] Container scans complete
  - [ ] IaC scan completes
  - [ ] Secret scan completes

- [ ] **Verify Terraform Stage**
  - [ ] Terraform init succeeds
  - [ ] Terraform plan generates
  - [ ] Plan artifact published

## Staging Deployment Checklist

### Pre-Deployment ✓

- [ ] **Merge to Staging Branch**
  - [ ] Create PR from develop to staging
  - [ ] PR approved by reviewer
  - [ ] Merge to staging

- [ ] **Pipeline Triggered**
  - [ ] Build stage completes
  - [ ] Security scan completes
  - [ ] Staging deploy stage starts

### Deployment Execution ✓

- [ ] **Cluster Start**
  - [ ] AKS cluster started (if stopped)
  - [ ] Nodes become ready
  - [ ] System pods running

- [ ] **Kubernetes Deployment**
  - [ ] Kustomize overlay applied
  - [ ] ConfigMaps and secrets created
  - [ ] Data layer deployed (PostgreSQL, Redis)
  - [ ] Messaging layer deployed (Kafka)
  - [ ] Application services deployed
  - [ ] API Gateway deployed

- [ ] **Rollout Verification**
  - [ ] All deployments complete
  - [ ] Pods reach running state
  - [ ] No crash loops detected
  - [ ] Services created successfully

### Post-Deployment ✓

- [ ] **Health Checks**
  - [ ] Cluster health verified
  - [ ] Node health verified
  - [ ] Pod health verified
  - [ ] Service endpoints accessible
  - [ ] No error events

- [ ] **Integration Tests**
  - [ ] API integration tests run
  - [ ] Test results published
  - [ ] All tests pass

- [ ] **Manual Verification**
  - [ ] Access API Gateway
  - [ ] Test critical endpoints
  - [ ] Verify database connectivity
  - [ ] Verify Kafka connectivity

## Production Deployment Checklist

### Pre-Production ✓

- [ ] **Staging Validation**
  - [ ] All staging tests passed
  - [ ] No critical issues in staging
  - [ ] Performance acceptable
  - [ ] Security scans clean

- [ ] **Change Management**
  - [ ] Change ticket created
  - [ ] Stakeholders notified
  - [ ] Maintenance window scheduled (if needed)
  - [ ] Rollback plan reviewed

- [ ] **Merge to Main**
  - [ ] Create PR from staging to main
  - [ ] PR approved by required reviewers
  - [ ] All status checks pass
  - [ ] Merge to main

### Approval Process ✓

- [ ] **Pipeline Awaits Approval**
  - [ ] Build and security scans complete
  - [ ] Pipeline pauses at production environment
  - [ ] Approval notifications sent

- [ ] **Review Deployment**
  - [ ] Review build artifacts
  - [ ] Review security scan results
  - [ ] Review Terraform plan (if infra changes)
  - [ ] Review recent changes/PRs

- [ ] **Approve Deployment**
  - [ ] First approver approves
  - [ ] Second approver approves
  - [ ] Deployment proceeds

### Production Deployment ✓

- [ ] **Pre-Deployment Checks**
  - [ ] Manifest validation passes
  - [ ] Cluster health verified
  - [ ] Current state backed up

- [ ] **Deployment Execution**
  - [ ] Rolling update initiated
  - [ ] Pods updated progressively
  - [ ] Zero downtime maintained
  - [ ] Health checks pass continuously

- [ ] **Post-Deployment Validation**
  - [ ] All deployments complete
  - [ ] All pods running and ready
  - [ ] Services accessible
  - [ ] No errors in logs

- [ ] **Smoke Tests**
  - [ ] Critical path tests run
  - [ ] Key endpoints verified
  - [ ] Business critical flows tested

### Post-Production ✓

- [ ] **Monitoring**
  - [ ] Monitor error rates
  - [ ] Monitor response times
  - [ ] Monitor resource utilization
  - [ ] Check application logs

- [ ] **Notifications**
  - [ ] Success notification sent
  - [ ] Stakeholders informed
  - [ ] Documentation updated

- [ ] **Handoff**
  - [ ] Operations team notified
  - [ ] On-call team briefed
  - [ ] Known issues documented

## Rollback Checklist

### When to Rollback ✓

- [ ] High error rates post-deployment
- [ ] Critical functionality broken
- [ ] Performance degradation
- [ ] Security vulnerability discovered
- [ ] Stakeholder decision

### Rollback Execution ✓

- [ ] **Initiate Rollback**
  - [ ] Trigger rollback pipeline
  - [ ] Or use manual kubectl commands

- [ ] **Approve Rollback**
  - [ ] Rollback approval granted
  - [ ] Reason documented

- [ ] **Execute Rollback**
  - [ ] Deployments paused
  - [ ] Rollback to previous revision
  - [ ] Deployments resumed
  - [ ] Rollout completion verified

- [ ] **Verify Rollback**
  - [ ] Pods running previous version
  - [ ] Services healthy
  - [ ] Functionality restored
  - [ ] No new errors

### Post-Rollback ✓

- [ ] **Incident Response**
  - [ ] Incident ticket created
  - [ ] Root cause analysis initiated
  - [ ] Timeline documented

- [ ] **Communication**
  - [ ] Stakeholders notified
  - [ ] Status page updated
  - [ ] Post-mortem scheduled

## Cost Optimization Checklist

### Staging Cost Savings ✓

- [ ] **Auto-Stop Configuration**
  - [ ] stop-staging.ps1 script tested
  - [ ] Scheduled task configured (optional)
  - [ ] Auto-start in pipeline verified

- [ ] **Resource Optimization**
  - [ ] Right-sized node pools
  - [ ] Appropriate VM SKUs
  - [ ] Spot instances for dev (optional)

### Production Cost Optimization ✓

- [ ] **Autoscaling**
  - [ ] HPA configured for deployments
  - [ ] Cluster autoscaler enabled
  - [ ] Min/max replicas set appropriately

- [ ] **Monitoring**
  - [ ] Cost monitoring enabled
  - [ ] Budget alerts configured
  - [ ] Resource utilization tracked

## Documentation Checklist

### Pipeline Documentation ✓

- [ ] **Read Documentation**
  - [ ] README.md reviewed
  - [ ] QUICKSTART.md followed
  - [ ] PIPELINE-SUMMARY.md understood

- [ ] **Team Training**
  - [ ] DevOps team trained on pipeline
  - [ ] Developers understand deployment process
  - [ ] Operations team briefed

### Runbooks ✓

- [ ] **Create Runbooks**
  - [ ] Deployment runbook
  - [ ] Rollback runbook
  - [ ] Troubleshooting guide
  - [ ] Incident response procedures

## Ongoing Maintenance Checklist

### Weekly ✓

- [ ] Review failed pipeline runs
- [ ] Check security scan findings
- [ ] Update dependencies (Dependabot)
- [ ] Review cost reports

### Monthly ✓

- [ ] Pipeline performance review
- [ ] Update pipeline documentation
- [ ] Review and update approval policies
- [ ] Security audit

### Quarterly ✓

- [ ] Major dependency updates
- [ ] Pipeline optimization
- [ ] Disaster recovery test
- [ ] Architecture review

## Sign-Off

### Setup Verification

- [ ] **Technical Lead**: _________________ Date: _______
- [ ] **DevOps Lead**: __________________ Date: _______
- [ ] **Security Review**: ________________ Date: _______

### First Deployment Sign-Off

- [ ] **Staging Deploy**: _________________ Date: _______
- [ ] **Production Deploy**: _______________ Date: _______
- [ ] **Post-Deploy Review**: ______________ Date: _______

---

**Pipeline Version**: 1.0.0
**Last Updated**: 2024-12-18
**Next Review Date**: ___________
