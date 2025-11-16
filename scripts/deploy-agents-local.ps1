# Deploy NexusGames agents to local Minikube cluster (Windows PowerShell)

$ErrorActionPreference = "Stop"

Write-Host "Deploying NexusGames Agents to Minikube" -ForegroundColor Green
Write-Host "==========================================="

# Check if minikube is running
$status = minikube status --format='{{.Host}}' 2>$null
if ($status -ne "Running") {
    Write-Host "ERROR: Minikube is not running. Start it with: .\scripts\minikube-setup.ps1" -ForegroundColor Red
    exit 1
}

# Set context
kubectl config use-context minikube

# Configure Docker to use Minikube daemon
Write-Host "Configuring Docker to use Minikube daemon..." -ForegroundColor Cyan
& minikube -p minikube docker-env --shell powershell | Invoke-Expression

Write-Host "Building Docker images..." -ForegroundColor Cyan

# Build images directly in minikube from project root
# This allows Dockerfiles to access the shared directory
docker build -t nexusgames/gammatrix-core:local -f agents/gammatrix-core/Dockerfile .
docker build -t nexusgames/casino-engine:local -f agents/casino-engine/Dockerfile .
docker build -t nexusgames/money-matrix:local -f agents/money-matrix/Dockerfile .
docker build -t nexusgames/partner-matrix:local -f agents/partner-matrix/Dockerfile .
docker build -t nexusgames/data-hub:local -f agents/data-hub/Dockerfile .

Write-Host "Images built successfully" -ForegroundColor Green

# Deploy agents
Write-Host "Deploying agents to Kubernetes..." -ForegroundColor Cyan
kubectl apply -f infrastructure/local/agents/

# Wait for deployments
Write-Host "Waiting for agents to be ready..." -ForegroundColor Cyan
kubectl wait --for=condition=available deployment/gammatrix-core -n applications --timeout=120s

Write-Host ""
Write-Host "================================" -ForegroundColor Green
Write-Host "Deployment complete!" -ForegroundColor Green
Write-Host "================================" -ForegroundColor Green
Write-Host ""
Write-Host "Service Status:" -ForegroundColor Cyan
kubectl get pods -n applications
Write-Host ""
$minikubeIp = minikube ip
Write-Host "Access services:" -ForegroundColor Cyan
Write-Host "  GamMatrix Core:  http://${minikubeIp}:30001"
Write-Host "  Kafka UI:        http://${minikubeIp}:30080"
Write-Host ""
Write-Host "Port forwarding (optional):" -ForegroundColor Yellow
Write-Host "  kubectl port-forward -n applications svc/gammatrix-core 8001:8001"
Write-Host ""
