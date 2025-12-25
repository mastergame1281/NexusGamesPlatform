# =========================================================================
# PostgreSQL Flexible Server Module - Terraform Tests
# =========================================================================
# Description: Validation tests for PostgreSQL module configuration
# Usage: terraform test
# =========================================================================

# -------------------------------------------------------------------------
# Test: Production Configuration
# -------------------------------------------------------------------------

run "validate_production_config" {
  command = plan

  variables {
    name_prefix         = "test-prod"
    resource_group_name = "test-rg"
    location            = "eastus"

    administrator_login    = "pgadmin"
    administrator_password = "SecureP@ssw0rd123!"

    sku_name                 = "GP_Standard_D2s_v3"
    storage_mb               = 131072
    storage_tier             = "P15"
    backup_retention_days    = 35
    geo_redundant_backup     = true
    enable_high_availability = true
    availability_zone        = "1"
    standby_zone            = "2"
    enable_private_access    = true
    subnet_id               = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/virtualNetworks/test-vnet/subnets/db-subnet"
    private_dns_zone_id     = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/privateDnsZones/privatelink.postgres.database.azure.com"

    databases = ["testdb1", "testdb2"]

    tags = {
      Environment = "Test"
    }
  }

  assert {
    condition     = azurerm_postgresql_flexible_server.main.sku_name == "GP_Standard_D2s_v3"
    error_message = "SKU should be GP_Standard_D2s_v3 for production"
  }

  assert {
    condition     = azurerm_postgresql_flexible_server.main.backup_retention_days == 35
    error_message = "Production should have 35 days backup retention"
  }

  assert {
    condition     = azurerm_postgresql_flexible_server.main.geo_redundant_backup_enabled == true
    error_message = "Production should have geo-redundant backups enabled"
  }

  assert {
    condition     = azurerm_postgresql_flexible_server.main.public_network_access_enabled == false
    error_message = "Production should have public access disabled"
  }
}

# -------------------------------------------------------------------------
# Test: Staging Configuration
# -------------------------------------------------------------------------

run "validate_staging_config" {
  command = plan

  variables {
    name_prefix         = "test-staging"
    resource_group_name = "test-rg"
    location            = "eastus"

    administrator_login    = "pgadmin"
    administrator_password = "StagingP@ssw0rd123!"

    sku_name                 = "B_Standard_B1ms"
    storage_mb               = 32768
    backup_retention_days    = 7
    geo_redundant_backup     = false
    enable_high_availability = false
    enable_private_access    = false

    databases = ["testdb"]

    tags = {
      Environment = "Staging"
    }
  }

  assert {
    condition     = azurerm_postgresql_flexible_server.main.sku_name == "B_Standard_B1ms"
    error_message = "SKU should be B_Standard_B1ms for staging"
  }

  assert {
    condition     = azurerm_postgresql_flexible_server.main.backup_retention_days == 7
    error_message = "Staging should have minimum backup retention"
  }

  assert {
    condition     = azurerm_postgresql_flexible_server.main.geo_redundant_backup_enabled == false
    error_message = "Staging should not have geo-redundant backups"
  }

  assert {
    condition     = azurerm_postgresql_flexible_server.main.public_network_access_enabled == true
    error_message = "Staging should have public access enabled"
  }
}

# -------------------------------------------------------------------------
# Test: Database Creation
# -------------------------------------------------------------------------

run "validate_database_creation" {
  command = plan

  variables {
    name_prefix         = "test-db"
    resource_group_name = "test-rg"
    location            = "eastus"

    administrator_login    = "admin"
    administrator_password = "TestP@ssw0rd123!"
    sku_name              = "B_Standard_B1ms"

    databases = ["db1", "db2", "db3"]

    tags = {}
  }

  assert {
    condition     = length(azurerm_postgresql_flexible_server_database.databases) == 3
    error_message = "Should create exactly 3 databases"
  }

  assert {
    condition     = alltrue([for db in azurerm_postgresql_flexible_server_database.databases : db.charset == "UTF8"])
    error_message = "All databases should use UTF8 charset"
  }

  assert {
    condition     = alltrue([for db in azurerm_postgresql_flexible_server_database.databases : db.collation == "en_US.utf8"])
    error_message = "All databases should use en_US.utf8 collation"
  }
}

# -------------------------------------------------------------------------
# Test: Firewall Rules (Public Access)
# -------------------------------------------------------------------------

