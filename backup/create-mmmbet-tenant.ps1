# Create mmmbet tenant in database

# Login to get token
$loginResponse = Invoke-RestMethod -Uri "http://localhost:13001/api/v1/auth/login" -Method POST -ContentType "application/json" -Body '{"email":"superadmin@nexusgames.com","password":"1234567"}'

$token = $loginResponse.accessToken
Write-Host "Logged in successfully"

# Create tenant
$createTenantJson = @'
{
  "name": "MMMBet Casino",
  "slug": "mmmbet",
  "subdomain": "mmmbet",
  "ownerEmail": "owner@mmmbet.xyz",
  "ownerName": "MMMBet Owner",
  "companyName": "MMMBet Gaming Ltd",
  "country": "Malta",
  "description": "Premier online casino and sportsbook",
  "tier": "PREMIUM",
  "resourceLimits": {
    "maxPlayers": 100000,
    "maxApiCallsPerDay": 1000000,
    "maxStorageMB": 10000,
    "maxCustomDomains": 5,
    "maxAdminUsers": 20,
    "features": ["sports", "casino", "live-casino", "poker"]
  },
  "metadata": {
    "domain": "mmmbet.xyz",
    "primaryDomain": "staging.mmmbet.xyz",
    "affiliateDomain": "affiliate.staging.mmmbet.xyz"
  }
}
'@

try {
    $headers = @{
        "Content-Type" = "application/json"
        "Authorization" = "Bearer $token"
    }

    $tenantResponse = Invoke-RestMethod -Uri "http://localhost:13000/api/v1/tenants" -Method POST -Headers $headers -Body $createTenantJson

    Write-Host "Tenant created successfully!"
    $tenantResponse | ConvertTo-Json -Depth 10

} catch {
    Write-Host "Error creating tenant:"
    Write-Host $_.Exception.Message
    if ($_.ErrorDetails.Message) {
        Write-Host $_.ErrorDetails.Message
    }
}
