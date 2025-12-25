# Post-Deployment Health Check Script
# Performs comprehensive health checks on deployed services

[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)]
    [string]$Environment,

    [Parameter(Mandatory=$true)]
    [string]$ResourceGroup,

    [Parameter(Mandatory=$true)]
    [string]$ClusterName,

    [Parameter(Mandatory=$false)]
    [string]$Namespace = "nexusgames-$Environment",

    [Parameter(Mandatory=$false)]
    [int]$TimeoutMinutes = 5,

    [Parameter(Mandatory=$false)]
    [switch]$DetailedOutput
)

$ErrorActionPreference = "Stop"
$healthCheckResults = @()

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "Health Check - $Environment Environment" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Cluster: $ClusterName" -ForegroundColor White
Write-Host "Namespace: $Namespace" -ForegroundColor White
Write-Host "Timeout: $TimeoutMinutes minutes" -ForegroundColor White
Write-Host ""

# Function to add health check result
function Add-HealthCheckResult {
    param(
        [string]$Component,
        [string]$Status,
        [string]$Message,
        [bool]$IsHealthy
    )

    $script:healthCheckResults += [PSCustomObject]@{
        Component = $Component
        Status = $Status
        Message = $Message
        IsHealthy = $IsHealthy
        Timestamp = Get-Date
    }

    $color = if ($IsHealthy) { "Green" } else { "Red" }
    $symbol = if ($IsHealthy) { "✓" } else { "✗" }

    Write-Host "$symbol $Component`: $Message" -ForegroundColor $color
}

# Get AKS credentials
Write-Host "Connecting to AKS cluster..." -ForegroundColor Yellow
try {
    az aks get-credentials --name $ClusterName --resource-group $ResourceGroup --overwrite-existing | Out-Null
    Add-HealthCheckResult -Component "AKS Connection" -Status "Success" -Message "Connected to cluster" -IsHealthy $true
}
catch {
    Add-HealthCheckResult -Component "AKS Connection" -Status "Failed" -Message $_.Exception.Message -IsHealthy $false
    Write-Error "Failed to connect to AKS cluster"
    exit 1
}

Write-Host ""

# Check 1: Cluster Health
Write-Host "Checking cluster health..." -ForegroundColor Yellow
try {
    $clusterInfo = kubectl cluster-info 2>&1
    if ($LASTEXITCODE -eq 0) {
        Add-HealthCheckResult -Component "Cluster" -Status "Healthy" -Message "Cluster is responsive" -IsHealthy $true
    }
    else {
        Add-HealthCheckResult -Component "Cluster" -Status "Unhealthy" -Message "Cluster not responding" -IsHealthy $false
    }
}
catch {
    Add-HealthCheckResult -Component "Cluster" -Status "Error" -Message $_.Exception.Message -IsHealthy $false
}

# Check 2: Node Health
Write-Host ""
Write-Host "Checking node health..." -ForegroundColor Yellow
try {
    $nodes = kubectl get nodes -o json | ConvertFrom-Json
    $totalNodes = $nodes.items.Count
    $readyNodes = 0

    foreach ($node in $nodes.items) {
        $readyCondition = $node.status.conditions | Where-Object { $_.type -eq "Ready" -and $_.status -eq "True" }
        if ($readyCondition) {
            $readyNodes++
        }
        else {
            $nodeName = $node.metadata.name
            Write-Host "  ⚠ Node $nodeName is not ready" -ForegroundColor Yellow
        }
    }

    if ($readyNodes -eq $totalNodes -and $totalNodes -gt 0) {
        Add-HealthCheckResult -Component "Nodes" -Status "Healthy" -Message "All $totalNodes nodes are ready" -IsHealthy $true
    }
    else {
        Add-HealthCheckResult -Component "Nodes" -Status "Degraded" -Message "$readyNodes/$totalNodes nodes ready" -IsHealthy $false
    }

    if ($DetailedOutput) {
        Write-Host ""
        kubectl get nodes -o wide
    }
}
catch {
    Add-HealthCheckResult -Component "Nodes" -Status "Error" -Message $_.Exception.Message -IsHealthy $false
}

