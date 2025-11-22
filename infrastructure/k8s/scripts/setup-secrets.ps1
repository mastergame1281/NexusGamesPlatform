#Requires -Version 7.0

<#
.SYNOPSIS
    Sets up Kubernetes secrets for NexusGames staging environment.

.DESCRIPTION
    Creates secrets for:
    - Kong PostgreSQL database credentials
    - Per-service application database secrets
    - ACR pull credentials (if needed)
#>

[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Kubernetes Secrets Setup" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# Check kubectl
Write-Host "[1/4] Checking kubectl..." -ForegroundColor Yellow
try {
    kubectl version --client --short 2>&1 | Out-Null
    $context = kubectl config current-context 2>&1
    Write-Host "✓ kubectl configured (context: $context)" -ForegroundColor Green
} catch {
    Write-Host "✗ kubectl not found or not configured" -ForegroundColor Red
    exit 1
}

# Load credentials if available
$credFile = ".\azure-credentials.env"
$postgresHost = ""
$postgresUser = ""
$postgresPassword = ""

if (Test-Path $credFile) {
    Write-Host "`n[2/4] Loading credentials from $credFile..." -ForegroundColor Yellow
    Get-Content $credFile | ForEach-Object {
        if ($_ -match '^POSTGRES_HOST=(.+)$') { $postgresHost = $Matches[1] }
        if ($_ -match '^POSTGRES_USER=(.+)$') { $postgresUser = $Matches[1] }
        if ($_ -match '^POSTGRES_PASSWORD=(.+)$') { $postgresPassword = $Matches[1] }
    }
    Write-Host "✓ Credentials loaded" -ForegroundColor Green
} else {
    Write-Host "`n[2/4] No credentials file found, prompting for input..." -ForegroundColor Yellow
}

# Prompt for Kong database password
Write-Host "`n[3/4] Kong Database Credentials" -ForegroundColor Yellow
if ([string]::IsNullOrEmpty($postgresPassword)) {
    $kongDbPasswordSecure = Read-Host "Enter Kong PostgreSQL password" -AsSecureString
    $kongDbPassword = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($kongDbPasswordSecure)
    )
} else {
    $kongDbPassword = $postgresPassword
    Write-Host "Using password from credentials file" -ForegroundColor Gray
}

# Prompt for app database connection string
Write-Host "`n[4/4] Application Database Connection String" -ForegroundColor Yellow
if ([string]::IsNullOrEmpty($postgresHost)) {
    $appDbHost = Read-Host "Enter PostgreSQL host (e.g., nexusgames-staging-db.postgres.database.azure.com)"
    $appDbUser = Read-Host "Enter PostgreSQL username"
    $appDbPasswordSecure = Read-Host "Enter PostgreSQL password" -AsSecureString
    $appDbPassword = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($appDbPasswordSecure)
    )
} else {
    $appDbHost = $postgresHost
    $appDbUser = $postgresUser
    $appDbPassword = $postgresPassword
    Write-Host "Using credentials from file" -ForegroundColor Gray
}

# Create namespaces
Write-Host "`nCreating namespaces..." -ForegroundColor Yellow
kubectl create namespace gateway --dry-run=client -o yaml | kubectl apply -f - 2>&1 | Out-Null
kubectl create namespace data --dry-run=client -o yaml | kubectl apply -f - 2>&1 | Out-Null
kubectl create namespace applications --dry-run=client -o yaml | kubectl apply -f - 2>&1 | Out-Null
Write-Host "✓ Namespaces created" -ForegroundColor Green

# Create Kong PostgreSQL secret
Write-Host "`nCreating Kong PostgreSQL secret..." -ForegroundColor Yellow
kubectl create secret generic kong-postgres-secret `
    --from-literal=password="$kongDbPassword" `
    --namespace=gateway `
    --dry-run=client -o yaml | kubectl apply -f - 2>&1 | Out-Null
Write-Host "✓ Kong PostgreSQL secret created in 'gateway' namespace" -ForegroundColor Green

# Create per-service database secrets
Write-Host "`nCreating per-service database secrets..." -ForegroundColor Yellow

# Define service database mappings
$services = @(
    @{ name = "bonus-engine"; db = "bonus_engine" },
    @{ name = "casino-engine"; db = "casino_engine" },
    @{ name = "gammatrix-core"; db = "gammatrix" },
    @{ name = "money-matrix"; db = "moneymatrix" },
    @{ name = "partner-matrix"; db = "partnermatrix" },
    @{ name = "data-hub"; db = "datahub" },
    @{ name = "white-label-engine"; db = "white_label_engine" }
)

foreach ($svc in $services) {
    $secretName = "$($svc.name)-db-secret"
    $dbName = $svc.db
    $connString = "postgresql://${appDbUser}:${appDbPassword}@${appDbHost}:5432/${dbName}?sslmode=require"

    kubectl create secret generic $secretName `
        --from-literal=DB_HOST="$appDbHost" `
        --from-literal=DB_PORT="5432" `
        --from-literal=DB_USER="$appDbUser" `
        --from-literal=DB_PASSWORD="$appDbPassword" `
        --from-literal=DB_NAME="$dbName" `
        --from-literal=DB_SSL="true" `
        --from-literal=DB_DATABASE="$dbName" `
        --from-literal=DATABASE_URL="$connString" `
        --namespace=applications `
        --dry-run=client -o yaml | kubectl apply -f - 2>&1 | Out-Null

    Write-Host "  Created secret: $secretName" -ForegroundColor Green
}

Write-Host "✓ Per-service database secrets created in 'applications' namespace" -ForegroundColor Green

# Verify secrets
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Secrets Created Successfully!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Cyan

Write-Host "Gateway namespace secrets:" -ForegroundColor Yellow
kubectl get secrets -n gateway | Select-String "kong-postgres-secret"

Write-Host "`nApplications namespace secrets:" -ForegroundColor Yellow
kubectl get secrets -n applications | Select-String "db-secret"

Write-Host "`n✓ Secrets setup complete" -ForegroundColor Green
Write-Host "`nNext steps:" -ForegroundColor Cyan
Write-Host "  1. Deploy Kong: kubectl apply -k infrastructure/k8s/base/gateway/"
Write-Host "  2. Deploy services: kubectl apply -k infrastructure/k8s/overlays/staging/"
Write-Host "  3. Or run: .\deploy.ps1`n"
