#!/bin/bash
# Vault Initialization and Configuration Script
# This script initializes Vault, configures auth methods, secrets engines, and policies

set -e

VAULT_ADDR=${VAULT_ADDR:-"https://vault.nexusgames.io"}
VAULT_NAMESPACE=${VAULT_NAMESPACE:-"security"}

echo "=== NexusGames Vault Initialization ==="
echo "Vault Address: $VAULT_ADDR"

# Check if Vault is initialized
if vault status | grep -q "Initialized.*true"; then
  echo "Vault is already initialized"
  read -p "Do you want to continue with configuration? (y/n) " -n 1 -r
  echo
  if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    exit 0
  fi
else
  echo "Initializing Vault with 5 key shares and 3 key threshold..."
  vault operator init \
    -key-shares=5 \
    -key-threshold=3 \
    -format=json > vault-keys.json

  echo "Vault initialized! Keys saved to vault-keys.json"
  echo "IMPORTANT: Store these keys securely and delete this file after distributing them"

  # Extract root token and unseal keys
  ROOT_TOKEN=$(cat vault-keys.json | jq -r '.root_token')
  UNSEAL_KEY_1=$(cat vault-keys.json | jq -r '.unseal_keys_b64[0]')
  UNSEAL_KEY_2=$(cat vault-keys.json | jq -r '.unseal_keys_b64[1]')
  UNSEAL_KEY_3=$(cat vault-keys.json | jq -r '.unseal_keys_b64[2]')

  echo "Unsealing Vault..."
  vault operator unseal $UNSEAL_KEY_1
  vault operator unseal $UNSEAL_KEY_2
  vault operator unseal $UNSEAL_KEY_3

  echo "Vault unsealed successfully!"

  # Login with root token
  vault login $ROOT_TOKEN
fi

# If not logged in, prompt for login
if ! vault token lookup &>/dev/null; then
  echo "Please login to Vault:"
  vault login
fi

echo "=== Configuring Auth Methods ==="

# Enable Kubernetes auth
echo "Enabling Kubernetes authentication..."
vault auth enable kubernetes || echo "Kubernetes auth already enabled"

# Configure Kubernetes auth
echo "Configuring Kubernetes auth..."
vault write auth/kubernetes/config \
  kubernetes_host="https://kubernetes.default.svc:443" \
  kubernetes_ca_cert=@/var/run/secrets/kubernetes.io/serviceaccount/ca.crt \
  token_reviewer_jwt=@/var/run/secrets/kubernetes.io/serviceaccount/token \
  disable_local_ca_jwt=false

# Enable userpass for human users
echo "Enabling userpass authentication..."
vault auth enable userpass || echo "Userpass auth already enabled"

# Enable AppRole for CI/CD
echo "Enabling AppRole authentication..."
vault auth enable approle || echo "AppRole auth already enabled"

echo "=== Configuring Secrets Engines ==="

# Enable KV v2 for application secrets
echo "Enabling KV v2 secrets engine..."
vault secrets enable -path=secret kv-v2 || echo "KV v2 already enabled"

# Enable database secrets engine
echo "Enabling database secrets engine..."
vault secrets enable database || echo "Database secrets already enabled"

# Configure PostgreSQL connection
echo "Configuring PostgreSQL database..."
vault write database/config/postgresql \
  plugin_name=postgresql-database-plugin \
  allowed_roles="gammatrix,casino,money,datahub,compliance" \
  connection_url="postgresql://{{username}}:{{password}}@postgres.data.svc.cluster.local:5432/nexusgames?sslmode=disable" \
  username="vaultadmin" \
  password="REPLACE_WITH_ACTUAL_PASSWORD"

# Create database roles
echo "Creating database roles..."
vault write database/roles/gammatrix \
  db_name=postgresql \
  creation_statements="CREATE ROLE \"{{name}}\" WITH LOGIN PASSWORD '{{password}}' VALID UNTIL '{{expiration}}'; \
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO \"{{name}}\";" \
  default_ttl="1h" \
  max_ttl="24h"

vault write database/roles/casino \
  db_name=postgresql \
  creation_statements="CREATE ROLE \"{{name}}\" WITH LOGIN PASSWORD '{{password}}' VALID UNTIL '{{expiration}}'; \
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA casino TO \"{{name}}\";" \
  default_ttl="1h" \
  max_ttl="24h"

vault write database/roles/money \
  db_name=postgresql \
  creation_statements="CREATE ROLE \"{{name}}\" WITH LOGIN PASSWORD '{{password}}' VALID UNTIL '{{expiration}}'; \
    GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA payments TO \"{{name}}\";" \
  default_ttl="30m" \
  max_ttl="2h"