# Check 3: Namespace Exists
Write-Host ""
Write-Host "Checking namespace..." -ForegroundColor Yellow
try {
    $ns = kubectl get namespace $Namespace -o json 2>$null | ConvertFrom-Json
    if ($ns) {
        Add-HealthCheckResult -Component "Namespace" -Status "Exists" -Message "Namespace '$Namespace' found" -IsHealthy $true
    }
    else {
        Add-HealthCheckResult -Component "Namespace" -Status "Missing" -Message "Namespace '$Namespace' not found" -IsHealthy $false
    }
}
catch {
    Add-HealthCheckResult -Component "Namespace" -Status "Error" -Message $_.Exception.Message -IsHealthy $false
}

# Check 4: Deployment Health
Write-Host ""
Write-Host "Checking deployments..." -ForegroundColor Yellow
try {
    $deployments = kubectl get deployments -n $Namespace -o json | ConvertFrom-Json

    if ($deployments.items.Count -eq 0) {
        Add-HealthCheckResult -Component "Deployments" -Status "Warning" -Message "No deployments found in namespace" -IsHealthy $false
    }
    else {
        $healthyDeployments = 0
        $totalDeployments = $deployments.items.Count

        foreach ($deployment in $deployments.items) {
            $name = $deployment.metadata.name
            $replicas = $deployment.spec.replicas
            $availableReplicas = $deployment.status.availableReplicas
            $readyReplicas = $deployment.status.readyReplicas

            if ($availableReplicas -eq $replicas -and $readyReplicas -eq $replicas) {
                $healthyDeployments++
                if ($DetailedOutput) {
                    Write-Host "  ✓ $name`: $readyReplicas/$replicas replicas ready" -ForegroundColor Green
                }
            }
            else {
                Write-Host "  ✗ $name`: $readyReplicas/$replicas replicas ready" -ForegroundColor Red
            }
        }

        if ($healthyDeployments -eq $totalDeployments) {
            Add-HealthCheckResult -Component "Deployments" -Status "Healthy" -Message "All $totalDeployments deployments healthy" -IsHealthy $true
        }
        else {
            Add-HealthCheckResult -Component "Deployments" -Status "Degraded" -Message "$healthyDeployments/$totalDeployments deployments healthy" -IsHealthy $false
        }
    }
}
catch {
    Add-HealthCheckResult -Component "Deployments" -Status "Error" -Message $_.Exception.Message -IsHealthy $false
}

# Check 5: Pod Health
Write-Host ""
Write-Host "Checking pods..." -ForegroundColor Yellow
try {
    $pods = kubectl get pods -n $Namespace -o json | ConvertFrom-Json
    $totalPods = $pods.items.Count
    $runningPods = 0
    $pendingPods = 0
    $failedPods = 0
    $crashLoopPods = @()

    foreach ($pod in $pods.items) {
        $podName = $pod.metadata.name
        $phase = $pod.status.phase

        switch ($phase) {
            "Running" { $runningPods++ }
            "Pending" { $pendingPods++ }
            "Failed" { $failedPods++ }
        }

        # Check for crash loops
        if ($pod.status.containerStatuses) {
            foreach ($container in $pod.status.containerStatuses) {
                if ($container.restartCount -gt 5) {
                    $crashLoopPods += "$podName (restarts: $($container.restartCount))"
                }
            }
        }
    }

    Write-Host "  Running: $runningPods" -ForegroundColor Green
    if ($pendingPods -gt 0) {
        Write-Host "  Pending: $pendingPods" -ForegroundColor Yellow
    }
    if ($failedPods -gt 0) {
        Write-Host "  Failed: $failedPods" -ForegroundColor Red
    }

    if ($crashLoopPods.Count -gt 0) {
        Write-Host "  Crash Loops:" -ForegroundColor Red
        foreach ($pod in $crashLoopPods) {
            Write-Host "    - $pod" -ForegroundColor Red
        }
    }

    $podHealthy = ($runningPods -eq $totalPods) -and ($failedPods -eq 0) -and ($crashLoopPods.Count -eq 0)

    if ($podHealthy) {
        Add-HealthCheckResult -Component "Pods" -Status "Healthy" -Message "All $totalPods pods running" -IsHealthy $true
    }
    else {
        Add-HealthCheckResult -Component "Pods" -Status "Degraded" -Message "$runningPods/$totalPods running, $failedPods failed" -IsHealthy $false
    }

    if ($DetailedOutput) {
        Write-Host ""
        kubectl get pods -n $Namespace -o wide
    }
}
catch {
    Add-HealthCheckResult -Component "Pods" -Status "Error" -Message $_.Exception.Message -IsHealthy $false
}

