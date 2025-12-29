# infrastructure/terraform/layers/layer2-compute/workload-identity.tf
# Workload Identity configuration for Key Vault access from AKS pods

# -------------------------------------------------------------------------
# User Assigned Managed Identity
# -------------------------------------------------------------------------
# This identity will be used by pods to access Azure Key Vault
# -------------------------------------------------------------------------

resource "azurerm_user_assigned_identity" "workload" {
  name                = "${local.resource_prefix}-workload-id"
  resource_group_name = local.foundation.resource_group_name
  location            = var.location

  tags = local.common_tags
}

# -------------------------------------------------------------------------
# Federated Identity Credential
# -------------------------------------------------------------------------
# Links the Kubernetes Service Account to the Azure Managed Identity
# Allows pods with the service account to get Azure AD tokens
# -------------------------------------------------------------------------

resource "azurerm_federated_identity_credential" "workload" {
  name                = "${local.resource_prefix}-federated-cred"
  resource_group_name = local.foundation.resource_group_name
  parent_id           = azurerm_user_assigned_identity.workload.id

  # The OIDC issuer URL from the AKS cluster
  issuer = module.aks.oidc_issuer_url

  # Subject must match the service account in Kubernetes
  # Format: system:serviceaccount:<namespace>:<service-account-name>
  subject = "system:serviceaccount:applications:nexusgames-sa"

  # Audience for the federated token
  audience = ["api://AzureADTokenExchange"]
}

# -------------------------------------------------------------------------
# Key Vault Access Policy
# -------------------------------------------------------------------------
# Grant the workload identity access to read secrets from Key Vault
# Note: Requires User Access Administrator role on pipeline SP
# Set enable_aks_role_assignments = false if SP lacks this permission
# -------------------------------------------------------------------------

resource "azurerm_role_assignment" "workload_keyvault_secrets_user" {
  count = var.enable_aks_role_assignments ? 1 : 0

  scope                = local.foundation.key_vault_id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.workload.principal_id

  skip_service_principal_aad_check = true
}

# -------------------------------------------------------------------------
# Outputs
# -------------------------------------------------------------------------

output "workload_identity_client_id" {
  description = "Client ID of the workload identity (use in SecretProviderClass)"
  value       = azurerm_user_assigned_identity.workload.client_id
}

output "workload_identity_tenant_id" {
  description = "Tenant ID (use in SecretProviderClass)"
  value       = azurerm_user_assigned_identity.workload.tenant_id
}
