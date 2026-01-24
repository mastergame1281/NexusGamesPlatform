# ==================================================
# Linode Object Storage
# ==================================================

# Access key for application use
resource "linode_object_storage_key" "main" {
  label = "nexusgames-prod-storage-key"
}

# Backup bucket - uses provider authentication
resource "linode_object_storage_bucket" "backups" {
  label = var.backup_bucket_name
  region = var.region
}

# Assets bucket - uses provider authentication
resource "linode_object_storage_bucket" "assets" {
  label = var.assets_bucket_name
  region = var.region
}
