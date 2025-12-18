# Private Endpoint for Blob Storage
resource "azurerm_private_endpoint" "storage_blob" {
  count               = var.enable_private_endpoint ? 1 : 0
  name                = "${var.name_prefix}-${var.environment}-storage-blob-pe"
  location            = var.location
  resource_group_name = var.resource_group_name
  subnet_id           = var.private_endpoint_subnet_id

  private_service_connection {
    name                           = "${var.name_prefix}-${var.environment}-storage-blob-psc"
    private_connection_resource_id = azurerm_storage_account.main.id
    subresource_names              = ["blob"]
    is_manual_connection           = false
  }

  dynamic "private_dns_zone_group" {
    for_each = var.private_dns_zone_id != "" ? [1] : []
    content {
      name                 = "storage-blob-dns-zone-group"
      private_dns_zone_ids = [var.private_dns_zone_id]
    }
  }

  tags = local.common_tags
}

# Private Endpoint for File Storage (optional, if needed)
# Uncomment if you need SMB file shares
# resource "azurerm_private_endpoint" "storage_file" {
#   count               = var.enable_private_endpoint && var.enable_file_share ? 1 : 0
#   name                = "${var.name_prefix}-${var.environment}-storage-file-pe"
#   location            = var.location
#   resource_group_name = var.resource_group_name
#   subnet_id           = var.private_endpoint_subnet_id
#
#   private_service_connection {
#     name                           = "${var.name_prefix}-${var.environment}-storage-file-psc"
#     private_connection_resource_id = azurerm_storage_account.main.id
#     subresource_names              = ["file"]
#     is_manual_connection           = false
#   }
#
#   dynamic "private_dns_zone_group" {
#     for_each = var.private_dns_zone_file_id != "" ? [1] : []
#     content {
#       name                 = "storage-file-dns-zone-group"
#       private_dns_zone_ids = [var.private_dns_zone_file_id]
#     }
#   }
#
#   tags = local.common_tags
# }

# Private Endpoint for Table Storage (optional, if needed)
# resource "azurerm_private_endpoint" "storage_table" {
#   count               = var.enable_private_endpoint && var.enable_table_storage ? 1 : 0
#   name                = "${var.name_prefix}-${var.environment}-storage-table-pe"
#   location            = var.location
#   resource_group_name = var.resource_group_name
#   subnet_id           = var.private_endpoint_subnet_id
#
#   private_service_connection {
#     name                           = "${var.name_prefix}-${var.environment}-storage-table-psc"
#     private_connection_resource_id = azurerm_storage_account.main.id
#     subresource_names              = ["table"]
#     is_manual_connection           = false
#   }
#
#   dynamic "private_dns_zone_group" {
#     for_each = var.private_dns_zone_table_id != "" ? [1] : []
#     content {
#       name                 = "storage-table-dns-zone-group"
#       private_dns_zone_ids = [var.private_dns_zone_table_id]
#     }
#   }
#
#   tags = local.common_tags
# }

# Private Endpoint for Queue Storage (optional, if needed)
# resource "azurerm_private_endpoint" "storage_queue" {
#   count               = var.enable_private_endpoint && var.enable_queue_storage ? 1 : 0
#   name                = "${var.name_prefix}-${var.environment}-storage-queue-pe"
#   location            = var.location
#   resource_group_name = var.resource_group_name
#   subnet_id           = var.private_endpoint_subnet_id
#
#   private_service_connection {
#     name                           = "${var.name_prefix}-${var.environment}-storage-queue-psc"
#     private_connection_resource_id = azurerm_storage_account.main.id
#     subresource_names              = ["queue"]
#     is_manual_connection           = false
#   }
#
#   dynamic "private_dns_zone_group" {
#     for_each = var.private_dns_zone_queue_id != "" ? [1] : []
#     content {
#       name                 = "storage-queue-dns-zone-group"
#       private_dns_zone_ids = [var.private_dns_zone_queue_id]
#     }
#   }
#
#   tags = local.common_tags
# }