# Enable Transit secrets engine for encryption
echo "Enabling Transit secrets engine..."
vault secrets enable transit || echo "Transit already enabled"

# Create encryption keys
echo "Creating encryption keys..."
vault write -f transit/keys/payment-data type=aes256-gcm96
vault write -f transit/keys/user-data type=aes256-gcm96
vault write -f transit/keys/session-data type=aes256-gcm96

# Enable PKI secrets engine for certificates
echo "Enabling PKI secrets engine..."
vault secrets enable pki || echo "PKI already enabled"

# Configure PKI
vault secrets tune -max-lease-ttl=87600h pki
vault write pki/root/generate/internal \
  common_name="nexusgames.io" \
  ttl=87600h

vault write pki/config/urls \
  issuing_certificates="$VAULT_ADDR/v1/pki/ca" \
  crl_distribution_points="$VAULT_ADDR/v1/pki/crl"

# Create PKI roles
vault write pki/roles/nexusgames-dot-io \
  allowed_domains="nexusgames.io,*.nexusgames.io" \
  allow_subdomains=true \
  max_ttl="720h"

# Enable AWS secrets engine (optional)
echo "Enabling AWS secrets engine..."
vault secrets enable aws || echo "AWS secrets already enabled"

echo "=== Configuring Policies ==="

# Write policies
echo "Creating policies..."
vault policy write gammatrix-policy /vault/policies/nexusgames-policy.hcl
vault policy write casino-policy /vault/policies/nexusgames-policy.hcl
vault policy write money-policy /vault/policies/nexusgames-policy.hcl
vault policy write devops-policy /vault/policies/nexusgames-policy.hcl

# Create Kubernetes auth roles
echo "Creating Kubernetes auth roles..."
vault write auth/kubernetes/role/gammatrix \
  bound_service_account_names=gammatrix-core \
  bound_service_account_namespaces=nexusgames-prod \
  policies=gammatrix-policy \
  ttl=1h

vault write auth/kubernetes/role/casino \
  bound_service_account_names=casino-engine \
  bound_service_account_namespaces=nexusgames-prod \
  policies=casino-policy \
  ttl=1h

vault write auth/kubernetes/role/money \
  bound_service_account_names=money-matrix \
  bound_service_account_namespaces=nexusgames-prod \
  policies=money-policy \
  ttl=30m

vault write auth/kubernetes/role/datahub \
  bound_service_account_names=data-hub \
  bound_service_account_namespaces=nexusgames-prod \
  policies=datahub-policy \
  ttl=1h

echo "=== Migrating Secrets ==="

# Migrate secrets from Kubernetes to Vault
echo "Migrating PostgreSQL credentials..."
vault kv put secret/database/postgres \
  username="nexusgames" \
  password="$(kubectl get secret postgres-credentials -n data -o jsonpath='{.data.password}' | base64 -d)" \
  connection_string="$(kubectl get secret postgres-credentials -n data -o jsonpath='{.data.connection-string}' | base64 -d)"

echo "Migrating Redis credentials..."
vault kv put secret/cache/redis \
  password="$(kubectl get secret redis-credentials -n data -o jsonpath='{.data.password}' | base64 -d)" \
  connection_string="$(kubectl get secret redis-credentials -n data -o jsonpath='{.data.connection-string}' | base64 -d)"

echo "Migrating Elasticsearch credentials..."
vault kv put secret/logging/elasticsearch \
  username="elastic" \
  password="$(kubectl get secret elasticsearch-credentials -n logging -o jsonpath='{.data.password}' | base64 -d)"

echo "=== Enabling Audit Logging ==="

# Enable file audit device
vault audit enable file file_path=/vault/audit/vault_audit.log || echo "Audit already enabled"

# Enable syslog audit device (optional)
# vault audit enable syslog tag="vault" facility="LOCAL7"

echo "=== Vault Configuration Complete ==="
echo ""
echo "Next steps:"
echo "1. Distribute unseal keys to key holders"
echo "2. Revoke root token and create admin users"
echo "3. Configure Vault CSI driver in Kubernetes"
echo "4. Update application deployments to use Vault"
echo "5. Delete vault-keys.json securely"
echo ""
echo "Important files:"
echo "- vault-keys.json (DELETE after distributing keys)"
echo "- Policies: /vault/policies/"
echo "- Audit logs: /vault/audit/vault_audit.log"
