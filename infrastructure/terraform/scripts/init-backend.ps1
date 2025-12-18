# Terraform Backend Initialization Script (PowerShell)
# Creates Azure Storage Account for remote state management

<#
.SYNOPSIS
    Initializes Azure Storage backend for Terraform state management.

.DESCRIPTION
    This script creates the necessary Azure resources for storing Terraform state:
    - Resource Group for state management
    - Storage Account with encryption and security
    - Blob container for state files
    - Configures versioning and soft delete

.PARAMETER ResourceGroup
    Name of the resource group for Terraform state. Default: nexusgames-tfstate-rg

.PARAMETER StorageAccount
    Name of the storage account. Default: nexusgamestfstate

.PARAMETER ContainerName
    Name of the blob container. Default: tfstate

.PARAMETER Location
    Azure region for resources. Default: eastus

.EXAMPLE
    .\init-backend.ps1

.EXAMPLE
    .\init-backend.ps1 -ResourceGroup "my-tfstate-rg" -Location "westus2"
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory=$false)]
    [string]$ResourceGroup = "nexusgames-tfstate-rg",

    [Parameter(Mandatory=$false)]
    [string]$StorageAccount = "nexusgamestfstate",

    [Parameter(Mandatory=$false)]
    [string]$ContainerName = "tfstate",

    [Parameter(Mandatory=$false)]
    [string]$Location = "eastus"
)

# ============================================================================
# Configuration
# ============================================================================

$ErrorActionPreference = "Stop"
$InformationPreference = "Continue"

$Tags = @{
    Project = "NexusGames"
    ManagedBy = "Terraform"
    Purpose = "StateManagement"
}

# ============================================================================
# Helper Functions
# ============================================================================

function Write-InfoLog {
    param([string]$Message)
    Write-Host "[INFO] $Message" -ForegroundColor Blue
}

function Write-SuccessLog {
    param([string]$Message)
    Write-Host "[SUCCESS] $Message" -ForegroundColor Green
}

function Write-WarningLog {
    param([string]$Message)
    Write-Host "[WARNING] $Message" -ForegroundColor Yellow
}

function Write-ErrorLog {
    param([string]$Message)
    Write-Host "[ERROR] $Message" -ForegroundColor Red
}

function Test-AzureCLI {
    Write-InfoLog "Checking Azure CLI installation"

    if (-not (Get-Command az -ErrorAction SilentlyContinue)) {
        Write-ErrorLog "Azure CLI is not installed. Please install it first."
        Write-Host "Download from: https://aka.ms/installazurecliwindows"
        exit 1
    }

    Write-SuccessLog "Azure CLI found"
}

function Test-AzureLogin {
    Write-InfoLog "Checking Azure login status"

    try {
        $null = az account show 2>&1
        Write-SuccessLog "Logged in to Azure"
    }
    catch {
        Write-ErrorLog "Not logged in to Azure. Please run 'az login' first."
        exit 1
    }
}

function Test-StorageAccountName {
    Write-InfoLog "Validating storage account name"

    if ($StorageAccount -notmatch '^[a-z0-9]{3,24}$') {
        Write-ErrorLog "Storage account name must be 3-24 characters, lowercase letters and numbers only"
        exit 1
    }

    Write-SuccessLog "Storage account name is valid"
}

# ============================================================================
# Main Functions
# ============================================================================

