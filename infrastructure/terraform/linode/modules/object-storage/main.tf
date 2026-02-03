# ==================================================
# Linode Object Storage
# ==================================================
# Requires LINODE_OBJ_ACCESS_KEY and LINODE_OBJ_SECRET_KEY
# environment variables in Terraform Cloud

# Backup bucket
resource "linode_object_storage_bucket" "backups" {
  label  = var.backup_bucket_name
  region = var.region
}

# Assets bucket
resource "linode_object_storage_bucket" "assets" {
  label  = var.assets_bucket_name
  region = var.region
}

# Access key for application use (separate from provider credentials)
resource "linode_object_storage_key" "app" {
  label = "nexusgames-app-storage-key"

  bucket_access {
    bucket_name = linode_object_storage_bucket.backups.label
    region      = var.region
    permissions = "read_write"
  }

  bucket_access {
    bucket_name = linode_object_storage_bucket.assets.label
    region      = var.region
    permissions = "read_write"
  }
}
