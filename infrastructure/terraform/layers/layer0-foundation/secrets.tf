# infrastructure/terraform/layers/layer0-foundation/secrets.tf
# Key Vault secrets for NexusGames Platform microservices

# -------------------------------------------------------------------------
# Random Password Generation
# -------------------------------------------------------------------------
# Generate secure random strings for secrets
# -------------------------------------------------------------------------

resource "random_password" "jwt_secret" {
  length  = 64
  special = false
}

resource "random_password" "jwt_refresh_secret" {
  length  = 64
  special = false
}

resource "random_password" "encryption_master_key" {
  length  = 64
  special = false
}

resource "random_password" "internal_api_key" {
  length  = 32
  special = false
}

resource "random_password" "redis_password" {
  length  = 32
  special = false
}

# -------------------------------------------------------------------------
# RBAC Propagation Wait
# -------------------------------------------------------------------------
# Azure RBAC role assignments can take up to 10 minutes to propagate.
# This sleep ensures the "Key Vault Secrets Officer" role is active
# before attempting to create secrets.
# -------------------------------------------------------------------------

resource "time_sleep" "wait_for_rbac" {
  depends_on = [module.key_vault]

  create_duration = "60s"
}

# -------------------------------------------------------------------------
# Key Vault Secrets
# -------------------------------------------------------------------------
# Store all application secrets in Key Vault
# -------------------------------------------------------------------------

resource "azurerm_key_vault_secret" "jwt_secret" {
  name         = "jwt-secret"
  value        = random_password.jwt_secret.result
  key_vault_id = module.key_vault.vault_id

  tags = local.common_tags

  depends_on = [time_sleep.wait_for_rbac]
}

resource "azurerm_key_vault_secret" "jwt_refresh_secret" {
  name         = "jwt-refresh-secret"
  value        = random_password.jwt_refresh_secret.result
  key_vault_id = module.key_vault.vault_id

  tags = local.common_tags

  depends_on = [time_sleep.wait_for_rbac]
}

resource "azurerm_key_vault_secret" "encryption_master_key" {
  name         = "encryption-master-key"
  value        = random_password.encryption_master_key.result
  key_vault_id = module.key_vault.vault_id

  tags = local.common_tags

  depends_on = [time_sleep.wait_for_rbac]
}

resource "azurerm_key_vault_secret" "internal_api_key" {
  name         = "internal-api-key"
  value        = random_password.internal_api_key.result
  key_vault_id = module.key_vault.vault_id

  tags = local.common_tags

  depends_on = [time_sleep.wait_for_rbac]
}

resource "azurerm_key_vault_secret" "redis_password" {
  name         = "redis-password"
  value        = random_password.redis_password.result
  key_vault_id = module.key_vault.vault_id

  tags = local.common_tags

  depends_on = [time_sleep.wait_for_rbac]
}

# PostgreSQL connection string (set after layer1-data runs)
# This will be populated via pipeline or manually after PostgreSQL is created
resource "azurerm_key_vault_secret" "postgres_connection_string" {
  name         = "postgres-connection-string"
  value        = "postgresql://${var.postgres_admin_username}:REPLACE_PASSWORD@nexusgames-${var.environment}-psql.postgres.database.azure.com:5432/postgres?sslmode=require"
  key_vault_id = module.key_vault.vault_id

  tags = local.common_tags

  depends_on = [time_sleep.wait_for_rbac]

  lifecycle {
    ignore_changes = [value] # Password managed separately
  }
}
