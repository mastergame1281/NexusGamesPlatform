#!/usr/bin/env pwsh
# master-deploy.ps1 - Intelligent NexusGames Deployment
# Detects and uses existing infrastructure from I:\AgenticDev\nexusgames

param(
    [string]$ProjectPath = "I:\AgenticDev\nexusgames",
    [string]$Mode = "auto",
    [switch]$UseLocalPostgres = $true,
    [switch]$SkipBuild = $false,
    [switch]$Clean = $false
)

$ErrorActionPreference = "Stop"
$VerbosePreference = "Continue"

# Configuration
$Config = @{
    PostgresHost = if ($UseLocalPostgres) { "host.docker.internal" } else { "postgres" }
    PostgresUser = "postgres"
    PostgresPass = "postgres"
    Namespace = "nexusgames"
    InfraPath = "$ProjectPath\infrastructure\kubernetes"
    AgentsPath = "$ProjectPath\agents"
}

# Functions
function Test-Prerequisites {
    $checks = @{
        "Docker" = { docker version | Out-Null }
        "Kubernetes" = { kubectl version --client | Out-Null }
        "PostgreSQL" = { if ($UseLocalPostgres) { Test-NetConnection localhost -Port 5432 } }
    }
    
    foreach ($check in $checks.GetEnumerator()) {
        try {
            & $check.Value
            Write-Host "✓ $($check.Key)" -ForegroundColor Green
        } catch {
            Write-Error "✗ $($check.Key) not available"
        }
    }
}

function Find-ExistingInfrastructure {
    $found = @{}
    
    # Check for existing Kubernetes configs
    if (Test-Path $Config.InfraPath) {
        $yamlFiles = Get-ChildItem -Path $Config.InfraPath -Recurse -Filter "*.yaml"
        $found.KubernetesConfigs = $yamlFiles.Count
        Write-Host "Found $($yamlFiles.Count) Kubernetes configs" -ForegroundColor Cyan
        
        # Categorize files
        $categories = @{}
        foreach ($file in $yamlFiles) {
            $dir = $file.Directory.Name
            if (-not $categories.ContainsKey($dir)) {
                $categories[$dir] = @()
            }
            $categories[$dir] += $file.Name
        }
        
        foreach ($cat in $categories.GetEnumerator()) {
            Write-Host "  $($cat.Key): $($cat.Value -join ', ')" -ForegroundColor Gray
        }
    }
    
    # Check for existing Docker images
    $images = docker images --format "{{.Repository}}" | Where-Object { $_ -like "nexusgames/*" }
    if ($images) {
        $found.DockerImages = $images.Count
        Write-Host "Found $($images.Count) Docker images" -ForegroundColor Cyan
    }
    
    # Check for agent source code
    if (Test-Path $Config.AgentsPath) {
        $agents = Get-ChildItem -Path $Config.AgentsPath -Directory
        $found.Agents = $agents.Count
        Write-Host "Found $($agents.Count) agent directories" -ForegroundColor Cyan
        $agents | ForEach-Object { Write-Host "  - $($_.Name)" -ForegroundColor Gray }
    }
    
    return $found
}

function Deploy-ExistingInfrastructure {
    Write-Host "`n📦 Deploying from existing infrastructure..." -ForegroundColor Green
    
    # Order of deployment
    $deployOrder = @(
        "namespaces",
        "configmaps",
        "secrets",
        "storage",
        "databases",
        "messaging",
        "services",
        "ingress"
    )
    
    foreach ($component in $deployOrder) {
        $path = Join-Path $Config.InfraPath $component
        if (Test-Path $path) {
            Write-Host "→ Deploying $component" -ForegroundColor Yellow
            Get-ChildItem "$path\*.yaml" -ErrorAction SilentlyContinue | ForEach-Object {
                # Modify for local PostgreSQL if needed
                if ($UseLocalPostgres -and $_.Name -match "postgres") {
                    Write-Host "  Skipping $($_.Name) (using local PostgreSQL)" -ForegroundColor DarkGray
                } else {
                    kubectl apply -f $_.FullName --namespace=$($Config.Namespace) 2>$null
                    Write-Host "  Applied $($_.Name)" -ForegroundColor Gray
                }
            }
        }
    }
    
    # Apply PostgreSQL external service for local instance
    if ($UseLocalPostgres) {
        Write-Host "→ Configuring local PostgreSQL connection" -ForegroundColor Yellow
        $pgService = @"
apiVersion: v1
kind: Service
metadata:
  name: postgres
  namespace: $($Config.Namespace)
spec:
  type: ExternalName
  externalName: host.docker.internal
  ports:
  - port: 5432
"@
        $pgService | kubectl apply -f - | Out-Null
    }
}

function Build-DockerImages {
    if ($SkipBuild) {
        Write-Host "Skipping image builds" -ForegroundColor DarkGray
        return
    }
    
    Write-Host "`n🔨 Building Docker images..." -ForegroundColor Green
    
    $agents = Get-ChildItem -Path $Config.AgentsPath -Directory
    foreach ($agent in $agents) {
        $dockerfile = Join-Path $agent.FullName "Dockerfile"
        if (Test-Path $dockerfile) {
            $imageName = "nexusgames/$($agent.Name):latest"
            Write-Host "→ Building $imageName" -ForegroundColor Yellow
            
            docker build -t $imageName $agent.FullName --quiet
            if ($LASTEXITCODE -eq 0) {
                Write-Host "  ✓ Built successfully" -ForegroundColor Green
            } else {
                Write-Host "  ✗ Build failed" -ForegroundColor Red
            }
        }
    }
}

