# Access GamMatrix Core API from Postman
# This script sets up port forwarding so you can access the API from localhost

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "GamMatrix Core API Access Script" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if pod is running
Write-Host "Checking if GamMatrix Core pod is running..." -ForegroundColor Yellow
$podStatus = kubectl get pods -n applications -l app=gammatrix-core -o jsonpath='{.items[0].status.phase}' 2>$null

if ($podStatus -ne "Running") {
    Write-Host "ERROR: GamMatrix Core pod is not running!" -ForegroundColor Red
    Write-Host "Pod status: $podStatus" -ForegroundColor Red
    Write-Host ""
    Write-Host "Check pod status with:" -ForegroundColor Yellow
    Write-Host "  kubectl get pods -n applications -l app=gammatrix-core" -ForegroundColor White
    exit 1
}

Write-Host "✓ Pod is running" -ForegroundColor Green
Write-Host ""

# Test health endpoint inside pod
Write-Host "Testing API health inside pod..." -ForegroundColor Yellow
$health = kubectl exec -n applications -l app=gammatrix-core -- curl -s http://localhost:3000/api/v1/health/live 2>$null

if ($health -match "alive") {
    Write-Host "✓ API is healthy inside the pod" -ForegroundColor Green
    Write-Host "  Response: $health" -ForegroundColor Gray
} else {
    Write-Host "WARNING: API health check failed" -ForegroundColor Yellow
    Write-Host "  Response: $health" -ForegroundColor Gray
}
Write-Host ""

# Display access information
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "API ACCESS INFORMATION" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Base URL for Postman:" -ForegroundColor Yellow
Write-Host "  http://localhost:8001" -ForegroundColor White
Write-Host ""
Write-Host "Swagger UI:" -ForegroundColor Yellow
Write-Host "  http://localhost:8001/api/docs" -ForegroundColor White
Write-Host ""
Write-Host "Health Endpoints:" -ForegroundColor Yellow
Write-Host "  http://localhost:8001/api/v1/health/live" -ForegroundColor White
Write-Host "  http://localhost:8001/api/v1/health/ready" -ForegroundColor White
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Start port forwarding
Write-Host "Starting port forwarding..." -ForegroundColor Yellow
Write-Host "Forwarding localhost:8001 -> gammatrix-core:8001 -> pod:3000" -ForegroundColor Gray
Write-Host ""
Write-Host "IMPORTANT: Keep this window open!" -ForegroundColor Red
Write-Host "Press Ctrl+C to stop port forwarding" -ForegroundColor Yellow
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Start port forwarding (this will block)
kubectl port-forward -n applications svc/gammatrix-core 8001:8001
