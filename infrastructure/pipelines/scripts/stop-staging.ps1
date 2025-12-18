# Stop Staging AKS Cluster for Cost Savings
# This script stops an AKS cluster to reduce costs when not in use
# Note: Stopping a cluster preserves the configuration but stops billing for VMs

[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)]
    [string]$ResourceGroup,

    [Parameter(Mandatory=$true)]
    [string]$ClusterName,

    [Parameter(Mandatory=$false)]
    [switch]$Force,

    [Parameter(Mandatory=$false)]
    [int]$MaxWaitMinutes = 10
)

$ErrorActionPreference = "Stop"

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "Stopping AKS Cluster: $ClusterName" -ForegroundColor Cyan
Write-Host "Resource Group: $ResourceGroup" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# Warning about stopping the cluster
if (-not $Force) {
    Write-Host "WARNING: Stopping the cluster will:" -ForegroundColor Yellow
    Write-Host "  - Stop all running workloads" -ForegroundColor Yellow
    Write-Host "  - Make the cluster unavailable" -ForegroundColor Yellow
    Write-Host "  - Preserve cluster configuration" -ForegroundColor Yellow
    Write-Host "  - Reduce costs (VMs will not be billed)" -ForegroundColor Yellow
    Write-Host ""

    $confirmation = Read-Host "Are you sure you want to stop the cluster? (yes/no)"
    if ($confirmation -ne "yes") {
        Write-Host "Operation cancelled by user" -ForegroundColor Gray
        exit 0
    }
}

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

if ($clusterState -eq "Stopped") {
    Write-Host "✓ Cluster is already stopped!" -ForegroundColor Green
    exit 0
}

# Get cluster info before stopping
Write-Host ""
Write-Host "Cluster Information:" -ForegroundColor Cyan
$clusterInfo = az aks show --name $ClusterName --resource-group $ResourceGroup -o json | ConvertFrom-Json

Write-Host "  Kubernetes Version: $($clusterInfo.kubernetesVersion)" -ForegroundColor Gray
Write-Host "  Node Count: $($clusterInfo.agentPoolProfiles[0].count)" -ForegroundColor Gray
Write-Host "  Node Size: $($clusterInfo.agentPoolProfiles[0].vmSize)" -ForegroundColor Gray

# Optional: Get running workloads before stopping
Write-Host ""
Write-Host "Getting running workloads..." -ForegroundColor Yellow

try {
    az aks get-credentials --name $ClusterName --resource-group $ResourceGroup --overwrite-existing | Out-Null

    $namespaces = kubectl get namespaces -o json | ConvertFrom-Json
    Write-Host "  Namespaces: $($namespaces.items.Count)" -ForegroundColor Gray

    $pods = kubectl get pods --all-namespaces -o json | ConvertFrom-Json
    Write-Host "  Running Pods: $($pods.items.Count)" -ForegroundColor Gray

    $deployments = kubectl get deployments --all-namespaces -o json | ConvertFrom-Json
    Write-Host "  Deployments: $($deployments.items.Count)" -ForegroundColor Gray
}
catch {
    Write-Warning "Could not retrieve cluster workload information: $_"
}

# Stop the cluster
Write-Host ""
Write-Host "Stopping AKS cluster..." -ForegroundColor Yellow
Write-Host "This may take several minutes..." -ForegroundColor Gray

$startTime = Get-Date

az aks stop --name $ClusterName --resource-group $ResourceGroup --no-wait

if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to stop AKS cluster"
    exit 1
}

# Wait for cluster to be stopped
Write-Host ""
Write-Host "Waiting for cluster to stop..." -ForegroundColor Yellow

$timeout = (Get-Date).AddMinutes($MaxWaitMinutes)
$isStopped = $false

while ((Get-Date) -lt $timeout) {
    $clusterState = az aks show --name $ClusterName --resource-group $ResourceGroup --query "powerState.code" -o tsv

    if ($clusterState -eq "Stopped") {
        $isStopped = $true
        break
    }

    Write-Host "  Status: $clusterState - Waiting..." -ForegroundColor Gray
    Start-Sleep -Seconds 30
}

if (-not $isStopped) {
    Write-Error "Cluster did not stop within $MaxWaitMinutes minutes"
    exit 1
}

$duration = (Get-Date) - $startTime

# Calculate estimated cost savings
Write-Host ""
Write-Host "================================================" -ForegroundColor Green
Write-Host "✓ Staging AKS Cluster Stopped Successfully" -ForegroundColor Green
Write-Host "================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Cluster: $ClusterName" -ForegroundColor White
Write-Host "Resource Group: $ResourceGroup" -ForegroundColor White
Write-Host "State: Stopped" -ForegroundColor Green
Write-Host "Duration: $($duration.ToString('mm\:ss'))" -ForegroundColor White
Write-Host ""
Write-Host "Cost Savings:" -ForegroundColor Cyan
Write-Host "  ✓ VM compute costs: STOPPED" -ForegroundColor Green
Write-Host "  ✓ Node pool billing: PAUSED" -ForegroundColor Green
Write-Host "  ℹ Managed disk storage: Still billed (minimal cost)" -ForegroundColor Gray
Write-Host "  ℹ Load balancer: Still billed (minimal cost)" -ForegroundColor Gray
Write-Host ""
Write-Host "To restart the cluster, run:" -ForegroundColor Cyan
Write-Host "  az aks start --name $ClusterName --resource-group $ResourceGroup" -ForegroundColor White
Write-Host ""
Write-Host "Or use the start-staging.ps1 script in your pipeline." -ForegroundColor Cyan
Write-Host ""

# Create stop record
$stopRecord = @{
    ClusterName = $ClusterName
    ResourceGroup = $ResourceGroup
    StoppedAt = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss UTC")
    StoppedBy = $env:BUILD_REQUESTEDFOR
    BuildId = $env:BUILD_BUILDID
    Duration = $duration.ToString()
} | ConvertTo-Json

Write-Host "Stop Record:" -ForegroundColor Gray
Write-Host $stopRecord -ForegroundColor DarkGray

exit 0
