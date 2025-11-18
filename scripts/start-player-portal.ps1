# Start Player Portal with Backend Services
# This script sets up port forwarding and starts the player portal

Write-Host "================================" -ForegroundColor Cyan
Write-Host "NexusGames Player Portal Startup" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# Check if Minikube is running
Write-Host "[1/6] Checking Minikube status..." -ForegroundColor Yellow
$minikubeStatus = minikube status --format='{{.Host}}' 2>&1
if ($minikubeStatus -notlike "*Running*") {
    Write-Host "ERROR: Minikube is not running!" -ForegroundColor Red
    Write-Host "Please start Minikube first: minikube start" -ForegroundColor Red
    exit 1
}
Write-Host "✓ Minikube is running" -ForegroundColor Green
Write-Host ""

# Check if required services are running
Write-Host "[2/6] Checking backend services..." -ForegroundColor Yellow

$services = @(
    @{Name="gammatrix-core"; Namespace="applications"},
    @{Name="casino-engine"; Namespace="applications"},
    @{Name="money-matrix"; Namespace="applications"},
    @{Name="kong-gateway"; Namespace="gateway"}
)

$allServicesRunning = $true
foreach ($service in $services) {
    $podStatus = kubectl get pods -n $service.Namespace -l app=$service.Name -o jsonpath='{.items[0].status.phase}' 2>&1
    if ($podStatus -eq "Running") {
        Write-Host "  ✓ $($service.Name)" -ForegroundColor Green
    } else {
        Write-Host "  ✗ $($service.Name) - Status: $podStatus" -ForegroundColor Red
        $allServicesRunning = $false
    }
}

if (-not $allServicesRunning) {
    Write-Host ""
    Write-Host "ERROR: Not all required services are running!" -ForegroundColor Red
    Write-Host "Please check CURRENT_STATUS.md for deployment instructions" -ForegroundColor Red
    exit 1
}
Write-Host ""

# Setup Kong Gateway port forwarding
Write-Host "[3/6] Setting up Kong Gateway port forwarding..." -ForegroundColor Yellow

# Check if Kong port forward is already running
$kongProxyPort = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue
$kongAdminPort = Get-NetTCPConnection -LocalPort 8001 -ErrorAction SilentlyContinue

if ($kongProxyPort -and $kongAdminPort) {
    Write-Host "  ✓ Kong Gateway already accessible on ports 8000/8001" -ForegroundColor Green
} else {
    Write-Host "  Starting Kong port forward (8000:8000, 8001:8001)..." -ForegroundColor Cyan

    # Get Kong Gateway service URL
    $kongUrls = minikube service kong-gateway -n gateway --url 2>&1

    if ($kongUrls -match "http") {
        Write-Host "  ✓ Kong Gateway accessible via:" -ForegroundColor Green
        $kongUrls | ForEach-Object {
            if ($_ -match "http") {
                Write-Host "    $_" -ForegroundColor Cyan
            }
        }
    } else {
        # Fallback to port-forward
        Write-Host "  Using kubectl port-forward as fallback..." -ForegroundColor Yellow
        Start-Job -ScriptBlock {
            kubectl port-forward -n gateway svc/kong-gateway 8000:8000 8001:8001
        } | Out-Null
        Start-Sleep -Seconds 3
        Write-Host "  ✓ Kong port-forward started" -ForegroundColor Green
    }
}
Write-Host ""

# Verify Kong is accessible
Write-Host "[4/6] Verifying Kong Gateway..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "http://localhost:8001/status" -Method Get -TimeoutSec 5
    Write-Host "  ✓ Kong Gateway is accessible" -ForegroundColor Green
    Write-Host "    Proxy API: http://localhost:8000" -ForegroundColor Cyan
    Write-Host "    Admin API: http://localhost:8001" -ForegroundColor Cyan
} catch {
    Write-Host "  ✗ Kong Gateway not accessible" -ForegroundColor Red
    Write-Host "    Please check Kong deployment" -ForegroundColor Red
    exit 1
}
Write-Host ""

# Check if player-portal dependencies are installed
Write-Host "[5/6] Checking player-portal dependencies..." -ForegroundColor Yellow
$playerPortalPath = "I:\AgenticDev\nexusgames-localdevfix\agents\player-portal"

if (-not (Test-Path "$playerPortalPath\node_modules")) {
    Write-Host "  Installing dependencies..." -ForegroundColor Cyan
    Set-Location $playerPortalPath
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  ✗ Failed to install dependencies" -ForegroundColor Red
        exit 1
    }
    Write-Host "  ✓ Dependencies installed" -ForegroundColor Green
} else {
    Write-Host "  ✓ Dependencies already installed" -ForegroundColor Green
}
Write-Host ""

# Start Player Portal
Write-Host "[6/6] Starting Player Portal..." -ForegroundColor Yellow
Set-Location $playerPortalPath

Write-Host ""
Write-Host "================================" -ForegroundColor Cyan
Write-Host "Starting Player Portal Dev Server" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Configuration:" -ForegroundColor White
Write-Host "  - API URL: http://localhost:8000" -ForegroundColor Cyan
Write-Host "  - Demo Mode: Disabled (using real backend)" -ForegroundColor Cyan
Write-Host "  - Port: 3100" -ForegroundColor Cyan
Write-Host ""
Write-Host "Available Services:" -ForegroundColor White
Write-Host "  - GamMatrix Core: http://localhost:8000/api/v1/*" -ForegroundColor Cyan
Write-Host "  - Casino Engine: http://localhost:8000/casino/*" -ForegroundColor Cyan
Write-Host "  - Money Matrix: http://localhost:8000/money/*" -ForegroundColor Cyan
Write-Host ""
Write-Host "Press Ctrl+C to stop the server" -ForegroundColor Yellow
Write-Host ""

# Start the development server
npm run dev:web
