# Import Existing Azure Resources into Terraform State (PowerShell)

<#
.SYNOPSIS
    Imports existing Azure resources into Terraform state management.

.DESCRIPTION
    This script helps import pre-existing Azure resources into Terraform state,
    allowing you to manage existing infrastructure with Terraform.

.PARAMETER ResourceType
    Type of Azure resource to import (resource-group, aks, acr, vnet, etc.)

.PARAMETER ResourceName
    Name of the Azure resource

.PARAMETER TerraformAddress
    Terraform resource address (e.g., azurerm_resource_group.main)

.PARAMETER ResourceGroup
    Resource group containing the resource (not needed for resource-group type)

.PARAMETER BatchFile
    Path to a CSV file containing multiple resources to import

.EXAMPLE
    .\import-existing.ps1 -ResourceType "resource-group" -ResourceName "nexusgames-dev-rg" -TerraformAddress "azurerm_resource_group.main"

.EXAMPLE
    .\import-existing.ps1 -ResourceType "aks" -ResourceName "nexusgames-dev-aks" -TerraformAddress "azurerm_kubernetes_cluster.main" -ResourceGroup "nexusgames-dev-rg"

.EXAMPLE
    .\import-existing.ps1 -BatchFile "import-list.csv"
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory=$false, ParameterSetName='Single')]
    [ValidateSet('resource-group', 'aks', 'acr', 'vnet', 'subnet', 'nsg', 'key-vault',
                 'storage-account', 'log-analytics', 'postgresql', 'redis', 'application-insights')]
    [string]$ResourceType,

    [Parameter(Mandatory=$false, ParameterSetName='Single')]
    [string]$ResourceName,

    [Parameter(Mandatory=$false, ParameterSetName='Single')]
    [string]$TerraformAddress,

    [Parameter(Mandatory=$false, ParameterSetName='Single')]
    [string]$ResourceGroup,

    [Parameter(Mandatory=$false, ParameterSetName='Batch')]
    [string]$BatchFile
)

$ErrorActionPreference = "Stop"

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

function Show-Usage {
    $usage = @"

Terraform Import Helper (PowerShell)

Import existing Azure resources into Terraform state.

Resource Types:
    resource-group              Azure Resource Group
    aks                         Azure Kubernetes Service cluster
    acr                         Azure Container Registry
    vnet                        Virtual Network
    subnet                      Subnet
    nsg                         Network Security Group
    key-vault                   Azure Key Vault
    storage-account             Storage Account
    log-analytics               Log Analytics Workspace
    postgresql                  PostgreSQL Flexible Server
    redis                       Redis Cache
    application-insights        Application Insights

Examples:
    # Import resource group
    .\import-existing.ps1 -ResourceType "resource-group" -ResourceName "nexusgames-dev-rg" -TerraformAddress "azurerm_resource_group.main"

    # Import AKS cluster
    .\import-existing.ps1 -ResourceType "aks" -ResourceName "nexusgames-dev-aks" -TerraformAddress "azurerm_kubernetes_cluster.main" -ResourceGroup "nexusgames-dev-rg"

    # Batch import from CSV
    .\import-existing.ps1 -BatchFile "import-list.csv"

CSV Format:
    ResourceType,ResourceName,TerraformAddress,ResourceGroup
    resource-group,nexusgames-dev-rg,azurerm_resource_group.main,
    aks,nexusgames-dev-aks,azurerm_kubernetes_cluster.main,nexusgames-dev-rg

"@
    Write-Host $usage
}

function Test-Prerequisites {
    Write-InfoLog "Checking prerequisites..."

    # Check Azure CLI
    if (-not (Get-Command az -ErrorAction SilentlyContinue)) {
        Write-ErrorLog "Azure CLI not found. Please install it first."
        exit 1
    }

    # Check Terraform
    if (-not (Get-Command terraform -ErrorAction SilentlyContinue)) {
        Write-ErrorLog "Terraform not found. Please install it first."
        exit 1
    }

    # Check Azure login
    try {
        $null = az account show 2>&1
    }
    catch {
        Write-ErrorLog "Not logged in to Azure. Run 'az login' first."
        exit 1
    }

    # Check Terraform initialization
    if (-not (Test-Path ".terraform")) {
        Write-ErrorLog "Terraform not initialized. Run 'terraform init' first."
        exit 1
    }

    Write-SuccessLog "Prerequisites check passed"
}

