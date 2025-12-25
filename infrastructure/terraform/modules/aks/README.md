# Azure Kubernetes Service (AKS) Terraform Module

Production-ready Terraform module for deploying Azure Kubernetes Service (AKS) clusters with cost-optimized VM sizing, comprehensive security features, and best practices for enterprise workloads.

## Features

- **Cost-Optimized VM Sizing**: B4als_v2 instances (~$77/month per node) with autoscaling
- **Multiple Node Pools**: System pool for critical components, user pool for workloads, optional spot pool for batch jobs
- **Security by Default**: Private cluster, Azure RBAC, AAD integration, Microsoft Defender, Azure Policy
- **GitOps Ready**: OIDC issuer and workload identity for secure pod authentication
- **Production Hardened**: Auto-scaling, maintenance windows, image cleaner, comprehensive monitoring
- **Network Isolation**: Azure CNI networking with network policies, private endpoints
- **Addon Ecosystem**: Key Vault CSI driver, Open Service Mesh, Application Gateway Ingress Controller

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    AKS Cluster (Private)                    │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────────────┐  ┌─────────────────┐  ┌────────────┐ │
│  │  System Pool    │  │   User Pool     │  │ Spot Pool  │ │
│  │  (1-3 nodes)    │  │   (2-10 nodes)  │  │ (0-5)      │ │
│  │  B4als_v2       │  │   B4als_v2      │  │ B4als_v2   │ │
│  │  System Pods    │  │   Workloads     │  │ Batch Jobs │ │
│  └─────────────────┘  └─────────────────┘  └────────────┘ │
│                                                             │
│  Network: Azure CNI + Network Policy (Calico/Azure)        │
│  Identity: System-assigned MI + Workload Identity          │
│  Security: Defender, Azure Policy, Private Endpoint        │
└─────────────────────────────────────────────────────────────┘
         │                    │                    │
         └────────────────────┴────────────────────┘
                              │
                    ┌─────────▼─────────┐
                    │  Virtual Network  │
                    │  (Azure CNI)      │
                    └───────────────────┘
```

## Usage

### Basic Example (Staging Environment)

```hcl
module "aks_staging" {
  source = "./modules/aks"

  name_prefix         = "nexus-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = "eastus"
  environment         = "staging"

  # Kubernetes Configuration
  kubernetes_version        = "1.28"
  automatic_channel_upgrade = "rapid"
  sku_tier                  = "Standard"

  # Networking
  vnet_subnet_id  = azurerm_subnet.aks_staging.id
  network_plugin  = "azure"
  network_policy  = "azure"
  service_cidr    = "10.240.0.0/16"
  dns_service_ip  = "10.240.0.10"

  # Security (less restrictive for staging)
  enable_private_cluster = false
  authorized_ip_ranges   = ["203.0.113.0/24"] # Your office IP
  enable_azure_policy    = true
  enable_defender        = false # Optional for staging

  # Identity & RBAC
  enable_azure_rbac      = true
  enable_aad_integration = true
  admin_group_object_ids = ["12345678-1234-1234-1234-123456789012"]

  # System Node Pool
  system_node_count     = 1
  system_node_min_count = 1
  system_node_max_count = 2
  system_node_vm_size   = "Standard_B4als_v2"

  # User Node Pool
  user_node_pool_enabled = true
  user_node_min_count    = 1
  user_node_max_count    = 3
  user_node_vm_size      = "Standard_B4als_v2"

  # No spot pool for staging
  enable_spot_pool = false

  # Addons
  enable_key_vault_secrets_provider = true
  enable_monitoring                 = true
  log_analytics_workspace_id        = azurerm_log_analytics_workspace.main.id

  # Workload Identity
  enable_workload_identity = true
  enable_oidc_issuer       = true

  tags = {
    Environment = "staging"
    ManagedBy   = "Terraform"
    Project     = "NexusGames"
  }
}
```

### Production Example

```hcl
module "aks_production" {
  source = "./modules/aks"

  name_prefix         = "nexus-prod"
  resource_group_name = azurerm_resource_group.production.name
  location            = "eastus"
  environment         = "production"

  # Kubernetes Configuration
  kubernetes_version        = "1.28"
  automatic_channel_upgrade = "stable"
  sku_tier                  = "Standard" # Use "Premium" for SLA on control plane

  # Networking
  vnet_subnet_id  = azurerm_subnet.aks_prod.id
  pod_subnet_id   = azurerm_subnet.aks_pods_prod.id # Separate pod subnet
  network_plugin  = "azure"
  network_policy  = "calico" # Calico for advanced network policies
  service_cidr    = "10.240.0.0/16"
  dns_service_ip  = "10.240.0.10"
  outbound_type   = "userDefinedRouting" # Use Azure Firewall for egress

