# NexusGamesPlatform AKS Deployment Verification Script (PowerShell)
# Verifies all deployments in Azure AKS cluster match codebase definitions

$ErrorActionPreference = "Stop"

# Expected deployments from codebase
# Currently deployed services (min replicas for staging)
$ExpectedApps = @{
    "gammatrix-core" = 1
    "money-matrix" = 1
    "partner-matrix" = 1
    "white-label-engine" = 1
    "aggregator-integration" = 1
    "game-catalog" = 1
}

# Planned but not yet deployed
$PlannedApps = @{
    "bonus-engine" = 2
    "analytics" = 1
    "compliance" = 1
    "datahub" = 2
    "odds-engine" = 1
    "content-service" = 1
    "free-rounds" = 1
    "lobby-service" = 1
    "provider-integration" = 1
    "session-service" = 1
}

$ExpectedGateway = @{
    "kong-gateway" = 2
    "kong-postgres" = 1
}

$ExpectedMessaging = @{
    "kafka" = 1
    "zookeeper" = 1
}

$Namespaces = @("applications", "gateway", "messaging")

function Write-ColorOutput {
    param([string]$Message, [string]$Color = "White")
    Write-Host $Message -ForegroundColor $Color
}

function Check-Deployments {
    param(
        [string]$Namespace,
        [hashtable]$Expected
    )

    $missing = 0
    $mismatch = 0
    $healthy = 0

    Write-ColorOutput "`nNamespace: $Namespace" "Cyan"
    Write-Host ("{0,-30} {1,-10} {2,-10} {3,-12} {4,-8}" -f "DEPLOYMENT", "EXPECTED", "ACTUAL", "READY", "STATUS")
    Write-Host ("{0,-30} {1,-10} {2,-10} {3,-12} {4,-8}" -f "----------", "--------", "------", "-----", "------")

    foreach ($deploy in $Expected.Keys) {
        $expReplicas = $Expected[$deploy]

        try {
            $json = kubectl get deployment $deploy -n $Namespace -o json 2>$null | ConvertFrom-Json
            $actual = $json.spec.replicas
            $ready = if ($json.status.readyReplicas) { $json.status.readyReplicas } else { 0 }

            if ($actual -eq $expReplicas -and $ready -eq $actual) {
                Write-Host ("{0,-30} {1,-10} {2,-10} {3,-12} {4,-8}" -f $deploy, $expReplicas, $actual, "$ready/$actual", "OK") -ForegroundColor Green
                $healthy++
            }
            elseif ($ready -ne $actual) {
                Write-Host ("{0,-30} {1,-10} {2,-10} {3,-12} {4,-8}" -f $deploy, $expReplicas, $actual, "$ready/$actual", "DEGRADED") -ForegroundColor Yellow
                $mismatch++
            }
            else {
                Write-Host ("{0,-30} {1,-10} {2,-10} {3,-12} {4,-8}" -f $deploy, $expReplicas, $actual, "$ready/$actual", "MISMATCH") -ForegroundColor Yellow
                $mismatch++
            }
        }
        catch {
            Write-Host ("{0,-30} {1,-10} {2,-10} {3,-12} {4,-8}" -f $deploy, $expReplicas, "-", "-", "MISSING") -ForegroundColor Red
            $missing++
        }
    }

    Write-Host "`n  Summary: $healthy healthy, $mismatch issues, $missing missing"
}

# Main execution
Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "     NexusGamesPlatform AKS Deployment Verification            " -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check kubectl access
Write-ColorOutput "[1/6] Checking kubectl access..." "Cyan"
try {
    $context = kubectl config current-context 2>$null
    Write-ColorOutput "Connected to: $context" "Green"
}
catch {
    Write-ColorOutput "Cannot connect to cluster. Check your kubeconfig." "Red"
    exit 1
}

# 2. Check namespaces
Write-ColorOutput "`n[2/6] Checking namespaces..." "Cyan"
foreach ($ns in $Namespaces) {
    $exists = kubectl get namespace $ns 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-ColorOutput "Namespace '$ns' exists" "Green"
    }
    else {
        Write-ColorOutput "Namespace '$ns' NOT FOUND" "Red"
    }
}

# 3. Check deployments
Write-ColorOutput "`n[3/6] Checking deployments..." "Cyan"
Check-Deployments -Namespace "applications" -Expected $ExpectedApps
Check-Deployments -Namespace "gateway" -Expected $ExpectedGateway
Check-Deployments -Namespace "messaging" -Expected $ExpectedMessaging

# 4. Check unhealthy pods
Write-ColorOutput "`n[4/6] Checking pod health..." "Cyan"
$unhealthyPods = kubectl get pods -A --field-selector=status.phase!=Running,status.phase!=Succeeded --no-headers 2>$null
if ($unhealthyPods) {
    Write-ColorOutput "Found unhealthy pods:" "Yellow"
    Write-Host $unhealthyPods
}
else {
    Write-ColorOutput "All pods are running" "Green"
}

# 5. Check restart counts
Write-ColorOutput "`n[5/6] Checking pod restarts..." "Cyan"
$pods = kubectl get pods -A -o json 2>$null | ConvertFrom-Json
$highRestarts = $pods.items | Where-Object {
    $_.status.containerStatuses | Where-Object { $_.restartCount -gt 3 }
} | Select-Object -ExpandProperty metadata | Select-Object namespace, name

if ($highRestarts) {
    Write-ColorOutput "Pods with >3 restarts:" "Yellow"
    $highRestarts | Format-Table -AutoSize
}
else {
    Write-ColorOutput "No pods with excessive restarts" "Green"
}

# 6. Check services
Write-ColorOutput "`n[6/6] Checking services..." "Cyan"
foreach ($ns in $Namespaces) {
    $svcCount = (kubectl get svc -n $ns --no-headers 2>$null | Measure-Object -Line).Lines
    Write-ColorOutput "$ns : $svcCount services" "Green"
}

# Image versions
Write-ColorOutput "`n[Bonus] Current image versions (applications):" "Cyan"
kubectl get deployments -n applications -o custom-columns="NAME:.metadata.name,IMAGE:.spec.template.spec.containers[0].image" 2>$null

Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "                    Verification Complete                       " -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
