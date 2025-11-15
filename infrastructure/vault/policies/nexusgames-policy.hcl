# NexusGames Vault Policies

# Policy for GamMatrix Core service
path "secret/data/gammatrix/*" {
  capabilities = ["read", "list"]
}

path "database/creds/gammatrix" {
  capabilities = ["read"]
}

path "pki/issue/gammatrix" {
  capabilities = ["create", "update"]
}

# Policy for Casino Engine service
path "secret/data/casino/*" {
  capabilities = ["read", "list"]
}

path "database/creds/casino" {
  capabilities = ["read"]
}

path "secret/data/game-providers/*" {
  capabilities = ["read", "list"]
}

# Policy for Money Matrix service (strict)
path "secret/data/payments/*" {
  capabilities = ["read", "list"]
}

path "secret/data/payment-gateways/*" {
  capabilities = ["read", "list"]
}

path "database/creds/money" {
  capabilities = ["read"]
}

path "pki/issue/payments" {
  capabilities = ["create", "update"]
}

path "transit/encrypt/payment-data" {
  capabilities = ["update"]
}

path "transit/decrypt/payment-data" {
  capabilities = ["update"]
}

# Policy for Data Hub service
path "secret/data/datahub/*" {
  capabilities = ["read", "list"]
}

path "database/creds/datahub" {
  capabilities = ["read"]
}

path "secret/data/analytics/*" {
  capabilities = ["read", "list"]
}

# Policy for Compliance Engine
path "secret/data/compliance/*" {
  capabilities = ["read", "list"]
}

path "secret/data/audit/*" {
  capabilities = ["read", "list", "create", "update"]
}

path "database/creds/compliance" {
  capabilities = ["read"]
}

# Policy for DevOps team (admin)
path "secret/*" {
  capabilities = ["create", "read", "update", "delete", "list"]
}

path "sys/mounts/*" {
  capabilities = ["create", "read", "update", "delete", "list"]
}

path "sys/auth/*" {
  capabilities = ["create", "read", "update", "delete", "sudo"]
}

path "sys/policies/*" {
  capabilities = ["create", "read", "update", "delete", "list"]
}

path "database/*" {
  capabilities = ["create", "read", "update", "delete", "list"]
}

# Policy for CI/CD (GitHub Actions)
path "secret/data/ci-cd/*" {
  capabilities = ["read", "list"]
}

path "pki/issue/ci-cd" {
  capabilities = ["create", "update"]
}

# Policy for monitoring (Prometheus, Grafana)
path "secret/data/monitoring/*" {
  capabilities = ["read", "list"]
}

# Read-only policy for auditors
path "secret/metadata/*" {
  capabilities = ["list"]
}

path "sys/audit" {
  capabilities = ["read", "list"]
}

path "sys/health" {
  capabilities = ["read"]
}
