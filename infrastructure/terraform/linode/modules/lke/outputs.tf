output "cluster_id" {
  description = "ID of the LKE cluster"
  value       = linode_lke_cluster.main.id
}

output "k8s_version" {
  description = "Kubernetes version used"
  value       = local.k8s_version
}

output "available_versions" {
  description = "Available LKE versions"
  value       = local.available_versions
}

output "api_endpoint" {
  description = "Kubernetes API endpoint"
  value       = linode_lke_cluster.main.api_endpoints
}

output "kubeconfig" {
  description = "Kubeconfig for cluster access"
  value       = linode_lke_cluster.main.kubeconfig
  sensitive   = true
}

output "node_ids" {
  description = "IDs of the LKE nodes"
  value       = local.node_ids
}

output "node_public_ips" {
  description = "Public IP addresses of the LKE nodes"
  value       = local.node_public_ips
}

output "pool_id" {
  description = "ID of the node pool"
  value       = linode_lke_cluster.main.pool[0].id
}

output "volume_ids" {
  description = "IDs of the block storage volumes"
  value       = linode_volume.data_volumes[*].id
}

output "volume_paths" {
  description = "Filesystem paths of the block storage volumes"
  value       = linode_volume.data_volumes[*].filesystem_path
}