  # Security (production hardened)
  enable_private_cluster = true
  private_dns_zone_id    = azurerm_private_dns_zone.aks.id
  authorized_ip_ranges   = [] # Empty for private cluster
  enable_azure_policy    = true
  enable_defender        = true
  local_account_disabled = true # Enforce AAD only

  # Identity & RBAC
  enable_azure_rbac      = true
  enable_aad_integration = true
  admin_group_object_ids = [
    "12345678-1234-1234-1234-123456789012", # Platform team
    "87654321-4321-4321-4321-210987654321"  # SRE team
  ]

  # System Node Pool (highly available)
  system_node_count     = 2
  system_node_min_count = 2
  system_node_max_count = 3
  system_node_vm_size   = "Standard_B4als_v2"

  # User Node Pool (auto-scaling for workloads)
  user_node_pool_enabled = true
  user_node_min_count    = 3
  user_node_max_count    = 10
  user_node_vm_size      = "Standard_B4als_v2"

  # Spot Pool (for batch/non-critical workloads - 50-70% cost savings)
  enable_spot_pool       = true
  spot_node_min_count    = 0
  spot_node_max_count    = 5
  spot_node_vm_size      = "Standard_B4als_v2"
  spot_max_price         = -1 # Pay market price

  # Addons
  enable_key_vault_secrets_provider = true
  enable_secret_rotation            = true
  secret_rotation_interval          = "2m"
  enable_monitoring                 = true
  log_analytics_workspace_id        = azurerm_log_analytics_workspace.prod.id
  enable_open_service_mesh          = true # Optional service mesh

  # Workload Identity (for GitOps and pod authentication)
  enable_workload_identity = true
  enable_oidc_issuer       = true

  # Image Cleaner (remove unused images)
  enable_image_cleaner         = true
  image_cleaner_interval_hours = 168 # Weekly

  # Maintenance Window (Sunday 2-6 AM)
  maintenance_window_allowed = [
    {
      day   = "Sunday"
      hours = [2, 3, 4, 5]
    }
  ]

  tags = {
    Environment  = "production"
    ManagedBy    = "Terraform"
    Project      = "NexusGames"
    CostCenter   = "Platform"
    Compliance   = "PCI-DSS"
  }
}
```

### Multi-Region Production Example

```hcl
locals {
  regions = ["eastus", "westus2"]
}

module "aks_production" {
  for_each = toset(local.regions)

  source = "./modules/aks"

  name_prefix         = "nexus-prod-${each.value}"
  resource_group_name = azurerm_resource_group.production[each.value].name
  location            = each.value
  environment         = "production"

  kubernetes_version = "1.28"
  vnet_subnet_id     = azurerm_subnet.aks[each.value].id

  # ... rest of production configuration ...

