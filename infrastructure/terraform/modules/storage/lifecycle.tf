# Lifecycle Management Policy
# NOTE: Archive tier is NOT supported with ZRS replication
locals {
  # Archive tier only supported with LRS, GRS, RAGRS (not ZRS, GZRS, RAGZRS)
  archive_supported = contains(["LRS", "GRS", "RAGRS"], var.replication_type)
}

resource "azurerm_storage_management_policy" "lifecycle" {
  count              = var.enable_lifecycle_management ? 1 : 0
  storage_account_id = azurerm_storage_account.main.id

  # Audit Logs Lifecycle - Move to cooler tiers over time
  rule {
    name    = "audit-logs-lifecycle"
    enabled = var.create_audit_container

    filters {
      prefix_match = ["audit-logs/"]
      blob_types   = ["blockBlob"]
    }

    actions {
      base_blob {
        tier_to_cool_after_days_since_modification_greater_than    = var.audit_log_cool_tier_days
        tier_to_archive_after_days_since_modification_greater_than = local.archive_supported ? var.audit_log_archive_tier_days : null
        delete_after_days_since_modification_greater_than          = var.audit_log_deletion_days
      }

      snapshot {
        delete_after_days_since_creation_greater_than = var.soft_delete_retention_days
      }
    }
  }

  # Velero Backup Cleanup - Delete old backups
  rule {
    name    = "velero-backup-cleanup"
    enabled = var.create_velero_container

    filters {
      prefix_match = ["velero/"]
      blob_types   = ["blockBlob"]
    }

    actions {
      base_blob {
        delete_after_days_since_modification_greater_than = var.backup_retention_days
      }

      snapshot {
        delete_after_days_since_creation_greater_than = var.backup_retention_days
      }
    }
  }

  # Database Backups Lifecycle - Archive and cleanup
  rule {
    name    = "database-backup-lifecycle"
    enabled = var.create_db_backup_container

    filters {
      prefix_match = ["database-backups/"]
      blob_types   = ["blockBlob"]
    }

    actions {
      base_blob {
        tier_to_cool_after_days_since_modification_greater_than    = var.db_backup_cool_tier_days
        tier_to_archive_after_days_since_modification_greater_than = local.archive_supported ? var.db_backup_archive_tier_days : null
        delete_after_days_since_modification_greater_than          = var.db_backup_deletion_days
      }

      snapshot {
        delete_after_days_since_creation_greater_than = var.db_backup_deletion_days
      }
    }
  }

  # Versioning cleanup - Delete old versions
  dynamic "rule" {
    for_each = var.enable_versioning ? [1] : []
    content {
      name    = "version-cleanup"
      enabled = true

      filters {
        blob_types = ["blockBlob"]
      }

      actions {
        version {
          delete_after_days_since_creation = var.soft_delete_retention_days * 2
        }
      }
    }
  }

  # Terraform State - Keep versions but no automatic deletion
  dynamic "rule" {
    for_each = var.create_tfstate_container && var.enable_versioning ? [1] : []
    content {
      name    = "tfstate-version-management"
      enabled = true

      filters {
        prefix_match = ["tfstate/"]
        blob_types   = ["blockBlob"]
      }

      actions {
        version {
          # Keep last 90 days of versions
          delete_after_days_since_creation = 90
        }
      }
    }
  }
}

# Blob Inventory Policy for compliance and cost optimization
resource "azurerm_storage_blob_inventory_policy" "inventory" {
  count              = var.enable_lifecycle_management && var.create_audit_container ? 1 : 0
  storage_account_id = azurerm_storage_account.main.id

  rules {
    name = "blob-inventory"

    storage_container_name = azurerm_storage_container.audit_logs[0].name

    format = "Csv"
    schedule = "Weekly"
    scope = "Container"

    schema_fields = [
      "Name",
      "Creation-Time",
      "Last-Modified",
      "Content-Length",
      "Content-MD5",
      "BlobType",
      "AccessTier",
      "AccessTierChangeTime",
      "Metadata"
    ]

    filter {
      blob_types = ["blockBlob"]
    }
  }
}
