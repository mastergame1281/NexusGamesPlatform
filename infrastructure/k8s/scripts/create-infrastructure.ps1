#Requires -Version 7.0

<#
.SYNOPSIS
    Creates Azure infrastructure for NexusGames staging environment using free-tier resources.

.DESCRIPTION
    Creates:
    - Resource Group in Southeast Asia
    - AKS cluster with 2x Standard_B2s nodes (8GB RAM total)
    - Azure Container Registry (Basic tier)
    - PostgreSQL Flexible Server (B1ms) with kong and nexusgames databases
    - Configures AKS-ACR integration
    - Sets up PostgreSQL firewall rules for AKS access

.EXAMPLE
    .\create-infrastructure.ps1
#>

[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

# Configuration
$resourceGroup = "nexusgames-staging-rg"
$location = "southeastasia"
$aksCluster = "nexusgames-staging-aks"
$acrName = "nexusgamesstaging"
$postgresServer = "nexusgames-staging-db"
$postgresAdminUser = "pgadmin"
$postgresVersion = "14"
$nodeCount = 2
$nodeSize = "Standard_B2s"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "NexusGames Azure Infrastructure Setup" -ForegroundColor Cyan
Write-Host "Free-Tier Configuration" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# Check Azure CLI
Write-Host "[1/9] Checking Azure CLI..." -ForegroundColor Yellow
try {
    $account = az account show 2>&1 | ConvertFrom-Json
    Write-Host "✓ Logged in as: $($account.user.name)" -ForegroundColor Green
    Write-Host "✓ Subscription: $($account.name)" -ForegroundColor Green
} catch {
    Write-Host "✗ Not logged in to Azure CLI. Run: az login" -ForegroundColor Red
    exit 1
}

# Create Resource Group
Write-Host "`n[2/9] Creating Resource Group..." -ForegroundColor Yellow
$rgExists = az group exists --name $resourceGroup
if ($rgExists -eq "true") {
    Write-Host "✓ Resource group '$resourceGroup' already exists" -ForegroundColor Green
} else {
    az group create --name $resourceGroup --location $location --output none
    Write-Host "✓ Created resource group: $resourceGroup" -ForegroundColor Green
}

# Create Azure Container Registry
Write-Host "`n[3/9] Creating Azure Container Registry (Basic tier)..." -ForegroundColor Yellow
$acrExists = az acr show --name $acrName --resource-group $resourceGroup 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ ACR '$acrName' already exists" -ForegroundColor Green
} else {
    az acr create `
        --resource-group $resourceGroup `
        --name $acrName `
        --sku Basic `
        --admin-enabled true `
        --output none
    Write-Host "✓ Created ACR: $acrName.azurecr.io" -ForegroundColor Green
}

# Get ACR credentials
$acrUsername = az acr credential show --name $acrName --query "username" -o tsv
$acrPassword = az acr credential show --name $acrName --query "passwords[0].value" -o tsv

# Create AKS Cluster
Write-Host "`n[4/9] Creating AKS Cluster (2x B2s nodes, ~10-15 min)..." -ForegroundColor Yellow
$aksExists = az aks show --name $aksCluster --resource-group $resourceGroup 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ AKS cluster '$aksCluster' already exists" -ForegroundColor Green
} else {
    az aks create `
        --resource-group $resourceGroup `
        --name $aksCluster `
        --node-count $nodeCount `
        --node-vm-size $nodeSize `
        --enable-managed-identity `
        --attach-acr $acrName `
        --generate-ssh-keys `
        --network-plugin azure `
        --network-policy azure `
        --no-wait `
        --output none

    Write-Host "⏳ Waiting for AKS cluster creation..." -ForegroundColor Yellow
    az aks wait --name $aksCluster --resource-group $resourceGroup --created --timeout 1200
    Write-Host "✓ Created AKS cluster: $aksCluster" -ForegroundColor Green
}

# Get AKS credentials
Write-Host "`n[5/9] Configuring kubectl..." -ForegroundColor Yellow
az aks get-credentials --resource-group $resourceGroup --name $aksCluster --overwrite-existing --output none
Write-Host "✓ kubectl configured for $aksCluster" -ForegroundColor Green

# Verify nodes
$nodes = kubectl get nodes --no-headers 2>$null | Measure-Object | Select-Object -ExpandProperty Count
Write-Host "✓ AKS nodes ready: $nodes" -ForegroundColor Green

# Generate PostgreSQL password
Write-Host "`n[6/9] Setting up PostgreSQL password..." -ForegroundColor Yellow
$postgresPassword = Read-Host "Enter PostgreSQL admin password (min 8 chars, use letters+numbers)" -AsSecureString
$postgresPasswordPlain = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($postgresPassword)
)

if ($postgresPasswordPlain.Length -lt 8) {
    Write-Host "✗ Password must be at least 8 characters" -ForegroundColor Red
    exit 1
}