  tags = {
    Environment = "production"
    Region      = each.value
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

## VM Sizing

### B4als_v2 Specifications

- **vCPUs**: 4
- **Memory**: 8 GB
- **Storage**: Up to 16 data disks
- **Cost**: ~$77/month per node (Pay-as-you-go, US East)
- **Network**: Moderate network bandwidth
- **Use Case**: Cost-effective for gaming workloads with moderate compute needs

### Cost Comparison

| Node Pool | VM Size | Nodes (Min-Max) | Monthly Cost Range |
|-----------|---------|-----------------|-------------------|
| System    | B4als_v2 | 1-3 | $77 - $231 |
| User (Staging) | B4als_v2 | 1-3 | $77 - $231 |
| User (Prod) | B4als_v2 | 2-10 | $154 - $770 |
| Spot (Optional) | B4als_v2 | 0-5 | $0 - $192 (50-70% savings) |

**Total Staging**: ~$154 - $462/month
**Total Production**: ~$231 - $1,001/month (with spot)

## Node Pools

### System Node Pool

Dedicated to Kubernetes system components:

- **Taint**: `CriticalAddonsOnly=true:NoSchedule` (automatic)
- **Pods**: kube-system, CoreDNS, metrics-server, etc.
- **Sizing**: Smaller, stable node count
- **Upgrade**: Conservative, 10% max surge

### User Node Pool

Application workloads:

- **Labels**: `workload=general`
- **Autoscaling**: Aggressive (33% max surge)
- **Use**: Your casino engines, APIs, services

### Spot Node Pool

Cost-optimized for batch jobs:

- **Priority**: Spot (evictable)
- **Taint**: `kubernetes.azure.com/scalesetpriority=spot:NoSchedule`
- **Labels**: `kubernetes.azure.com/scalesetpriority=spot`, `workload=batch`
- **Cost**: 50-70% cheaper than regular nodes
- **Use**: Game data processing, analytics, non-critical workloads

#### Using Spot Nodes

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: batch-analytics
spec:
  template:
    spec:
      tolerations:
      - key: "kubernetes.azure.com/scalesetpriority"
        operator: "Equal"
        value: "spot"
        effect: "NoSchedule"
      nodeSelector:
        kubernetes.azure.com/scalesetpriority: spot
      containers:
      - name: analytics
        image: your-analytics:latest
```

## Security Features

### Private Cluster

- API server accessible only from VNet
- Private DNS zone for internal resolution
- No public API endpoint

### Azure RBAC

- Centralized access control via Azure AD
- Role assignments at cluster/namespace level
- Just-in-time access with PIM

### Microsoft Defender

- Runtime threat detection
- Vulnerability scanning
- Compliance dashboards

### Azure Policy

- Enforce organizational standards
- Audit and remediate non-compliant resources
- Built-in policy definitions for Kubernetes

### Workload Identity

- Federated credentials for pods
- No secrets/keys in pods
- OIDC-based authentication to Azure services

```yaml
# Example: Pod accessing Azure Key Vault
apiVersion: v1
kind: ServiceAccount
metadata:
  name: workload-identity-sa
  annotations:
    azure.workload.identity/client-id: "12345678-1234-1234-1234-123456789012"
---
apiVersion: v1
kind: Pod
metadata:
  name: app
  labels:
    azure.workload.identity/use: "true"
spec:
  serviceAccountName: workload-identity-sa
  containers:
  - name: app
    image: your-app:latest
```

## Networking

### Azure CNI

- Each pod gets IP from VNet
- Direct pod-to-pod communication
- No NAT overhead
- Requires larger subnets

#### Subnet Sizing

```
System Pool (3 nodes): 3 nodes × 30 pods = 90 IPs
User Pool (10 nodes): 10 nodes × 30 pods = 300 IPs
Spot Pool (5 nodes): 5 nodes × 30 pods = 150 IPs
Total: ~550 IPs + overhead = /23 subnet (512 IPs)
```

### Network Policies

**Azure Network Policy**: Native Azure implementation, good performance
**Calico**: Advanced features (global network policies, deny rules)

```yaml
# Example: Restrict database access
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: postgres-access
  namespace: data
spec:
  podSelector:
    matchLabels:
      app: postgres
  policyTypes:
  - Ingress
  ingress:
  - from:
    - namespaceSelector:
        matchLabels:
          name: casino-engine
    - podSelector:
        matchLabels:
          role: backend
    ports:
    - protocol: TCP
      port: 5432
```

## Monitoring

### Azure Monitor for Containers

- Container logs and metrics
- Live container logs
- Performance monitoring
- Alerts and dashboards

### Log Analytics Queries

```kusto
// High CPU usage pods
Perf
| where ObjectName == "K8SContainer"
| where CounterName == "cpuUsageNanoCores"
| summarize AvgCPU = avg(CounterValue) by Computer, InstanceName
| where AvgCPU > 80
| order by AvgCPU desc

// Failed pods
KubePodInventory
| where PodStatus == "Failed"
| project TimeGenerated, Namespace, Name, PodStatus, Computer
| order by TimeGenerated desc
```

## Addons

### Key Vault Secrets Provider (CSI Driver)

```yaml
apiVersion: secrets-store.csi.x-k8s.io/v1
kind: SecretProviderClass
metadata:
  name: azure-keyvault
spec:
  provider: azure
  parameters:
    usePodIdentity: "false"
    useVMManagedIdentity: "false"
    clientID: "${kubelet_identity_client_id}"
    keyvaultName: "nexus-prod-kv"
    objects: |
      array:
        - |
          objectName: db-password
          objectType: secret
    tenantId: "${tenant_id}"
```

### Open Service Mesh

- Lightweight service mesh
- mTLS between services
- Traffic management
- Observability

## Maintenance

### Auto-Upgrade Channels

- **none**: Manual upgrades only
- **patch**: Auto-upgrade to latest patch (1.28.x)
- **stable**: Auto-upgrade to stable minor versions (~4 months after release)
- **rapid**: Auto-upgrade to latest minor version (~1 month after release)
- **node-image**: Auto-upgrade node images only

### Maintenance Windows

Configure allowed maintenance times:

```hcl
maintenance_window_allowed = [
  {
    day   = "Sunday"
    hours = [2, 3, 4, 5] # 2 AM - 6 AM
  },
  {
    day   = "Saturday"
    hours = [22, 23] # 10 PM - 12 AM
  }
]
```

## ACR Integration

Grant AKS kubelet identity permission to pull images:

```hcl
resource "azurerm_role_assignment" "aks_acr_pull" {
  scope                = azurerm_container_registry.main.id
  role_definition_name = "AcrPull"
  principal_id         = module.aks.kubelet_identity_object_id
}
```

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|----------|
| name_prefix | Prefix for resource naming | string | - | yes |
| resource_group_name | Resource group name | string | - | yes |
| location | Azure region | string | - | yes |
| environment | Environment (production/staging/development) | string | - | yes |
| kubernetes_version | Kubernetes version | string | "1.28" | no |
| vnet_subnet_id | Subnet ID for AKS nodes | string | - | yes |
| enable_private_cluster | Enable private cluster | bool | true | no |
| system_node_vm_size | VM size for system nodes | string | "Standard_B4als_v2" | no |
| user_node_min_count | Min nodes for user pool | number | 2 | no |
| user_node_max_count | Max nodes for user pool | number | 10 | no |
| enable_spot_pool | Enable spot node pool | bool | false | no |
| enable_workload_identity | Enable workload identity | bool | true | no |

See [variables.tf](./variables.tf) for complete list.

## Outputs

| Name | Description |
|------|-------------|
| cluster_id | AKS cluster ID |
| cluster_name | AKS cluster name |
| cluster_fqdn | API server FQDN |
| kube_config_raw | Raw kubeconfig (sensitive) |
| kubelet_identity_object_id | Kubelet identity for ACR pull |
| oidc_issuer_url | OIDC issuer for workload identity |
| node_resource_group | MC_ resource group |

See [outputs.tf](./outputs.tf) for complete list.

## Post-Deployment

### 1. Configure kubectl

```bash
az aks get-credentials \
  --resource-group nexus-prod-rg \
  --name nexus-prod-aks \
  --admin # Use --admin for initial setup, then use AAD for regular access
```

### 2. Verify Cluster

```bash
kubectl cluster-info
kubectl get nodes
kubectl get pods -A
```

### 3. Install Essential Addons

```bash
# Install cert-manager for TLS certificates
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.0/cert-manager.yaml

# Install NGINX Ingress Controller
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/cloud/deploy.yaml
```

### 4. Configure Network Policies

```bash
kubectl apply -f network-policies/
```

### 5. Set up GitOps (ArgoCD/Flux)

See the `k8s-manifest-generator` skill for GitOps setup.

## Cost Optimization Tips

1. **Use Spot Nodes**: 50-70% savings for batch workloads
2. **Right-size Node Pools**: Monitor CPU/memory usage, adjust VM sizes
3. **Enable Cluster Autoscaler**: Scale down during off-peak hours
4. **Use Reserved Instances**: 30-50% savings for committed usage
5. **Enable Image Cleaner**: Remove unused container images
6. **Monitor with KubeCost**: Track per-workload costs

## Troubleshooting

### Cluster Not Scaling

```bash
# Check autoscaler logs
kubectl logs -n kube-system -l app=cluster-autoscaler

# Check node pool status
az aks nodepool show \
  --resource-group nexus-prod-rg \
  --cluster-name nexus-prod-aks \
  --name user
```

### Pods Not Scheduling

```bash
# Check pod events
kubectl describe pod <pod-name>

# Check node resources
kubectl top nodes
kubectl describe node <node-name>
```

### Network Connectivity Issues

```bash
# Check network policies
kubectl get networkpolicies -A

# Test pod-to-pod connectivity
kubectl run -it --rm debug --image=busybox --restart=Never -- sh
# Inside pod:
wget -O- http://<service-name>.<namespace>.svc.cluster.local
```

## References

- [AKS Documentation](https://learn.microsoft.com/en-us/azure/aks/)
- [Azure CNI Networking](https://learn.microsoft.com/en-us/azure/aks/configure-azure-cni)
- [AKS Best Practices](https://learn.microsoft.com/en-us/azure/aks/best-practices)
- [Workload Identity](https://learn.microsoft.com/en-us/azure/aks/workload-identity-overview)
- [Azure Policy for AKS](https://learn.microsoft.com/en-us/azure/aks/use-azure-policy)

## License

MIT

## Author

NexusGames Platform Team
