# ==================================================
# LKE Cluster Outputs (READ ONLY - managed via UI)
# ==================================================

output "lke_cluster_id" {
  description = "ID of the LKE cluster"
  value       = var.lke_cluster_id != "" ? data.linode_lke_cluster.main[0].id : null
}

output "lke_cluster_endpoint" {
  description = "Kubernetes API endpoint"
  value       = var.lke_cluster_id != "" ? data.linode_lke_cluster.main[0].api_endpoints : null
  sensitive   = true
}

output "lke_kubeconfig" {
  description = "Kubeconfig for the LKE cluster"
  value       = var.lke_cluster_id != "" ? data.linode_lke_cluster.main[0].kubeconfig : null
  sensitive   = true
}

output "lke_node_ids" {
  description = "IDs of LKE nodes"
  value       = local.lke_node_ids
}

output "lke_node_public_ips" {
  description = "Public IP addresses of LKE nodes"
  value       = local.lke_node_public_ips
}

# ==================================================
# Database Outputs (READ ONLY - managed via UI)
# ==================================================

output "database_id" {
  description = "ID of the PostgreSQL database cluster"
  value       = var.db_cluster_id != "" ? data.linode_database_postgresql_v2.main[0].id : null
}

output "database_host" {
  description = "Primary host for database connections"
  value       = var.db_cluster_id != "" ? data.linode_database_postgresql_v2.main[0].host_primary : null
  sensitive   = true
}

output "database_port" {
  description = "Database port"
  value       = var.db_cluster_id != "" ? data.linode_database_postgresql_v2.main[0].port : null
}

# ==================================================
# Object Storage Outputs (MANAGED BY TERRAFORM)
# ==================================================

output "backup_bucket_name" {
  description = "Name of the backup bucket"
  value       = module.object_storage.backup_bucket_name
}

output "assets_bucket_name" {
  description = "Name of the assets bucket"
  value       = module.object_storage.assets_bucket_name
}

output "object_storage_access_key" {
  description = "Object storage access key"
  value       = module.object_storage.access_key
  sensitive   = true
}

output "object_storage_secret_key" {
  description = "Object storage secret key"
  value       = module.object_storage.secret_key
  sensitive   = true
}

output "object_storage_endpoint" {
  description = "S3-compatible endpoint for object storage"
  value       = module.object_storage.endpoint
}

# ==================================================
# Egress Proxy Outputs (MANAGED BY TERRAFORM)
# ==================================================

output "egress_proxy_static_ip" {
  description = "Static IP for egress proxy - WHITELIST THIS WITH GSC"
  value       = var.enable_egress_proxy ? module.egress_proxy[0].static_ip : null
}

output "egress_proxy_endpoint" {
  description = "HTTP proxy endpoint for applications"
  value       = var.enable_egress_proxy ? module.egress_proxy[0].proxy_endpoint : null
}

output "egress_proxy_private_ip" {
  description = "Private IP of the egress proxy"
  value       = var.enable_egress_proxy ? module.egress_proxy[0].private_ip : null
}
