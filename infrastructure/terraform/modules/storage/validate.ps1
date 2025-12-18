# Terraform Storage Module Validation Script (PowerShell)
# Validates module configuration without deploying resources

$ErrorActionPreference = "Stop"

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "Azure Storage Module Validation" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# Check if terraform is installed
try {
    $tfVersion = (terraform version -json | ConvertFrom-Json).terraform_version
    Write-Host "✓ Terraform installed: $tfVersion" -ForegroundColor Green
} catch {
    Write-Host "✗ ERROR: Terraform is not installed" -ForegroundColor Red
    exit 1
}

# Initialize module
Write-Host ""
Write-Host "Initializing module..." -ForegroundColor Yellow
try {
    terraform init -backend=false 2>&1 | Out-Null
    Write-Host "✓ Module initialized successfully" -ForegroundColor Green
} catch {
    Write-Host "✗ Module initialization failed" -ForegroundColor Red
    exit 1
}

# Validate module syntax
Write-Host ""
Write-Host "Validating module syntax..." -ForegroundColor Yellow
try {
    $validateOutput = terraform validate 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✓ Module syntax is valid" -ForegroundColor Green
    } else {
        Write-Host "✗ Module syntax validation failed" -ForegroundColor Red
        Write-Host $validateOutput
        exit 1
    }
} catch {
    Write-Host "✗ Validation failed" -ForegroundColor Red
    exit 1
}

# Format check
Write-Host ""
Write-Host "Checking Terraform formatting..." -ForegroundColor Yellow
$formatCheck = terraform fmt -check -recursive 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ All files are properly formatted" -ForegroundColor Green
} else {
    Write-Host "⚠ Some files need formatting. Run: terraform fmt -recursive" -ForegroundColor Yellow
}

# Check for tflint if available
Write-Host ""
if (Get-Command tflint -ErrorAction SilentlyContinue) {
    Write-Host "Running tflint..." -ForegroundColor Yellow
    tflint --init 2>&1 | Out-Null
    $tflintOutput = tflint 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✓ tflint checks passed" -ForegroundColor Green
    } else {
        Write-Host "⚠ tflint found issues" -ForegroundColor Yellow
        Write-Host $tflintOutput
    }
} else {
    Write-Host "⚠ tflint not installed (optional)" -ForegroundColor Yellow
}

# Check for required files
Write-Host ""
Write-Host "Checking required files..." -ForegroundColor Yellow
$requiredFiles = @("main.tf", "variables.tf", "outputs.tf", "versions.tf", "README.md")
foreach ($file in $requiredFiles) {
    if (Test-Path $file) {
        Write-Host "✓ $file exists" -ForegroundColor Green
    } else {
        Write-Host "✗ $file is missing" -ForegroundColor Red
        exit 1
    }
}

# Validate variable constraints
Write-Host ""
Write-Host "Validating variable constraints..." -ForegroundColor Yellow

# Test invalid name_prefix (too long)
$testInvalidConfig = @'
module "test_invalid_name" {
  source = "./"

  name_prefix         = "thisnameistoolongforvalid"
  environment         = "dev"
  resource_group_name = "test-rg"
  location            = "eastus"
}
'@

Set-Content -Path "test_invalid.tf" -Value $testInvalidConfig
$validateOutput = terraform validate 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "✗ Validation should fail for invalid name_prefix" -ForegroundColor Red
    Remove-Item "test_invalid.tf"
    exit 1
} else {
    Write-Host "✓ Variable validation working (name_prefix)" -ForegroundColor Green
    Remove-Item "test_invalid.tf"
}

# Test invalid environment
$testInvalidEnv = @'
module "test_invalid_env" {
  source = "./"

  name_prefix         = "nexus"
  environment         = "invalid"
  resource_group_name = "test-rg"
  location            = "eastus"
}
'@

Set-Content -Path "test_invalid.tf" -Value $testInvalidEnv
$validateOutput = terraform validate 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "✗ Validation should fail for invalid environment" -ForegroundColor Red
    Remove-Item "test_invalid.tf"
    exit 1
} else {
    Write-Host "✓ Variable validation working (environment)" -ForegroundColor Green
    Remove-Item "test_invalid.tf"
}

# Check outputs are properly sensitive
Write-Host ""
Write-Host "Checking sensitive outputs..." -ForegroundColor Yellow
$sensitiveOutputs = @("primary_access_key", "secondary_access_key", "primary_connection_string", "secondary_connection_string")
$outputsContent = Get-Content "outputs.tf" -Raw

foreach ($output in $sensitiveOutputs) {
    if ($outputsContent -match "output\s+`"$output`".*sensitive\s*=\s*true") {
        Write-Host "✓ $output is marked as sensitive" -ForegroundColor Green
    } else {
        Write-Host "✗ $output should be marked as sensitive" -ForegroundColor Red
        exit 1
    }
}

# Summary
Write-Host ""
Write-Host "================================================" -ForegroundColor Cyan
Write-Host "All validation checks passed!" -ForegroundColor Green
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Module is ready for use. Next steps:"
Write-Host "1. Review README.md for usage examples"
Write-Host "2. Copy examples.tfvars and adjust for your environment"
Write-Host "3. Test in development environment first"
Write-Host "4. Run terraform plan to preview changes"
Write-Host ""