function Get-AzureResourceId {
    param(
        [string]$ResourceType,
        [string]$ResourceName,
        [string]$ResourceGroup
    )

    $resourceId = ""

    switch ($ResourceType) {
        "resource-group" {
            $resourceId = az group show --name $ResourceName --query id -o tsv 2>$null
        }
        "aks" {
            $resourceId = az aks show --name $ResourceName --resource-group $ResourceGroup --query id -o tsv 2>$null
        }
        "acr" {
            $resourceId = az acr show --name $ResourceName --resource-group $ResourceGroup --query id -o tsv 2>$null
        }
        "vnet" {
            $resourceId = az network vnet show --name $ResourceName --resource-group $ResourceGroup --query id -o tsv 2>$null
        }
        "nsg" {
            $resourceId = az network nsg show --name $ResourceName --resource-group $ResourceGroup --query id -o tsv 2>$null
        }
        "key-vault" {
            $resourceId = az keyvault show --name $ResourceName --resource-group $ResourceGroup --query id -o tsv 2>$null
        }
        "storage-account" {
            $resourceId = az storage account show --name $ResourceName --resource-group $ResourceGroup --query id -o tsv 2>$null
        }
        "log-analytics" {
            $resourceId = az monitor log-analytics workspace show --workspace-name $ResourceName --resource-group $ResourceGroup --query id -o tsv 2>$null
        }
        "postgresql" {
            $resourceId = az postgres flexible-server show --name $ResourceName --resource-group $ResourceGroup --query id -o tsv 2>$null
        }
        "redis" {
            $resourceId = az redis show --name $ResourceName --resource-group $ResourceGroup --query id -o tsv 2>$null
        }
        "application-insights" {
            $resourceId = az monitor app-insights component show --app $ResourceName --resource-group $ResourceGroup --query id -o tsv 2>$null
        }
        default {
            Write-ErrorLog "Unknown resource type: $ResourceType"
            return $null
        }
    }

    return $resourceId
}

function Import-TerraformResource {
    param(
        [string]$ResourceType,
        [string]$ResourceName,
        [string]$TerraformAddress,
        [string]$ResourceGroup
    )

    Write-InfoLog "Starting import for $ResourceType`: $ResourceName"

    # Get resource ID from Azure
    Write-InfoLog "Retrieving resource ID from Azure..."
    $resourceId = Get-AzureResourceId -ResourceType $ResourceType -ResourceName $ResourceName -ResourceGroup $ResourceGroup

    if ([string]::IsNullOrEmpty($resourceId)) {
        Write-ErrorLog "Resource not found in Azure: $ResourceName"
        return $false
    }

    Write-SuccessLog "Found resource: $resourceId"

    # Check if already in state
    $stateCheck = terraform state show $TerraformAddress 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-WarningLog "Resource already exists in Terraform state: $TerraformAddress"
        $response = Read-Host "Do you want to remove and re-import? (y/N)"
        if ($response -eq 'y' -or $response -eq 'Y') {
            terraform state rm $TerraformAddress
            Write-InfoLog "Removed existing state entry"
        }
        else {
            Write-InfoLog "Skipping import"
            return $true
        }
    }

    # Perform import
    Write-InfoLog "Importing resource into Terraform state..."
    terraform import $TerraformAddress $resourceId

    if ($LASTEXITCODE -eq 0) {
        Write-SuccessLog "Successfully imported $ResourceName as $TerraformAddress"

        # Show the imported resource
        Write-InfoLog "Resource state:"
        terraform state show $TerraformAddress
        return $true
    }
    else {
        Write-ErrorLog "Failed to import resource"
        return $false
    }
}

function Import-BatchResources {
    param([string]$FilePath)

    Write-InfoLog "Starting batch import from file: $FilePath"

    if (-not (Test-Path $FilePath)) {
        Write-ErrorLog "Import file not found: $FilePath"
        exit 1
    }

    $resources = Import-Csv $FilePath
    $count = 0
    $success = 0
    $failed = 0

    foreach ($resource in $resources) {
        $count++
        Write-InfoLog "[$count] Importing $($resource.ResourceType): $($resource.ResourceName)"

        $result = Import-TerraformResource `
            -ResourceType $resource.ResourceType `
            -ResourceName $resource.ResourceName `
            -TerraformAddress $resource.TerraformAddress `
            -ResourceGroup $resource.ResourceGroup

        if ($result) {
            $success++
        }
        else {
            $failed++
            Write-WarningLog "Failed to import $($resource.ResourceName), continuing..."
        }

        Write-Host ""
    }

    Write-InfoLog "Batch import complete:"
    Write-SuccessLog "$success resources imported successfully"
    if ($failed -gt 0) {
        Write-WarningLog "$failed resources failed to import"
    }
}

# ============================================================================
# Main Execution
# ============================================================================

function Main {
    if ($PSCmdlet.ParameterSetName -eq 'Batch') {
        Test-Prerequisites
        Import-BatchResources -FilePath $BatchFile
    }
    elseif ($PSCmdlet.ParameterSetName -eq 'Single') {
        if ([string]::IsNullOrEmpty($ResourceType) -or
            [string]::IsNullOrEmpty($ResourceName) -or
            [string]::IsNullOrEmpty($TerraformAddress)) {
            Show-Usage
            exit 1
        }

        Test-Prerequisites
        Import-TerraformResource `
            -ResourceType $ResourceType `
            -ResourceName $ResourceName `
            -TerraformAddress $TerraformAddress `
            -ResourceGroup $ResourceGroup
    }
    else {
        Show-Usage
    }
}

Main
