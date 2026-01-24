# ==================================================
# Linode Object Storage
# ==================================================

# Access key for object storage
resource "linode_object_storage_key" "main" {
  label = "nexusgames-prod-storage-key"

  bucket_access {
    bucket_name = linode_object_storage_bucket.backups.label
    cluster     = var.cluster
    permissions = "read_write"
  }

  bucket_access {
    bucket_name = linode_object_storage_bucket.assets.label
    cluster     = var.cluster
    permissions = "read_write"
  }
}

# Backup bucket
resource "linode_object_storage_bucket" "backups" {
  label  = var.backup_bucket_name
  cluster = var.cluster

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
  label   = var.assets_bucket_name
  cluster = var.cluster

  cors_enabled = true
}
