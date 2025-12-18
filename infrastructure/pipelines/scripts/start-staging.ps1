# Start Staging AKS Cluster
# This script starts a stopped AKS cluster to save costs when not in use

[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)]
    [string]$ResourceGroup,

    [Parameter(Mandatory=$true)]
    [string]$ClusterName,

    [Parameter(Mandatory=$false)]
    [int]$MaxWaitMinutes = 10
)

$ErrorActionPreference = "Stop"

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "Starting AKS Cluster: $ClusterName" -ForegroundColor Cyan
Write-Host "Resource Group: $ResourceGroup" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# Check if cluster exists
Write-Host "Checking if cluster exists..." -ForegroundColor Yellow
$clusterExists = az aks show --name $ClusterName --resource-group $ResourceGroup 2>$null
if (!$clusterExists) {
    Write-Error "Cluster '$ClusterName' not found in resource group '$ResourceGroup'"
    exit 1
}

# Get current cluster state
Write-Host "Getting cluster state..." -ForegroundColor Yellow
$clusterState = az aks show --name $ClusterName --resource-group $ResourceGroup --query "powerState.code" -o tsv

Write-Host "Current cluster state: $clusterState" -ForegroundColor White

if ($clusterState -eq "Running") {
    Write-Host "✓ Cluster is already running!" -ForegroundColor Green
    exit 0
}

# Start the cluster
Write-Host ""
Write-Host "Starting AKS cluster..." -ForegroundColor Yellow
Write-Host "This may take several minutes..." -ForegroundColor Gray

$startTime = Get-Date

az aks start --name $ClusterName --resource-group $ResourceGroup --no-wait

if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to start AKS cluster"
    exit 1
}

# Wait for cluster to be running
Write-Host ""
Write-Host "Waiting for cluster to start..." -ForegroundColor Yellow

$timeout = (Get-Date).AddMinutes($MaxWaitMinutes)
$isRunning = $false

while ((Get-Date) -lt $timeout) {
    $clusterState = az aks show --name $ClusterName --resource-group $ResourceGroup --query "powerState.code" -o tsv

    if ($clusterState -eq "Running") {
        $isRunning = $true
        break
    }

    Write-Host "  Status: $clusterState - Waiting..." -ForegroundColor Gray
    Start-Sleep -Seconds 30
}

if (-not $isRunning) {
    Write-Error "Cluster did not start within $MaxWaitMinutes minutes"
    exit 1
}

$duration = (Get-Date) - $startTime
Write-Host ""
Write-Host "✓ Cluster started successfully in $($duration.ToString('mm\:ss'))" -ForegroundColor Green

# Wait for nodes to be ready
Write-Host ""
Write-Host "Waiting for nodes to be ready..." -ForegroundColor Yellow

# Get AKS credentials
az aks get-credentials --name $ClusterName --resource-group $ResourceGroup --overwrite-existing | Out-Null

$nodeTimeout = (Get-Date).AddMinutes(5)
$allNodesReady = $false

while ((Get-Date) -lt $nodeTimeout) {
    $nodes = kubectl get nodes -o json | ConvertFrom-Json

    if ($nodes.items.Count -eq 0) {
        Write-Host "  No nodes found yet, waiting..." -ForegroundColor Gray
        Start-Sleep -Seconds 15
        continue
    }

    $readyNodes = 0
    $totalNodes = $nodes.items.Count

    foreach ($node in $nodes.items) {
        $readyCondition = $node.status.conditions | Where-Object { $_.type -eq "Ready" -and $_.status -eq "True" }
        if ($readyCondition) {
            $readyNodes++
        }
    }

    Write-Host "  Nodes ready: $readyNodes / $totalNodes" -ForegroundColor Gray

    if ($readyNodes -eq $totalNodes) {
        $allNodesReady = $true
        break
    }

    Start-Sleep -Seconds 15
}

if (-not $allNodesReady) {
    Write-Warning "Not all nodes became ready within timeout, but cluster is started"
}

# Display node status
Write-Host ""
Write-Host "Node Status:" -ForegroundColor Cyan
kubectl get nodes -o wide

# Check system pods
Write-Host ""
Write-Host "System Pods Status:" -ForegroundColor Cyan
kubectl get pods -n kube-system

# Summary
Write-Host ""
Write-Host "================================================" -ForegroundColor Green
Write-Host "✓ Staging AKS Cluster Started Successfully" -ForegroundColor Green
Write-Host "================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Cluster: $ClusterName" -ForegroundColor White
Write-Host "Resource Group: $ResourceGroup" -ForegroundColor White
Write-Host "State: Running" -ForegroundColor Green
Write-Host "Total Duration: $($duration.ToString('mm\:ss'))" -ForegroundColor White
Write-Host ""
Write-Host "You can now deploy to the staging environment." -ForegroundColor Cyan
Write-Host ""

exit 0
