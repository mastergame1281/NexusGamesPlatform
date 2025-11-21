#Requires -Version 7.0

<#
.SYNOPSIS
    Cleans up Azure resources for NexusGames staging environment.

.DESCRIPTION
    Deletes all Azure resources:
    - AKS cluster
    - Azure Container Registry
    - PostgreSQL server
    - Resource group (optional)
#>

[CmdletBinding()]
param(
    [switch]$DeleteResourceGroup,
    [switch]$Force
)

$ErrorActionPreference = "Stop"

$resourceGroup = "nexusgames-staging-rg"
$aksCluster = "nexusgames-staging-aks"
$acrName = "nexusgamesstaging"
$postgresServer = "nexusgames-staging-db"

Write-Host "========================================" -ForegroundColor Red
Write-Host "Azure Cleanup - NexusGames Staging" -ForegroundColor Red
Write-Host "========================================`n" -ForegroundColor Red

Write-Host "This will delete:" -ForegroundColor Yellow
Write-Host "  - AKS Cluster: $aksCluster"
Write-Host "  - ACR: $acrName"
Write-Host "  - PostgreSQL: $postgresServer"
if ($DeleteResourceGroup) {
    Write-Host "  - Resource Group: $resourceGroup (ALL RESOURCES)" -ForegroundColor Red
}
Write-Host ""

if (-not $Force) {
    $confirm = Read-Host "Are you sure? Type 'DELETE' to confirm"
    if ($confirm -ne "DELETE") {
        Write-Host "✗ Cleanup cancelled" -ForegroundColor Yellow
        exit 0
    }
}

Write-Host "`nStarting cleanup...`n" -ForegroundColor Yellow

if ($DeleteResourceGroup) {
    Write-Host "[1/1] Deleting resource group (this will delete all resources)..." -ForegroundColor Yellow
    az group delete --name $resourceGroup --yes --no-wait
    Write-Host "✓ Resource group deletion initiated" -ForegroundColor Green
    Write-Host "`nNote: Deletion runs in background and may take 10-15 minutes" -ForegroundColor Gray
} else {
    # Delete AKS cluster
    Write-Host "[1/3] Deleting AKS cluster..." -ForegroundColor Yellow
    $aksExists = az aks show --name $aksCluster --resource-group $resourceGroup 2>&1
    if ($LASTEXITCODE -eq 0) {
        az aks delete --name $aksCluster --resource-group $resourceGroup --yes --no-wait
        Write-Host "✓ AKS cluster deletion initiated" -ForegroundColor Green
    } else {
        Write-Host "⚠ AKS cluster not found" -ForegroundColor Gray
    }

    # Delete PostgreSQL
    Write-Host "`n[2/3] Deleting PostgreSQL server..." -ForegroundColor Yellow
    $pgExists = az postgres flexible-server show --name $postgresServer --resource-group $resourceGroup 2>&1
    if ($LASTEXITCODE -eq 0) {
        az postgres flexible-server delete --name $postgresServer --resource-group $resourceGroup --yes
        Write-Host "✓ PostgreSQL server deleted" -ForegroundColor Green
    } else {
        Write-Host "⚠ PostgreSQL server not found" -ForegroundColor Gray
    }

    # Delete ACR
    Write-Host "`n[3/3] Deleting Container Registry..." -ForegroundColor Yellow
    $acrExists = az acr show --name $acrName --resource-group $resourceGroup 2>&1
    if ($LASTEXITCODE -eq 0) {
        az acr delete --name $acrName --resource-group $resourceGroup --yes
        Write-Host "✓ Container Registry deleted" -ForegroundColor Green
    } else {
        Write-Host "⚠ Container Registry not found" -ForegroundColor Gray
    }
}

# Delete local credentials file
$credFile = ".\azure-credentials.env"
if (Test-Path $credFile) {
    Remove-Item $credFile -Force
    Write-Host "`n✓ Deleted local credentials file" -ForegroundColor Green
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Cleanup Complete!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Cyan

if (-not $DeleteResourceGroup) {
    Write-Host "Resource group '$resourceGroup' still exists" -ForegroundColor Yellow
    Write-Host "To delete it, run: .\cleanup.ps1 -DeleteResourceGroup`n"
}