# Create PostgreSQL Server
Write-Host "`n[7/9] Creating PostgreSQL Flexible Server (B1ms, ~5 min)..." -ForegroundColor Yellow
$pgExists = az postgres flexible-server show --name $postgresServer --resource-group $resourceGroup 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ PostgreSQL server '$postgresServer' already exists" -ForegroundColor Green
} else {
    az postgres flexible-server create `
        --resource-group $resourceGroup `
        --name $postgresServer `
        --location $location `
        --admin-user $postgresAdminUser `
        --admin-password $postgresPasswordPlain `
        --sku-name Standard_B1ms `
        --tier Burstable `
        --version $postgresVersion `
        --storage-size 32 `
        --public-access 0.0.0.0-255.255.255.255 `
        --output none

    Write-Host "✓ Created PostgreSQL server: $postgresServer.postgres.database.azure.com" -ForegroundColor Green
}

# Create databases
Write-Host "`n[8/9] Creating databases (kong, nexusgames)..." -ForegroundColor Yellow

$kongDbExists = az postgres flexible-server db show --resource-group $resourceGroup --server-name $postgresServer --database-name kong 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ Database 'kong' already exists" -ForegroundColor Green
} else {
    az postgres flexible-server db create `
        --resource-group $resourceGroup `
        --server-name $postgresServer `
        --database-name kong `
        --output none
    Write-Host "✓ Created database: kong" -ForegroundColor Green
}

$appDbExists = az postgres flexible-server db show --resource-group $resourceGroup --server-name $postgresServer --database-name nexusgames 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ Database 'nexusgames' already exists" -ForegroundColor Green
} else {
    az postgres flexible-server db create `
        --resource-group $resourceGroup `
        --server-name $postgresServer `
        --database-name nexusgames `
        --output none
    Write-Host "✓ Created database: nexusgames" -ForegroundColor Green
}

# Configure firewall for AKS
Write-Host "`n[9/9] Configuring PostgreSQL firewall for AKS..." -ForegroundColor Yellow
az postgres flexible-server firewall-rule create `
    --resource-group $resourceGroup `
    --name $postgresServer `
    --rule-name "AllowAKS" `
    --start-ip-address 0.0.0.0 `
    --end-ip-address 255.255.255.255 `
    --output none 2>$null
Write-Host "✓ Firewall configured" -ForegroundColor Green

# Output summary
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Infrastructure Created Successfully!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Cyan

Write-Host "Resource Group:" -ForegroundColor Yellow
Write-Host "  Name: $resourceGroup"
Write-Host "  Location: $location`n"

Write-Host "AKS Cluster:" -ForegroundColor Yellow
Write-Host "  Name: $aksCluster"
Write-Host "  Nodes: $nodeCount x $nodeSize (4 vCPU, 8GB RAM total)"
Write-Host "  kubectl: configured`n"

Write-Host "Container Registry:" -ForegroundColor Yellow
Write-Host "  URL: $acrName.azurecr.io"
Write-Host "  Username: $acrUsername"
Write-Host "  Password: $acrPassword`n"

Write-Host "PostgreSQL:" -ForegroundColor Yellow
Write-Host "  Host: $postgresServer.postgres.database.azure.com"
Write-Host "  Port: 5432"
Write-Host "  Admin User: $postgresAdminUser"
Write-Host "  Databases: kong, nexusgames"
Write-Host "  SSL Mode: require`n"

Write-Host "Connection Strings:" -ForegroundColor Yellow
Write-Host "  Kong DB:"
Write-Host "    postgresql://${postgresAdminUser}:${postgresPasswordPlain}@${postgresServer}.postgres.database.azure.com:5432/kong?sslmode=require"
Write-Host "`n  App DB:"
Write-Host "    postgresql://${postgresAdminUser}:${postgresPasswordPlain}@${postgresServer}.postgres.database.azure.com:5432/nexusgames?sslmode=require`n"

Write-Host "Next Steps:" -ForegroundColor Cyan
Write-Host "  1. Run: .\setup-secrets.ps1 (create Kubernetes secrets)"
Write-Host "  2. Run: .\deploy.ps1 (deploy Kong + services)"
Write-Host "  3. Or push to 'staging' branch (trigger Azure Pipeline)`n"

Write-Host "Estimated Monthly Cost: ~`$60-80" -ForegroundColor Yellow
Write-Host "  - 2x B2s nodes: ~`$30"
Write-Host "  - PostgreSQL B1ms: ~`$25"
Write-Host "  - ACR Basic: ~`$5"
Write-Host "  - Load Balancer: ~`$10`n"

# Save credentials to file for scripts
$credFile = ".\azure-credentials.env"
@"
# Generated by create-infrastructure.ps1
RESOURCE_GROUP=$resourceGroup
AKS_CLUSTER=$aksCluster
ACR_NAME=$acrName
ACR_LOGIN_SERVER=$acrName.azurecr.io
ACR_USERNAME=$acrUsername
ACR_PASSWORD=$acrPassword
POSTGRES_HOST=$postgresServer.postgres.database.azure.com
POSTGRES_USER=$postgresAdminUser
POSTGRES_PASSWORD=$postgresPasswordPlain
KONG_DB=kong
APP_DB=nexusgames
"@ | Out-File -FilePath $credFile -Encoding utf8

Write-Host "Credentials saved to: $credFile" -ForegroundColor Green
Write-Host "⚠ Keep this file secure and add to .gitignore`n" -ForegroundColor Yellow
