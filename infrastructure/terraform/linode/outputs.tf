# ==================================================
# LKE Cluster Outputs
# ==================================================

output "lke_cluster_id" {
  description = "ID of the LKE cluster"
  value       = module.lke.cluster_id
}

output "lke_cluster_endpoint" {
  description = "Kubernetes API endpoint"
  value       = module.lke.api_endpoint
  sensitive   = true
}

output "lke_kubeconfig" {
  description = "Kubeconfig for the LKE cluster"
  value       = module.lke.kubeconfig
  sensitive   = true
}

output "lke_node_ids" {
  description = "IDs of LKE nodes"
  value       = module.lke.node_ids
}

# ==================================================
# Database Outputs
# ==================================================

output "database_id" {
  description = "ID of the PostgreSQL database cluster"
  value       = module.database.cluster_id
}

output "database_host" {
  description = "Primary host for database connections"
  value       = module.database.host
  sensitive   = true
}

output "database_port" {
  description = "Database port"
  value       = module.database.port
}

output "database_connection_string" {
  description = "PostgreSQL connection string"
  value       = module.database.connection_string
  sensitive   = true
}

output "database_ca_cert" {
  description = "CA certificate for database TLS"
  value       = module.database.ca_cert
  sensitive   = true
}

# ==================================================
# Object Storage Outputs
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