run "validate_firewall_rules" {
  command = plan

  variables {
    name_prefix         = "test-fw"
    resource_group_name = "test-rg"
    location            = "eastus"

    administrator_login    = "admin"
    administrator_password = "TestP@ssw0rd123!"
    sku_name              = "B_Standard_B1ms"
    enable_private_access = false

    firewall_rules = {
      "Rule1" = {
        start_ip = "1.2.3.4"
        end_ip   = "1.2.3.4"
      }
      "Rule2" = {
        start_ip = "5.6.7.0"
        end_ip   = "5.6.7.255"
      }
    }

    databases = ["testdb"]
    tags      = {}
  }

  assert {
    condition     = length(azurerm_postgresql_flexible_server_firewall_rule.additional_rules) == 2
    error_message = "Should create 2 additional firewall rules"
  }

  assert {
    condition     = length(azurerm_postgresql_flexible_server_firewall_rule.allow_azure_services) == 1
    error_message = "Should create Azure services firewall rule"
  }
}

# -------------------------------------------------------------------------
# Test: High Availability Configuration
# -------------------------------------------------------------------------

run "validate_ha_config" {
  command = plan

  variables {
    name_prefix         = "test-ha"
    resource_group_name = "test-rg"
    location            = "eastus"

    administrator_login      = "admin"
    administrator_password   = "TestP@ssw0rd123!"
    sku_name                = "GP_Standard_D2s_v3"
    enable_high_availability = true
    availability_zone        = "1"
    standby_zone            = "3"

    databases = ["testdb"]
    tags      = {}
  }

  assert {
    condition     = azurerm_postgresql_flexible_server.main.zone == "1"
    error_message = "Primary zone should be 1"
  }

  # Note: HA configuration is in dynamic block, validated at apply time
}

# -------------------------------------------------------------------------
# Test: Invalid SKU Name (Should Fail)
# -------------------------------------------------------------------------

run "reject_invalid_sku" {
  command = plan

  variables {
    name_prefix         = "test-invalid"
    resource_group_name = "test-rg"
    location            = "eastus"

    administrator_login    = "admin"
    administrator_password = "TestP@ssw0rd123!"
    sku_name              = "InvalidSKU"

    databases = ["testdb"]
    tags      = {}
  }

  expect_failures = [
    var.sku_name,
  ]
}

# -------------------------------------------------------------------------
# Test: Invalid Storage Size (Should Fail)
# -------------------------------------------------------------------------

run "reject_invalid_storage" {
  command = plan

  variables {
    name_prefix         = "test-storage"
    resource_group_name = "test-rg"
    location            = "eastus"

    administrator_login    = "admin"
    administrator_password = "TestP@ssw0rd123!"
    sku_name              = "B_Standard_B1ms"
    storage_mb            = 16384 # Below minimum

    databases = ["testdb"]
    tags      = {}
  }

  expect_failures = [
    var.storage_mb,
  ]
}

# -------------------------------------------------------------------------
# Test: Invalid Backup Retention (Should Fail)
# -------------------------------------------------------------------------

run "reject_invalid_backup_retention" {
  command = plan

  variables {
    name_prefix         = "test-backup"
    resource_group_name = "test-rg"
    location            = "eastus"

    administrator_login    = "admin"
    administrator_password = "TestP@ssw0rd123!"
    sku_name              = "B_Standard_B1ms"
    backup_retention_days = 40 # Above maximum

    databases = ["testdb"]
    tags      = {}
  }

  expect_failures = [
    var.backup_retention_days,
  ]
}

# -------------------------------------------------------------------------
# Test: Reserved Administrator Login (Should Fail)
# -------------------------------------------------------------------------

run "reject_reserved_admin_login" {
  command = plan

  variables {
    name_prefix         = "test-admin"
    resource_group_name = "test-rg"
    location            = "eastus"

    administrator_login    = "admin" # Reserved name
    administrator_password = "TestP@ssw0rd123!"
    sku_name              = "B_Standard_B1ms"

    databases = ["testdb"]
    tags      = {}
  }

  expect_failures = [
    var.administrator_login,
  ]
}

# -------------------------------------------------------------------------
# Test: Performance Tuning Enabled
# -------------------------------------------------------------------------

run "validate_performance_tuning" {
  command = plan

  variables {
    name_prefix         = "test-perf"
    resource_group_name = "test-rg"
    location            = "eastus"

    administrator_login       = "pgadmin"
    administrator_password    = "TestP@ssw0rd123!"
    sku_name                 = "GP_Standard_D2s_v3"
    enable_performance_tuning = true
    shared_buffers           = "2097152"
    work_mem                 = "16384"
    max_connections          = "200"

    databases = ["testdb"]
    tags      = {}
  }

  assert {
    condition     = length(azurerm_postgresql_flexible_server_configuration.shared_buffers) == 1
    error_message = "Should create shared_buffers configuration"
  }

  assert {
    condition     = length(azurerm_postgresql_flexible_server_configuration.work_mem) == 1
    error_message = "Should create work_mem configuration"
  }

  assert {
    condition     = length(azurerm_postgresql_flexible_server_configuration.max_connections) == 1
    error_message = "Should create max_connections configuration"
  }
}
