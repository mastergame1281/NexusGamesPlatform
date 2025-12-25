# Script to create mmmbet tenant via white-label-engine API

# Step 1: Login as super admin to get token
$loginBody = @{
    email = "superadmin@nexusgames.com"
    password = "1234567"
} | ConvertTo-Json

try {
    $authResponse = Invoke-RestMethod -Uri "http://localhost:13001/api/v1/auth/login" `
        -Method POST `
        -Headers @{"Content-Type"="application/json"} `
        -Body $loginBody

    $token = $authResponse.accessToken
    Write-Host "✓ Logged in as super admin"
    Write-Host "Token: $($token.Substring(0, 20))..."

    # Step 2: Create mmmbet tenant
    $tenantBody = @{
        name = "MMMBet Casino"
        slug = "mmmbet"
        subdomain = "mmmbet"
        ownerEmail = "owner@mmmbet.xyz"
        ownerName = "MMMBet Owner"
        companyName = "MMMBet Gaming Ltd"
        country = "Malta"
        description = "Premier online casino and sportsbook"
        tier = "PREMIUM"
        resourceLimits = @{
            maxPlayers = 100000
            maxApiCallsPerDay = 1000000
            maxStorageMB = 10000
            maxCustomDomains = 5
            maxAdminUsers = 20
            features = @("sports", "casino", "live-casino", "poker")
        }
        metadata = @{
            domain = "mmmbet.xyz"
            primaryDomain = "staging.mmmbet.xyz"
            affiliateDomain = "affiliate.staging.mmmbet.xyz"
        }
    } | ConvertTo-Json -Depth 10

    $tenantResponse = Invoke-RestMethod -Uri "http://localhost:13000/api/v1/tenants" `
        -Method POST `
        -Headers @{
            "Content-Type"="application/json"
            "Authorization"="Bearer $token"
        } `
        -Body $tenantBody

    Write-Host ""
    Write-Host "✓ Tenant created successfully!"
    Write-Host ($tenantResponse | ConvertTo-Json -Depth 10)

} catch {
    Write-Host "✗ Error: $_"
    Write-Host $_.Exception.Message
    if ($_.ErrorDetails) {
        Write-Host $_.ErrorDetails.Message
    }
}
