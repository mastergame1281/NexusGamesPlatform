# Seed script for partner-matrix service
$baseUrl = "http://localhost:8006"

Write-Host "Starting partner-matrix seed..." -ForegroundColor Cyan

# Create Master Affiliate
Write-Host "`nCreating master affiliate..." -ForegroundColor Yellow
$masterAffiliate = Invoke-RestMethod -Uri "$baseUrl/affiliates" -Method Post `
    -ContentType "application/json" `
    -Body (@{
        companyName = "Elite Gaming Partners"
        contactEmail = "master@elitegaming.com"
        contactPhone = "+1-555-0100"
        website = "https://elitegaming.com"
        type = "MASTER_AGENT"
        password = "SecurePass123!"
    } | ConvertTo-Json)

Write-Host "Created master affiliate: $($masterAffiliate.code)" -ForegroundColor Green
$masterId = $masterAffiliate.id

# Activate master affiliate
Invoke-RestMethod -Uri "$baseUrl/affiliates/$masterId/activate" -Method Post | Out-Null
Write-Host "Activated master affiliate" -ForegroundColor Green

# Create Affiliate 1
Write-Host "`nCreating affiliate 1..." -ForegroundColor Yellow
$affiliate1 = Invoke-RestMethod -Uri "$baseUrl/affiliates" -Method Post `
    -ContentType "application/json" `
    -Body (@{
        companyName = "Casino Promoters Inc"
        contactEmail = "contact@casinopromoters.com"
        contactPhone = "+1-555-0101"
        website = "https://casinopromoters.com"
        type = "AFFILIATE"
        parentId = $masterId
        password = "SecurePass123!"
    } | ConvertTo-Json)

Write-Host "Created affiliate 1: $($affiliate1.code)" -ForegroundColor Green
$affiliate1Id = $affiliate1.id

# Activate affiliate 1
Invoke-RestMethod -Uri "$baseUrl/affiliates/$affiliate1Id/activate" -Method Post | Out-Null
Write-Host "Activated affiliate 1" -ForegroundColor Green

# Create Affiliate 2
Write-Host "`nCreating affiliate 2..." -ForegroundColor Yellow
$affiliate2 = Invoke-RestMethod -Uri "$baseUrl/affiliates" -Method Post `
    -ContentType "application/json" `
    -Body (@{
        companyName = "Vegas Online Marketing"
        contactEmail = "info@vegasonline.com"
        contactPhone = "+1-555-0102"
        website = "https://vegasonline.com"
        type = "AFFILIATE"
        parentId = $masterId
        defaultCurrency = "EUR"
        timezone = "Europe/London"
        password = "SecurePass123!"
    } | ConvertTo-Json)

Write-Host "Created affiliate 2: $($affiliate2.code)" -ForegroundColor Green
$affiliate2Id = $affiliate2.id

# Activate affiliate 2
Invoke-RestMethod -Uri "$baseUrl/affiliates/$affiliate2Id/activate" -Method Post | Out-Null
Write-Host "Activated affiliate 2" -ForegroundColor Green

# Create Agent under Affiliate 1
Write-Host "`nCreating agent..." -ForegroundColor Yellow
$agent1 = Invoke-RestMethod -Uri "$baseUrl/affiliates" -Method Post `
    -ContentType "application/json" `
    -Body (@{
        companyName = "High Roller Networks"
        contactEmail = "agent@highroller.com"
        type = "AGENT"
        parentId = $affiliate1Id
        password = "SecurePass123!"
    } | ConvertTo-Json)

Write-Host "Created agent: $($agent1.code)" -ForegroundColor Green
$agent1Id = $agent1.id

# Activate agent
Invoke-RestMethod -Uri "$baseUrl/affiliates/$agent1Id/activate" -Method Post | Out-Null
Write-Host "Activated agent" -ForegroundColor Green

# Get all affiliates to verify
Write-Host "`n`nVerifying created affiliates..." -ForegroundColor Cyan
$allAffiliates = Invoke-RestMethod -Uri "$baseUrl/affiliates" -Method Get
Write-Host "Total affiliates created: $($allAffiliates.Count)" -ForegroundColor Green

Write-Host "`nAffiliates:" -ForegroundColor Yellow
$allAffiliates | ForEach-Object {
    Write-Host "  - $($_.code) ($($_.type)) - $($_.companyName) - Status: $($_.status)" -ForegroundColor White
}

# Get hierarchy for master
Write-Host "`n`nMaster affiliate hierarchy:" -ForegroundColor Cyan
try {
    $hierarchy = Invoke-RestMethod -Uri "$baseUrl/affiliates/$masterId/hierarchy" -Method Get
    Write-Host ($hierarchy | ConvertTo-Json -Depth 10) -ForegroundColor White
} catch {
    Write-Host "Hierarchy endpoint not fully implemented or error occurred" -ForegroundColor Yellow
}

# Get network stats for master
Write-Host "`n`nMaster affiliate network stats:" -ForegroundColor Cyan
try {
    $networkStats = Invoke-RestMethod -Uri "$baseUrl/affiliates/$masterId/network-stats" -Method Get
    Write-Host ($networkStats | ConvertTo-Json) -ForegroundColor White
} catch {
    Write-Host "Network stats endpoint not fully implemented or error occurred" -ForegroundColor Yellow
}

# Get agents
Write-Host "`n`nGetting agents..." -ForegroundColor Cyan
try {
    $agents = Invoke-RestMethod -Uri "$baseUrl/agents" -Method Get
    Write-Host "Total agents: $($agents.Count)" -ForegroundColor Green
    $agents | ForEach-Object {
        Write-Host "  - $($_.code) - $($_.companyName)" -ForegroundColor White
    }
} catch {
    Write-Host "Agents endpoint returned: $_" -ForegroundColor Yellow
}

# Get commissions
Write-Host "`n`nGetting commissions..." -ForegroundColor Cyan
try {
    $commissions = Invoke-RestMethod -Uri "$baseUrl/commissions" -Method Get
    Write-Host "Total commissions: $($commissions.Count)" -ForegroundColor Green
} catch {
    Write-Host "Commissions endpoint returned: $_" -ForegroundColor Yellow
}

Write-Host "`n`nSeed completed successfully!" -ForegroundColor Green
Write-Host "`nCreated:" -ForegroundColor Cyan
Write-Host "  - 1 Master Agent" -ForegroundColor White
Write-Host "  - 2 Affiliates" -ForegroundColor White
Write-Host "  - 1 Sub-Agent" -ForegroundColor White
Write-Host "`nTotal: 4 affiliates" -ForegroundColor Green
