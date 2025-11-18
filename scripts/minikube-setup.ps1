# NexusGames - Minikube Local Development Setup (Windows PowerShell)
# Optimized for desktop Kubernetes development

$ErrorActionPreference = "Stop"

Write-Host "NexusGames Minikube Setup" -ForegroundColor Green
Write-Host "================================"

# Configuration
$MINIKUBE_CPUS = if ($env:MINIKUBE_CPUS) { $env:MINIKUBE_CPUS } else { 6 }
$MINIKUBE_MEMORY = if ($env:MINIKUBE_MEMORY) { $env:MINIKUBE_MEMORY } else { 12288 }
$MINIKUBE_DISK = if ($env:MINIKUBE_DISK) { $env:MINIKUBE_DISK } else { "40g" }
$MINIKUBE_DRIVER = if ($env:MINIKUBE_DRIVER) { $env:MINIKUBE_DRIVER } else { "docker" }
$MINIKUBE_HOME = if ($env:MINIKUBE_HOME) { $env:MINIKUBE_HOME } else { "D:\.minikube" }

# Set Minikube home directory to D: drive
$env:MINIKUBE_HOME = $MINIKUBE_HOME

# Create directory if it doesn't exist
if (!(Test-Path $MINIKUBE_HOME)) {
    Write-Host "Creating Minikube home directory at $MINIKUBE_HOME..." -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path $MINIKUBE_HOME | Out-Null
}

Write-Host "Using Minikube home: $MINIKUBE_HOME" -ForegroundColor Cyan

# Check prerequisites
Write-Host "Checking prerequisites..." -ForegroundColor Cyan
if (!(Get-Command minikube -ErrorAction SilentlyContinue)) {
    Write-Host "minikube not installed. Download from https://minikube.sigs.k8s.io/" -ForegroundColor Red
    exit 1
}
if (!(Get-Command kubectl -ErrorAction SilentlyContinue)) {
    Write-Host "kubectl not installed." -ForegroundColor Red
    exit 1
}
if (!(Get-Command helm -ErrorAction SilentlyContinue)) {
    Write-Host "helm not installed - optional but recommended" -ForegroundColor Yellow
}

Write-Host "Prerequisites checked" -ForegroundColor Green

# Start Minikube
Write-Host "Starting Minikube cluster..." -ForegroundColor Cyan
minikube start `
  --cpus=$MINIKUBE_CPUS `
  --memory=$MINIKUBE_MEMORY `
  --disk-size=$MINIKUBE_DISK `
  --driver=$MINIKUBE_DRIVER `
  --kubernetes-version=v1.28.3 `
  --addons=ingress,metrics-server,dashboard,storage-provisioner

Write-Host "Minikube started" -ForegroundColor Green

# Enable addons
Write-Host "Enabling addons..." -ForegroundColor Cyan
minikube addons enable ingress
minikube addons enable metrics-server
minikube addons enable dashboard
minikube addons enable storage-provisioner

Write-Host "Addons enabled" -ForegroundColor Green

# Set context
kubectl config use-context minikube

# Create namespaces
Write-Host "Creating namespaces..." -ForegroundColor Cyan
kubectl apply -f infrastructure/kubernetes/namespaces/namespaces.yaml

# Apply storage classes
Write-Host "Setting up storage..." -ForegroundColor Cyan
kubectl apply -f infrastructure/local/storage/storage-classes.yaml

# Deploy infrastructure services
Write-Host "Deploying data layer..." -ForegroundColor Cyan
kubectl apply -f infrastructure/local/data/postgres.yaml
kubectl apply -f infrastructure/local/data/redis.yaml

Write-Host "Deploying messaging..." -ForegroundColor Cyan
kubectl apply -f infrastructure/local/messaging/zookeeper.yaml
kubectl apply -f infrastructure/local/messaging/kafka.yaml

# Wait for data layer
Write-Host "Waiting for data layer to be ready..." -ForegroundColor Cyan
kubectl wait --for=condition=ready pod -l app=postgres -n data --timeout=120s
kubectl wait --for=condition=ready pod -l app=redis -n data --timeout=120s
kubectl wait --for=condition=ready pod -l app=kafka -n messaging --timeout=180s

Write-Host "Infrastructure services ready" -ForegroundColor Green

# Display cluster info
Write-Host ""
Write-Host "================================" -ForegroundColor Green
Write-Host "Minikube cluster ready!" -ForegroundColor Green
Write-Host "================================" -ForegroundColor Green
Write-Host ""
Write-Host "Cluster Info:" -ForegroundColor Cyan
kubectl cluster-info
Write-Host ""
Write-Host "Minikube Location:" -ForegroundColor Cyan
Write-Host "  MINIKUBE_HOME: $env:MINIKUBE_HOME"
Write-Host ""
Write-Host "Useful Commands:" -ForegroundColor Cyan
Write-Host "  minikube dashboard          - Open Kubernetes dashboard"
Write-Host "  minikube tunnel             - Expose LoadBalancer services"
Write-Host "  kubectl get all -A          - View all resources"
Write-Host "  minikube stop               - Stop cluster"
Write-Host "  minikube delete             - Delete cluster"
Write-Host ""
Write-Host "Next Steps:" -ForegroundColor Yellow
Write-Host "  1. Deploy agents: .\scripts\deploy-agents-local.ps1"
Write-Host "  2. Access services: minikube service list"
Write-Host "  3. View logs: kubectl logs -f POD_NAME -n NAMESPACE"
Write-Host ""
