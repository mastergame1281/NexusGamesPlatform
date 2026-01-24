# ==================================================
# Linode Object Storage
# ==================================================

# Create access key first (unrestricted for bucket creation)
resource "linode_object_storage_key" "main" {
  label = "nexusgames-prod-storage-key"
}

# Backup bucket
resource "linode_object_storage_bucket" "backups" {
  depends_on = [linode_object_storage_key.main]

  label      = var.backup_bucket_name
  region     = var.region
  access_key = linode_object_storage_key.main.access_key
  secret_key = linode_object_storage_key.main.secret_key

  lifecycle_rule {
    id      = "expire-old-backups"
    enabled = true
    prefix  = "daily/"

    expiration {
      days = 30
    }
  }

  lifecycle_rule {
    id      = "expire-weekly-backups"
    enabled = true
    prefix  = "weekly/"

    expiration {
      days = 90
    }
  }
}

# Assets bucket (static files, media)
resource "linode_object_storage_bucket" "assets" {
  depends_on = [linode_object_storage_key.main]

  label      = var.assets_bucket_name
  region     = var.region
  access_key = linode_object_storage_key.main.access_key
  secret_key = linode_object_storage_key.main.secret_key
}