function Initialize-LocalDatabase {
    if (-not $UseLocalPostgres) { return }
    
    Write-Host "`n🗄️ Initializing local PostgreSQL..." -ForegroundColor Green
    
    $databases = @("nexusgames", "gammatrix", "casino", "odds", "bonus", "money", "partner", "datahub", "compliance", "analytics", "whitelabel")
    
    foreach ($db in $databases) {
        $query = "SELECT 1 FROM pg_database WHERE datname = '$db'"
        $exists = psql -U postgres -tAc $query 2>$null
        
        if (-not $exists) {
            Write-Host "→ Creating database: $db" -ForegroundColor Yellow
            psql -U postgres -c "CREATE DATABASE $db" 2>$null
        } else {
            Write-Host "  Database exists: $db" -ForegroundColor Gray
        }
    }
}

function Show-Status {
    Write-Host "`n📊 Deployment Status" -ForegroundColor Cyan
    
    # Check pods
    $pods = kubectl get pods -n $Config.Namespace --no-headers 2>$null
    if ($pods) {
        $running = ($pods | Where-Object { $_ -match "Running" }).Count
        $total = ($pods | Measure-Object).Count
        Write-Host "Pods: $running/$total running" -ForegroundColor $(if ($running -eq $total) { "Green" } else { "Yellow" })
        
        # Show pod details
        kubectl get pods -n $Config.Namespace --no-headers | ForEach-Object {
            $parts = $_ -split '\s+'
            $status = $parts[2]
            $color = switch ($status) {
                "Running" { "Green" }
                "Pending" { "Yellow" }
                "ContainerCreating" { "Yellow" }
                default { "Red" }
            }
            Write-Host "  $($parts[0]): $status" -ForegroundColor $color
        }
    }
    
    # Show services
    Write-Host "`nServices:" -ForegroundColor Cyan
    kubectl get svc -n $Config.Namespace --no-headers 2>$null | ForEach-Object {
        $parts = $_ -split '\s+'
        if ($parts[1] -eq "NodePort") {
            Write-Host "  $($parts[0]): $($parts[4])" -ForegroundColor Gray
        }
    }
}

# Main execution
Clear-Host
Write-Host @"
╔════════════════════════════════════════════════════╗
║     NexusGames Intelligent Deployment System       ║
║            Using Existing Infrastructure           ║
╚════════════════════════════════════════════════════╝
"@ -ForegroundColor Cyan

Write-Host "`nProject Path: $ProjectPath" -ForegroundColor Yellow
Write-Host "PostgreSQL: $(if ($UseLocalPostgres) { 'Local (postgres/postgres)' } else { 'Container' })" -ForegroundColor Yellow

# Prerequisites
Write-Host "`n🔍 Checking prerequisites..." -ForegroundColor Green
Test-Prerequisites

# Find existing infrastructure
Write-Host "`n🔍 Scanning existing infrastructure..." -ForegroundColor Green
$existing = Find-ExistingInfrastructure

# Clean if requested
if ($Clean) {
    Write-Host "`n🧹 Cleaning existing deployment..." -ForegroundColor Yellow
    kubectl delete namespace $Config.Namespace --ignore-not-found 2>$null
    Start-Sleep -Seconds 3
}

# Create namespace
kubectl create namespace $Config.Namespace --dry-run=client -o yaml | kubectl apply -f - | Out-Null

# Initialize database
Initialize-LocalDatabase

# Build images if needed
if ($existing.Agents -and -not $SkipBuild) {
    Build-DockerImages
}

# Deploy infrastructure
if ($existing.KubernetesConfigs) {
    Deploy-ExistingInfrastructure
} else {
    Write-Host "`n⚠️ No existing infrastructure found, using optimized defaults" -ForegroundColor Yellow
    kubectl apply -f nexusgames-optimized.yaml
}

# Wait for stability
Write-Host "`n⏳ Waiting for services to stabilize..." -ForegroundColor Yellow
Start-Sleep -Seconds 10

# Show final status
Show-Status

# Display access URLs
Write-Host "`n🔗 Access URLs:" -ForegroundColor Cyan
@"
  API Gateway:    http://localhost:30300
  GraphQL:        http://localhost:30400/graphql
  PostgreSQL:     localhost:5432 (local)
  Redis:          localhost:30379
  Kafka:          localhost:30092
  Kafka UI:       http://localhost:30880
"@ | Write-Host -ForegroundColor White

Write-Host "`n✅ Deployment complete!" -ForegroundColor Green

# Useful commands
Write-Host "`n💡 Useful commands:" -ForegroundColor Yellow
@"
  View logs:      kubectl logs -f deploy/api-gateway -n nexusgames
  Port forward:   kubectl port-forward svc/api-gateway 3000:3000 -n nexusgames
  Check status:   kubectl get all -n nexusgames
  Clean up:       .\master-deploy.ps1 -Clean
"@ | Write-Host -ForegroundColor Gray
