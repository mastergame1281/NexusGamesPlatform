# infrastructure/terraform/layers/layer2-compute/outputs.tf

# ACR outputs
output "acr_login_server" {
  description = "ACR login server"
  value       = module.acr.acr_login_server
}

output "acr_name" {
  description = "ACR name"
  value       = module.acr.acr_name
}

output "acr_id" {
  description = "ACR resource ID"
  value       = module.acr.acr_id
}

# AKS outputs
output "aks_cluster_name" {
  description = "AKS cluster name"
  value       = module.aks.cluster_name
}

output "aks_cluster_id" {
  description = "AKS cluster ID"
  value       = module.aks.cluster_id
}

output "aks_cluster_fqdn" {
  description = "AKS cluster FQDN"
  value       = module.aks.cluster_fqdn
}

output "aks_kube_config_raw" {
  description = "AKS kubeconfig (raw)"
  value       = module.aks.kube_config_raw
  sensitive   = true
}

output "aks_cluster_endpoint" {
  description = "AKS API server endpoint"
  value       = module.aks.cluster_endpoint
  sensitive   = true
}

output "aks_oidc_issuer_url" {
  description = "AKS OIDC issuer URL for workload identity"
  value       = module.aks.oidc_issuer_url
}

output "aks_node_resource_group" {
  description = "AKS node resource group"
  value       = module.aks.node_resource_group
}

output "aks_cluster_identity_principal_id" {
  description = "AKS cluster identity principal ID"
  value       = module.aks.cluster_identity_principal_id
}

output "aks_kubelet_identity_object_id" {
  description = "AKS kubelet identity object ID"
  value       = module.aks.kubelet_identity_object_id
}

# Summary output for convenience
output "cluster_summary" {
  description = "AKS cluster summary"
  value       = module.aks.cluster_summary
}
