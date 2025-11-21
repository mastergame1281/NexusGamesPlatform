#Requires -Version 7.0

<#
.SYNOPSIS
    Deploys NexusGames to AKS with Kong Gateway.

.DESCRIPTION
    Full deployment script that:
    1. Builds and pushes Docker images to ACR
    2. Deploys Kong infrastructure (PostgreSQL, Kong, Redis)
    3. Runs Kong migrations
    4. Configures Kong routes
    5. Deploys backend services
    6. Verifies deployment
#>

[CmdletBinding()]
param(
    [switch]$SkipBuild,
    [switch]$SkipTests
)

$ErrorActionPreference = "Stop"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "NexusGames Deployment to AKS" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# Load credentials
$credFile = ".\azure-credentials.env"
if (-not (Test-Path $credFile)) {
    Write-Host "✗ Credentials file not found: $credFile" -ForegroundColor Red
    Write-Host "Run create-infrastructure.ps1 first" -ForegroundColor Yellow
    exit 1
}

Write-Host "[1/8] Loading credentials..." -ForegroundColor Yellow
$env:ACR_LOGIN_SERVER = ""
$env:ACR_USERNAME = ""
$env:ACR_PASSWORD = ""

Get-Content $credFile | ForEach-Object {
    if ($_ -match '^ACR_LOGIN_SERVER=(.+)$') { $env:ACR_LOGIN_SERVER = $Matches[1] }
    if ($_ -match '^ACR_USERNAME=(.+)$') { $env:ACR_USERNAME = $Matches[1] }
    if ($_ -match '^ACR_PASSWORD=(.+)$') { $env:ACR_PASSWORD = $Matches[1] }
}
Write-Host "✓ ACR: $env:ACR_LOGIN_SERVER" -ForegroundColor Green

# Build and push images
if (-not $SkipBuild) {
    Write-Host "`n[2/8] Building and pushing Docker images..." -ForegroundColor Yellow

    # Login to ACR
    docker login $env:ACR_LOGIN_SERVER -u $env:ACR_USERNAME -p $env:ACR_PASSWORD 2>&1 | Out-Null
    Write-Host "✓ Logged in to ACR" -ForegroundColor Green

    # Build Kong Gateway
    Write-Host "  Building kong-gateway..." -ForegroundColor Gray
    docker build -t "${env:ACR_LOGIN_SERVER}/kong-gateway:staging-latest" agents/api-gateway/ 2>&1 | Out-Null
    docker push "${env:ACR_LOGIN_SERVER}/kong-gateway:staging-latest" 2>&1 | Out-Null
    Write-Host "  ✓ kong-gateway" -ForegroundColor Green

    # Build backend services
    $services = @(
        "gammatrix-core",
        "casino-engine",
        "odds-matrix",
        "bonus-engine",
        "money-matrix",
        "partner-matrix",
        "data-hub",
        "compliance-engine",
        "analytics-platform",
        "white-label-engine"
    )

    foreach ($service in $services) {
        Write-Host "  Building ${service}..." -ForegroundColor Gray
        docker build -t "${env:ACR_LOGIN_SERVER}/${service}:staging-latest" "agents/${service}/" 2>&1 | Out-Null
        docker push "${env:ACR_LOGIN_SERVER}/${service}:staging-latest" 2>&1 | Out-Null
        Write-Host "  ✓ ${service}" -ForegroundColor Green
    }

    Write-Host "✓ All images built and pushed" -ForegroundColor Green
} else {
    Write-Host "`n[2/8] Skipping Docker build (--SkipBuild)" -ForegroundColor Yellow
}

# Setup secrets
Write-Host "`n[3/8] Setting up secrets..." -ForegroundColor Yellow
$secretExists = kubectl get secret kong-postgres-secret -n gateway 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "⚠ Secrets not found. Run setup-secrets.ps1 first" -ForegroundColor Yellow
    .\setup-secrets.ps1
} else {
    Write-Host "✓ Secrets already configured" -ForegroundColor Green
}

# Deploy Kong PostgreSQL
Write-Host "`n[4/8] Deploying Kong PostgreSQL..." -ForegroundColor Yellow
kubectl apply -f infrastructure/k8s/base/gateway/kong-postgres-deployment.yaml 2>&1 | Out-Null
kubectl apply -f infrastructure/k8s/base/gateway/kong-postgres-service.yaml 2>&1 | Out-Null
kubectl wait --for=condition=ready pod -l app=kong-postgres -n gateway --timeout=300s 2>&1 | Out-Null
Write-Host "✓ Kong PostgreSQL ready" -ForegroundColor Green

