output "backup_bucket_name" {
  description = "Name of the backup bucket"
  value       = linode_object_storage_bucket.backups.label
}

output "assets_bucket_name" {
  description = "Name of the assets bucket"
  value       = linode_object_storage_bucket.assets.label
}

output "access_key" {
  description = "Object storage access key for applications"
  value       = linode_object_storage_key.app.access_key
  sensitive   = true
}

output "secret_key" {
  description = "Object storage secret key for applications"
  value       = linode_object_storage_key.app.secret_key
  sensitive   = true
}

output "endpoint" {
  description = "S3-compatible endpoint"
  value       = "https://${var.region}.linodeobjects.com"
}
