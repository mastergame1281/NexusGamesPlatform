# ==============================================================================
# Start Staging AKS Cluster Script - PowerShell
# ==============================================================================
# Starts the AKS cluster after it has been stopped
# Run this script at start of day or when resuming testing
# ==============================================================================

param(
    [switch]$AutoConfirm
)

# Configuration
$ResourceGroup = "nexusgames-staging-rg"
$AksClusterName = "nexusgames-staging-aks"

Write-Host "========================================" -ForegroundColor Yellow
Write-Host "Starting NexusGames Staging AKS Cluster" -ForegroundColor Yellow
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

# Check if already running
if ($clusterState -eq "Running") {
    Write-Host "Cluster is already running. Nothing to do." -ForegroundColor Green
    Write-Host ""
    Write-Host "Quick commands:" -ForegroundColor Yellow
    Write-Host "  Get credentials: az aks get-credentials --resource-group $ResourceGroup --name $AksClusterName" -ForegroundColor Green
    Write-Host "  Check nodes: kubectl get nodes" -ForegroundColor Green
    Write-Host "  Check pods: kubectl get pods --all-namespaces" -ForegroundColor Green
    exit 0
}

# Confirm action
Write-Host ""
Write-Host "This will start the AKS cluster:" -ForegroundColor Yellow
Write-Host "  Resource Group: $ResourceGroup"
Write-Host "  Cluster Name: $AksClusterName"
Write-Host ""

# Ask for confirmation if not in automated mode
if (-not $AutoConfirm) {
    $confirm = Read-Host "Do you want to continue? (yes/no)"
    if ($confirm -ne "yes") {
        Write-Host "Operation cancelled" -ForegroundColor Red
        exit 1
    }
}

# Start the cluster
Write-Host ""
Write-Host "Starting AKS cluster..." -ForegroundColor Yellow
Write-Host "This may take 5-10 minutes..."

$startTime = Get-Date

try {
    az aks start --resource-group $ResourceGroup --name $AksClusterName --no-wait 2>&1 | Out-Null
    Write-Host "Start command sent successfully" -ForegroundColor Green

    # Wait for cluster to start
    Write-Host "Waiting for cluster to start..." -ForegroundColor Yellow
    while ($true) {
        $currentCluster = az aks show --resource-group $ResourceGroup --name $AksClusterName 2>&1 | ConvertFrom-Json
        $currentState = $currentCluster.powerState.code

        if ($currentState -eq "Running") {
            $endTime = Get-Date
            $duration = ($endTime - $startTime).TotalSeconds
            Write-Host ""
            Write-Host "========================================" -ForegroundColor Green
            Write-Host "Cluster started successfully!" -ForegroundColor Green
            Write-Host "========================================" -ForegroundColor Green
            Write-Host ""
            Write-Host "Duration: $([math]::Round($duration, 0)) seconds"
            break
        }

        Write-Host "." -NoNewline
        Start-Sleep -Seconds 10
    }
} catch {
    Write-Host "Failed to start cluster" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}

# Wait for nodes to be ready
Write-Host ""
Write-Host "Waiting for nodes to be ready..." -ForegroundColor Yellow

# Get credentials first
az aks get-credentials --resource-group $ResourceGroup --name $AksClusterName --overwrite-existing 2>&1 | Out-Null

# Check if kubectl is available
try {
    $null = Get-Command kubectl -ErrorAction Stop

    $waitCount = 0
    $maxWait = 60

    while ($waitCount -lt $maxWait) {
        try {
            $nodes = kubectl get nodes --no-headers 2>&1
            $readyNodes = ($nodes | Select-String " Ready " | Measure-Object).Count
            $totalNodes = ($nodes | Measure-Object).Count

            if ($readyNodes -gt 0 -and $readyNodes -eq $totalNodes) {
                Write-Host "All nodes are ready! ($readyNodes/$totalNodes)" -ForegroundColor Green
                break
            }
        } catch {
            # Ignore errors while waiting
        }

        Write-Host "." -NoNewline
        Start-Sleep -Seconds 5
        $waitCount++
    }

    if ($waitCount -ge $maxWait) {
        Write-Host "Warning: Timeout waiting for nodes. Check manually." -ForegroundColor Yellow
    }

    # Show cluster status
    Write-Host ""
    Write-Host "Cluster status:" -ForegroundColor Yellow
    kubectl get nodes
    Write-Host ""

    # Show system pods status
    Write-Host "System pods status:" -ForegroundColor Yellow
    kubectl get pods -n kube-system
    Write-Host ""
} catch {
    Write-Host "kubectl not found. Install kubectl to check node status." -ForegroundColor Yellow
}

# Show next steps
Write-Host "========================================" -ForegroundColor Green
Write-Host "Cluster is ready for use!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host ""
Write-Host "1. Get cluster credentials (if not already configured):"
Write-Host "   az aks get-credentials --resource-group $ResourceGroup --name $AksClusterName" -ForegroundColor Green
Write-Host ""
Write-Host "2. Verify cluster access:"
Write-Host "   kubectl get nodes" -ForegroundColor Green
Write-Host "   kubectl get pods --all-namespaces" -ForegroundColor Green
Write-Host ""
Write-Host "3. Deploy applications:"
Write-Host "   kubectl apply -f your-manifests\" -ForegroundColor Green
Write-Host ""
Write-Host "4. Stop cluster when done to save costs:"
Write-Host "   .\stop-staging.ps1" -ForegroundColor Green
Write-Host ""
Write-Host "Cost reminder:" -ForegroundColor Yellow
Write-Host "  Remember to stop the cluster when not in use to minimize costs!"
Write-Host ""
Write-Host "Done!" -ForegroundColor Green