# Check 6: Service Health
Write-Host ""
Write-Host "Checking services..." -ForegroundColor Yellow
try {
    $services = kubectl get services -n $Namespace -o json | ConvertFrom-Json
    $totalServices = $services.items.Count

    if ($totalServices -gt 0) {
        Add-HealthCheckResult -Component "Services" -Status "Healthy" -Message "$totalServices services configured" -IsHealthy $true

        if ($DetailedOutput) {
            kubectl get services -n $Namespace
        }

        # Check for LoadBalancer services with external IPs
        $lbServices = $services.items | Where-Object { $_.spec.type -eq "LoadBalancer" }
        foreach ($svc in $lbServices) {
            $svcName = $svc.metadata.name
            $externalIP = $svc.status.loadBalancer.ingress[0].ip

            if ($externalIP) {
                Write-Host "  ✓ $svcName`: External IP assigned ($externalIP)" -ForegroundColor Green
            }
            else {
                Write-Host "  ⚠ $svcName`: No external IP assigned yet" -ForegroundColor Yellow
            }
        }
    }
    else {
        Add-HealthCheckResult -Component "Services" -Status "Warning" -Message "No services found" -IsHealthy $false
    }
}
catch {
    Add-HealthCheckResult -Component "Services" -Status "Error" -Message $_.Exception.Message -IsHealthy $false
}

# Check 7: Ingress Health
Write-Host ""
Write-Host "Checking ingress..." -ForegroundColor Yellow
try {
    $ingresses = kubectl get ingress -n $Namespace -o json 2>$null | ConvertFrom-Json

    if ($ingresses.items.Count -gt 0) {
        $healthyIngress = 0
        foreach ($ingress in $ingresses.items) {
            $ingressName = $ingress.metadata.name
            $hasIP = $ingress.status.loadBalancer.ingress.Count -gt 0

            if ($hasIP) {
                $healthyIngress++
                if ($DetailedOutput) {
                    $ip = $ingress.status.loadBalancer.ingress[0].ip
                    Write-Host "  ✓ $ingressName`: $ip" -ForegroundColor Green
                }
            }
            else {
                Write-Host "  ⚠ $ingressName`: No IP assigned" -ForegroundColor Yellow
            }
        }

        if ($healthyIngress -eq $ingresses.items.Count) {
            Add-HealthCheckResult -Component "Ingress" -Status "Healthy" -Message "All ingress rules configured" -IsHealthy $true
        }
        else {
            Add-HealthCheckResult -Component "Ingress" -Status "Degraded" -Message "$healthyIngress/$($ingresses.items.Count) ingress ready" -IsHealthy $false
        }
    }
    else {
        Add-HealthCheckResult -Component "Ingress" -Status "Info" -Message "No ingress resources found" -IsHealthy $true
    }
}
catch {
    Add-HealthCheckResult -Component "Ingress" -Status "Info" -Message "Could not check ingress" -IsHealthy $true
}

