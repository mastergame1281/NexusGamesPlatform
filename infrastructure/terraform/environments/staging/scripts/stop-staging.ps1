# ==============================================================================
# Stop Staging AKS Cluster Script - PowerShell
# ==============================================================================
# Stops the AKS cluster to save costs when not in use
# Run this script at end of day or when not actively testing
# ==============================================================================

param(
    [switch]$AutoConfirm
)

# Configuration
$ResourceGroup = "nexusgames-staging-rg"
$AksClusterName = "nexusgames-staging-aks"

Write-Host "========================================" -ForegroundColor Yellow
Write-Host "Stopping NexusGames Staging AKS Cluster" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Yellow
Write-Host ""

# Check if Azure CLI is installed
try {
    $null = Get-Command az -ErrorAction Stop
} catch {
    Write-Host "Error: Azure CLI is not installed" -ForegroundColor Red
    Write-Host "Install from: https://docs.microsoft.com/en-us/cli/azure/install-azure-cli" -ForegroundColor Yellow
    exit 1
}

# Check if user is logged in
Write-Host "Checking Azure CLI authentication..." -ForegroundColor Yellow
try {
    $account = az account show 2>&1 | ConvertFrom-Json
    $subscriptionName = $account.name
    Write-Host "Using subscription: $subscriptionName" -ForegroundColor Green
} catch {
    Write-Host "Error: Not logged in to Azure CLI" -ForegroundColor Red
    Write-Host "Run: az login" -ForegroundColor Yellow
    exit 1
}

Write-Host ""

# Check if cluster exists
Write-Host "Checking if AKS cluster exists..." -ForegroundColor Yellow
try {
    $cluster = az aks show --resource-group $ResourceGroup --name $AksClusterName 2>&1 | ConvertFrom-Json
} catch {
    Write-Host "Error: AKS cluster not found" -ForegroundColor Red
    Write-Host "Resource Group: $ResourceGroup"
    Write-Host "Cluster Name: $AksClusterName"
    exit 1
}

# Get current cluster state
$clusterState = $cluster.powerState.code
Write-Host "Current cluster state: $clusterState" -ForegroundColor Green

# Check if already stopped
if ($clusterState -eq "Stopped") {
    Write-Host "Cluster is already stopped. Nothing to do." -ForegroundColor Green
    exit 0
}

# Confirm action
Write-Host ""
Write-Host "This will stop the AKS cluster:" -ForegroundColor Yellow
Write-Host "  Resource Group: $ResourceGroup"
Write-Host "  Cluster Name: $AksClusterName"
Write-Host ""
Write-Host "Note: Node pools will be stopped. Control plane is always free on Free tier." -ForegroundColor Yellow
Write-Host ""

# Ask for confirmation if not in automated mode
if (-not $AutoConfirm) {
    $confirm = Read-Host "Do you want to continue? (yes/no)"
    if ($confirm -ne "yes") {
        Write-Host "Operation cancelled" -ForegroundColor Red
        exit 1
    }
}

# Stop the cluster
Write-Host ""
Write-Host "Stopping AKS cluster..." -ForegroundColor Yellow
Write-Host "This may take 5-10 minutes..."

$startTime = Get-Date

try {
    az aks stop --resource-group $ResourceGroup --name $AksClusterName --no-wait 2>&1 | Out-Null
    Write-Host "Stop command sent successfully" -ForegroundColor Green

    # Wait for cluster to stop
    Write-Host "Waiting for cluster to stop..." -ForegroundColor Yellow
    while ($true) {
        $currentCluster = az aks show --resource-group $ResourceGroup --name $AksClusterName 2>&1 | ConvertFrom-Json
        $currentState = $currentCluster.powerState.code

        if ($currentState -eq "Stopped") {
            $endTime = Get-Date
            $duration = ($endTime - $startTime).TotalSeconds
            Write-Host ""
            Write-Host "========================================" -ForegroundColor Green
            Write-Host "Cluster stopped successfully!" -ForegroundColor Green
            Write-Host "========================================" -ForegroundColor Green
            Write-Host ""
            Write-Host "Duration: $([math]::Round($duration, 0)) seconds"
            Write-Host ""
            Write-Host "Cost Savings:" -ForegroundColor Yellow
            Write-Host "  - Node VMs are deallocated (no compute charges)"
            Write-Host "  - Storage disks are retained (minimal storage charges)"
            Write-Host "  - Control plane is free (Free tier)"
            Write-Host ""
            Write-Host "To restart the cluster, run:" -ForegroundColor Yellow
            Write-Host "  .\start-staging.ps1" -ForegroundColor Green
            Write-Host ""
            break
        }

        Write-Host "." -NoNewline
        Start-Sleep -Seconds 10
    }
} catch {
    Write-Host "Failed to stop cluster" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}

# Show cost savings estimate
Write-Host "Estimated savings while stopped:" -ForegroundColor Yellow
Write-Host "  - 2x Standard_B2ats_v2 VMs: ~`$30-40/month when running 24/7"
Write-Host "  - Stop overnight (12h/day): ~`$15-20/month savings"
Write-Host "  - Stop weekends + nights: ~`$20-30/month savings"
Write-Host ""
Write-Host "Done!" -ForegroundColor Green
