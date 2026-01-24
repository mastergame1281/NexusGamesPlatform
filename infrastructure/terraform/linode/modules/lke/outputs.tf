output "cluster_id" {
  description = "ID of the LKE cluster"
  value       = linode_lke_cluster.main.id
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

output "pool_id" {
  description = "ID of the node pool"
  value       = linode_lke_cluster.main.pool[0].id
}