function New-TerraformResourceGroup {
    Write-InfoLog "Creating resource group: $ResourceGroup"

    $existingRg = az group show --name $ResourceGroup 2>$null | ConvertFrom-Json

    if ($existingRg) {
        Write-WarningLog "Resource group already exists, skipping creation"
    }
    else {
        $tagString = ($Tags.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join " "

        az group create `
            --name $ResourceGroup `
            --location $Location `
            --tags $tagString | Out-Null

        Write-SuccessLog "Resource group created: $ResourceGroup"
    }
}

function New-TerraformStorageAccount {
    Write-InfoLog "Creating storage account: $StorageAccount"

    $existingSa = az storage account show `
        --name $StorageAccount `
        --resource-group $ResourceGroup 2>$null | ConvertFrom-Json

    if ($existingSa) {
        Write-WarningLog "Storage account already exists, skipping creation"
    }
    else {
        $tagString = ($Tags.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join " "

        az storage account create `
            --name $StorageAccount `
            --resource-group $ResourceGroup `
            --location $Location `
            --sku Standard_LRS `
            --kind StorageV2 `
            --encryption-services blob `
            --min-tls-version TLS1_2 `
            --allow-blob-public-access false `
            --https-only true `
            --tags $tagString | Out-Null

        Write-SuccessLog "Storage account created: $StorageAccount"
    }
}

function Set-StorageSecurity {
    Write-InfoLog "Configuring storage account security settings"

    # Enable blob soft delete and versioning
    az storage account blob-service-properties update `
        --account-name $StorageAccount `
        --enable-delete-retention true `
        --delete-retention-days 7 `
        --enable-versioning true | Out-Null

    Write-SuccessLog "Soft delete and versioning enabled"
}

function New-StateContainer {
    Write-InfoLog "Creating blob container: $ContainerName"

    # Get storage account key
    $accountKey = (az storage account keys list `
        --resource-group $ResourceGroup `
        --account-name $StorageAccount `
        --query '[0].value' -o tsv)

    $existingContainer = az storage container show `
        --name $ContainerName `
        --account-name $StorageAccount `
        --account-key $accountKey 2>$null | ConvertFrom-Json

    if ($existingContainer) {
        Write-WarningLog "Container already exists, skipping creation"
    }
    else {
        az storage container create `
            --name $ContainerName `
            --account-name $StorageAccount `
            --account-key $accountKey `
            --public-access off | Out-Null

        Write-SuccessLog "Container created: $ContainerName"
    }
}

function Show-BackendConfiguration {
    Write-InfoLog "Generating backend configuration"

    Write-Host ""
    Write-Host "╔════════════════════════════════════════════════════════════╗" -ForegroundColor Green
    Write-Host "║        Terraform Backend Configuration                     ║" -ForegroundColor Green
    Write-Host "╚════════════════════════════════════════════════════════════╝" -ForegroundColor Green
    Write-Host ""
    Write-Host "Add this to your backend.tf file:" -ForegroundColor White
    Write-Host ""

    $backendConfig = @"
terraform {
  backend "azurerm" {
    resource_group_name  = "$ResourceGroup"
    storage_account_name = "$StorageAccount"
    container_name       = "$ContainerName"
    key                  = "environment/terraform.tfstate"
  }
}
"@

    Write-Host $backendConfig -ForegroundColor Yellow
    Write-Host ""
    Write-Host "To initialize Terraform with this backend:" -ForegroundColor White
    Write-Host ""

    $initCommand = @"
`$env:ARM_ACCESS_KEY = (az storage account keys list ``
  --resource-group $ResourceGroup ``
  --account-name $StorageAccount ``
  --query '[0].value' -o tsv)

terraform init
"@

    Write-Host $initCommand -ForegroundColor Cyan
    Write-Host ""
}

function Show-Summary {
    Write-Host ""
    Write-Host "╔════════════════════════════════════════════════════════════╗" -ForegroundColor Green
    Write-Host "║              Deployment Summary                            ║" -ForegroundColor Green
    Write-Host "╚════════════════════════════════════════════════════════════╝" -ForegroundColor Green
    Write-Host ""
    Write-Host "Resource Group:    $ResourceGroup" -ForegroundColor White
    Write-Host "Storage Account:   $StorageAccount" -ForegroundColor White
    Write-Host "Container:         $ContainerName" -ForegroundColor White
    Write-Host "Location:          $Location" -ForegroundColor White
    Write-Host ""
    Write-SuccessLog "Terraform state backend is ready to use!"
    Write-Host ""
}

# ============================================================================
# Main Execution
# ============================================================================

function Main {
    Write-InfoLog "Starting Terraform backend initialization"
    Write-Host ""

    try {
        # Validation
        Test-AzureCLI
        Test-AzureLogin
        Test-StorageAccountName

        # Resource Creation
        New-TerraformResourceGroup
        New-TerraformStorageAccount
        Set-StorageSecurity
        New-StateContainer

        # Output Configuration
        Show-BackendConfiguration
        Show-Summary

        Write-SuccessLog "Backend initialization complete!"
    }
    catch {
        Write-ErrorLog "An error occurred: $_"
        exit 1
    }
}

# Run main function
Main