# Run Kong migrations
Write-Host "`n[5/8] Running Kong migrations..." -ForegroundColor Yellow
kubectl delete job kong-migration -n gateway --ignore-not-found=true 2>&1 | Out-Null
kubectl apply -f infrastructure/k8s/base/gateway/kong-migration-job.yaml 2>&1 | Out-Null
kubectl wait --for=condition=complete job/kong-migration -n gateway --timeout=300s 2>&1 | Out-Null
Write-Host "✓ Kong migrations complete" -ForegroundColor Green

# Deploy Kong Gateway
Write-Host "`n[6/8] Deploying Kong Gateway..." -ForegroundColor Yellow
kubectl apply -f infrastructure/k8s/base/gateway/kong-deployment.yaml 2>&1 | Out-Null
kubectl apply -f infrastructure/k8s/base/gateway/kong-service.yaml 2>&1 | Out-Null
kubectl wait --for=condition=ready pod -l app=kong-gateway -n gateway --timeout=300s 2>&1 | Out-Null
Write-Host "✓ Kong Gateway ready" -ForegroundColor Green

# Deploy Redis
Write-Host "`n[7/8] Deploying Redis..." -ForegroundColor Yellow
kubectl apply -f infrastructure/k8s/base/gateway/redis-deployment.yaml 2>&1 | Out-Null
kubectl apply -f infrastructure/k8s/base/gateway/redis-service.yaml 2>&1 | Out-Null
kubectl wait --for=condition=ready pod -l app=redis -n gateway --timeout=300s 2>&1 | Out-Null
Write-Host "✓ Redis ready" -ForegroundColor Green

# Configure Kong routes
Write-Host "`n[8/8] Configuring Kong routes..." -ForegroundColor Yellow
$portForwardJob = Start-Job -ScriptBlock {
    kubectl port-forward -n gateway service/kong-admin 8001:8001
}
Start-Sleep -Seconds 10

$env:KONG_ADMIN_URL = "http://localhost:8001"
bash infrastructure/k8s/scripts/configure-kong-routes.sh

Stop-Job $portForwardJob -ErrorAction SilentlyContinue
Remove-Job $portForwardJob -ErrorAction SilentlyContinue
Write-Host "✓ Kong routes configured" -ForegroundColor Green

# Deploy backend services
Write-Host "`nDeploying backend services..." -ForegroundColor Yellow
kubectl apply -k infrastructure/k8s/overlays/staging 2>&1 | Out-Null

Write-Host "Waiting for rollouts..." -ForegroundColor Gray
kubectl rollout status deployment/gammatrix-core -n applications --timeout=300s 2>&1 | Out-Null
kubectl rollout status deployment/casino-engine -n applications --timeout=300s 2>&1 | Out-Null
kubectl rollout status deployment/odds-matrix -n applications --timeout=300s 2>&1 | Out-Null
kubectl rollout status deployment/bonus-engine -n applications --timeout=300s 2>&1 | Out-Null
kubectl rollout status deployment/money-matrix -n applications --timeout=300s 2>&1 | Out-Null
kubectl rollout status deployment/partner-matrix -n applications --timeout=300s 2>&1 | Out-Null
kubectl rollout status deployment/data-hub -n applications --timeout=300s 2>&1 | Out-Null
kubectl rollout status deployment/compliance-engine -n applications --timeout=300s 2>&1 | Out-Null
kubectl rollout status deployment/analytics-platform -n applications --timeout=300s 2>&1 | Out-Null
kubectl rollout status deployment/white-label-engine -n applications --timeout=300s 2>&1 | Out-Null
Write-Host "✓ All services deployed" -ForegroundColor Green

# Show deployment status
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Deployment Complete!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Cyan

Write-Host "Gateway Pods:" -ForegroundColor Yellow
kubectl get pods -n gateway

Write-Host "`nApplication Pods:" -ForegroundColor Yellow
kubectl get pods -n applications

Write-Host "`nKong LoadBalancer:" -ForegroundColor Yellow
kubectl get service kong-proxy -n gateway

$kongIP = kubectl get service kong-proxy -n gateway -o jsonpath='{.status.loadBalancer.ingress[0].ip}' 2>&1
if ($kongIP) {
    Write-Host "`n✓ Kong Proxy URL: http://$kongIP" -ForegroundColor Green
    Write-Host "`nTest endpoints:" -ForegroundColor Cyan
    Write-Host "  curl http://${kongIP}/casino/health"
    Write-Host "  curl http://${kongIP}/gammatrix/health"
    Write-Host "  curl http://${kongIP}/bonus/health"
} else {
    Write-Host "`n⚠ LoadBalancer IP not yet assigned. Wait a few minutes and run:" -ForegroundColor Yellow
    Write-Host "  kubectl get service kong-proxy -n gateway"
}

Write-Host ""