# Check 8: PVC Health (for stateful services)
Write-Host ""
Write-Host "Checking persistent volumes..." -ForegroundColor Yellow
try {
    $pvcs = kubectl get pvc -n $Namespace -o json | ConvertFrom-Json

    if ($pvcs.items.Count -gt 0) {
        $boundPVCs = 0
        foreach ($pvc in $pvcs.items) {
            $pvcName = $pvc.metadata.name
            $status = $pvc.status.phase

            if ($status -eq "Bound") {
                $boundPVCs++
            }
            else {
                Write-Host "  ⚠ $pvcName`: Status $status" -ForegroundColor Yellow
            }
        }

        if ($boundPVCs -eq $pvcs.items.Count) {
            Add-HealthCheckResult -Component "PVCs" -Status "Healthy" -Message "All $boundPVCs PVCs bound" -IsHealthy $true
        }
        else {
            Add-HealthCheckResult -Component "PVCs" -Status "Degraded" -Message "$boundPVCs/$($pvcs.items.Count) PVCs bound" -IsHealthy $false
        }
    }
    else {
        Add-HealthCheckResult -Component "PVCs" -Status "Info" -Message "No PVCs in namespace" -IsHealthy $true
    }
}
catch {
    Add-HealthCheckResult -Component "PVCs" -Status "Info" -Message "Could not check PVCs" -IsHealthy $true
}

# Check 9: Recent Events (errors and warnings)
Write-Host ""
Write-Host "Checking recent events..." -ForegroundColor Yellow
try {
    $events = kubectl get events -n $Namespace --sort-by='.lastTimestamp' -o json | ConvertFrom-Json
    $recentEvents = $events.items | Select-Object -Last 20

    $errorEvents = $recentEvents | Where-Object { $_.type -eq "Error" }
    $warningEvents = $recentEvents | Where-Object { $_.type -eq "Warning" }

    if ($errorEvents.Count -gt 0) {
        Write-Host "  ⚠ Found $($errorEvents.Count) error events" -ForegroundColor Red
        if ($DetailedOutput) {
            foreach ($event in $errorEvents | Select-Object -First 5) {
                Write-Host "    - $($event.reason): $($event.message)" -ForegroundColor Red
            }
        }
        Add-HealthCheckResult -Component "Events" -Status "Errors" -Message "$($errorEvents.Count) error events found" -IsHealthy $false
    }
    elseif ($warningEvents.Count -gt 0) {
        Write-Host "  ℹ Found $($warningEvents.Count) warning events" -ForegroundColor Yellow
        Add-HealthCheckResult -Component "Events" -Status "Warnings" -Message "$($warningEvents.Count) warning events" -IsHealthy $true
    }
    else {
        Add-HealthCheckResult -Component "Events" -Status "Clean" -Message "No error events" -IsHealthy $true
    }
}
catch {
    Add-HealthCheckResult -Component "Events" -Status "Info" -Message "Could not check events" -IsHealthy $true
}

# Summary
Write-Host ""
Write-Host "================================================" -ForegroundColor Cyan
Write-Host "Health Check Summary" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

$totalChecks = $healthCheckResults.Count
$healthyChecks = ($healthCheckResults | Where-Object { $_.IsHealthy }).Count
$unhealthyChecks = $totalChecks - $healthyChecks

Write-Host "Total Checks: $totalChecks" -ForegroundColor White
Write-Host "Healthy: $healthyChecks" -ForegroundColor Green
Write-Host "Unhealthy: $unhealthyChecks" -ForegroundColor $(if ($unhealthyChecks -gt 0) { "Red" } else { "Green" })
Write-Host ""

# Detailed results table
$healthCheckResults | Format-Table Component, Status, Message -AutoSize

# Overall health status
$overallHealthy = $unhealthyChecks -eq 0

if ($overallHealthy) {
    Write-Host "✓ Overall Status: HEALTHY" -ForegroundColor Green
    $exitCode = 0
}
else {
    Write-Host "✗ Overall Status: UNHEALTHY" -ForegroundColor Red
    Write-Host ""
    Write-Host "Please review the failed checks and take corrective action." -ForegroundColor Yellow
    $exitCode = 1
}

Write-Host ""

# Export results to JSON
$resultsJson = $healthCheckResults | ConvertTo-Json -Depth 5
$resultsJson | Out-File -FilePath "health-check-results.json" -Encoding UTF8
Write-Host "Results exported to: health-check-results.json" -ForegroundColor Gray

exit $exitCode
