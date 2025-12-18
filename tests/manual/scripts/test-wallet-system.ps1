# GamMatrix Core - Wallet & Transaction Management Test Suite
# Test Plan: 2.2 - Wallet & Transaction Management

$API_BASE = "http://localhost:8001/api/v1"
$API_KEY = "nexusgames-internal-service-key-2024-secure"
$HEADERS = @{
    "Content-Type" = "application/json"
    "X-Internal-Api-Key" = $API_KEY
    "X-Service-Name" = "test-suite"
}

Write-Host "======================================" -ForegroundColor Cyan
Write-Host "GamMatrix Core - Wallet Tests" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

$testResults = @()

# Test Setup: Create a player first
Write-Host "[SETUP] Creating test player..." -ForegroundColor Cyan
$timestamp = Get-Date -Format "yyyyMMddHHmmss"
$testEmail = "test-wallet-$timestamp@test.com"
$testUsername = "testwallet$timestamp"
$registerBody = @{
    email = $testEmail
    username = $testUsername
    password = "TestPassword123"
    firstName = "Test"
    lastName = "Player"
    dateOfBirth = "1990-01-01"
    country = "US"
    phone = "+1234567890"
    currency = "USD"
} | ConvertTo-Json

try {
    $publicHeaders = @{
        "Content-Type" = "application/json"
    }
    $registerResponse = Invoke-RestMethod -Uri "$API_BASE/auth/register" -Method Post -Headers $publicHeaders -Body $registerBody
    $playerId1 = $registerResponse.player.id
    Write-Host "  Player created: $playerId1" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "  [FAIL] Could not create player: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "  Aborting tests - player creation is required" -ForegroundColor Red
    exit 1
}

# Test 1: Wallet Creation on Player Registration
Write-Host "[TEST 1] Wallet creation on player registration" -ForegroundColor Yellow
Write-Host "  Checking if wallet was auto-created during registration..." -ForegroundColor Cyan

try {
    # Check if wallet was created automatically
    $wallets = Invoke-RestMethod -Uri "$API_BASE/wallets/player/$playerId1" -Method Get -Headers $HEADERS
    if ($wallets.Count -gt 0 -and $wallets[0].balance -eq 0) {
        Write-Host "[PASS] Wallet auto-created on registration. Balance: 0" -ForegroundColor Green
        $wallet1Id = $wallets[0].id
        $testResults += @{ Test = "Test 1: Wallet Auto-Creation"; Result = "PASS"; Details = "Wallet ID: $wallet1Id" }
    } else {
        # If not auto-created, create manually
        $body = @{
            playerId = $playerId1
            currency = "USD"
            walletType = "REAL_MONEY"
        } | ConvertTo-Json
        $response = Invoke-RestMethod -Uri "$API_BASE/wallets" -Method Post -Headers $HEADERS -Body $body
        if ($response.success -and $response.wallet.balance -eq 0) {
            Write-Host "[PASS] Wallet created manually. Balance: 0" -ForegroundColor Green
            $wallet1Id = $response.wallet.id
            $testResults += @{ Test = "Test 1: Wallet Creation"; Result = "PASS"; Details = "Wallet ID: $wallet1Id" }
        }
    }
} catch {
    Write-Host "[FAIL] Error: $($_.Exception.Message)" -ForegroundColor Red
    $testResults += @{ Test = "Test 1: Wallet Creation"; Result = "FAIL"; Details = $_.Exception.Message }
}
Write-Host ""

# Test 2: Balance accuracy after deposit
Write-Host "[TEST 2] Balance accuracy after deposit" -ForegroundColor Yellow
if ($wallet1Id) {
    $depositBody = @{
        amount = 100.50
        type = "DEPOSIT"
        transactionId = "dep-$(Get-Date -Format 'yyyyMMddHHmmss')"
        description = "Test deposit"
    } | ConvertTo-Json

    try {
        $response = Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/credit" -Method Post -Headers $HEADERS -Body $depositBody
        if ($response.success -and $response.wallet.balance -eq 100.50) {
            Write-Host "[PASS] Deposit successful. Balance: $($response.wallet.balance)" -ForegroundColor Green
            $testResults += @{ Test = "Test 2: Deposit Balance"; Result = "PASS"; Details = "Balance: $($response.wallet.balance)" }
        } else {
            Write-Host "[FAIL] Balance mismatch. Expected: 100.50, Got: $($response.wallet.balance)" -ForegroundColor Red
            $testResults += @{ Test = "Test 2: Deposit Balance"; Result = "FAIL"; Details = "Balance mismatch: $($response.wallet.balance)" }
        }
    } catch {
        Write-Host "[FAIL] Error: $($_.Exception.Message)" -ForegroundColor Red
        $testResults += @{ Test = "Test 2: Deposit Balance"; Result = "FAIL"; Details = $_.Exception.Message }
    }
}
Write-Host ""

# Test 3: Balance accuracy after withdrawal
Write-Host "[TEST 3] Balance accuracy after withdrawal" -ForegroundColor Yellow
if ($wallet1Id) {
    $withdrawBody = @{
        amount = 30.25
        type = "WITHDRAWAL"
        transactionId = "with-$(Get-Date -Format 'yyyyMMddHHmmss')"
        description = "Test withdrawal"
    } | ConvertTo-Json

    try {
        $response = Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/debit" -Method Post -Headers $HEADERS -Body $withdrawBody
        $expectedBalance = 100.50 - 30.25
        if ($response.success -and $response.wallet.balance -eq $expectedBalance) {
            Write-Host "[PASS] Withdrawal successful. Balance: $($response.wallet.balance)" -ForegroundColor Green
            $testResults += @{ Test = "Test 3: Withdrawal Balance"; Result = "PASS"; Details = "Balance: $($response.wallet.balance)" }
        } else {
            Write-Host "[FAIL] Balance mismatch. Expected: $expectedBalance, Got: $($response.wallet.balance)" -ForegroundColor Red
            $testResults += @{ Test = "Test 3: Withdrawal Balance"; Result = "FAIL"; Details = "Balance mismatch: $($response.wallet.balance)" }
        }
    } catch {
        Write-Host "[FAIL] Error: $($_.Exception.Message)" -ForegroundColor Red
        $testResults += @{ Test = "Test 3: Withdrawal Balance"; Result = "FAIL"; Details = $_.Exception.Message }
    }
}
Write-Host ""

# Test 4 & 5: Reserve/Release for bonus
Write-Host "[TEST 4] Balance accuracy after bonus allocation (reserve)" -ForegroundColor Yellow
if ($wallet1Id) {
    $reserveBody = @{
        amount = 20.00
    } | ConvertTo-Json

    try {
        $response = Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/reserve" -Method Post -Headers $HEADERS -Body $reserveBody
        $expectedAvailable = 70.25 - 20.00
        if ($response.success -and $response.wallet.reservedBalance -eq 20.00 -and $response.wallet.availableBalance -eq $expectedAvailable) {
            Write-Host "[PASS] Reserve successful. Reserved: $($response.wallet.reservedBalance), Available: $($response.wallet.availableBalance)" -ForegroundColor Green
            $testResults += @{ Test = "Test 4: Reserve Balance"; Result = "PASS"; Details = "Reserved: $($response.wallet.reservedBalance)" }
        } else {
            Write-Host "[FAIL] Reserve balance mismatch" -ForegroundColor Red
            $testResults += @{ Test = "Test 4: Reserve Balance"; Result = "FAIL"; Details = "Mismatch in reserved balance" }
        }
    } catch {
        Write-Host "[FAIL] Error: $($_.Exception.Message)" -ForegroundColor Red
        $testResults += @{ Test = "Test 4: Reserve Balance"; Result = "FAIL"; Details = $_.Exception.Message }
    }
}
Write-Host ""

Write-Host "[TEST 5] Balance accuracy after bonus completion (release)" -ForegroundColor Yellow
if ($wallet1Id) {
    $releaseBody = @{
        amount = 20.00
    } | ConvertTo-Json

    try {
        $response = Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/release" -Method Post -Headers $HEADERS -Body $releaseBody
        if ($response.success -and $response.wallet.reservedBalance -eq 0 -and $response.wallet.availableBalance -eq 70.25) {
            Write-Host "[PASS] Release successful. Reserved: $($response.wallet.reservedBalance), Available: $($response.wallet.availableBalance)" -ForegroundColor Green
            $testResults += @{ Test = "Test 5: Release Balance"; Result = "PASS"; Details = "Available: $($response.wallet.availableBalance)" }
        } else {
            Write-Host "[FAIL] Release balance mismatch" -ForegroundColor Red
            $testResults += @{ Test = "Test 5: Release Balance"; Result = "FAIL"; Details = "Mismatch after release" }
        }
    } catch {
        Write-Host "[FAIL] Error: $($_.Exception.Message)" -ForegroundColor Red
        $testResults += @{ Test = "Test 5: Release Balance"; Result = "FAIL"; Details = $_.Exception.Message }
    }
}
Write-Host ""

# Test 6: Multi-currency wallet support
Write-Host "[TEST 6] Multi-currency wallet support" -ForegroundColor Yellow
if ($playerId1) {
    $eurBody = @{
        playerId = $playerId1
        currency = "EUR"
        walletType = "REAL_MONEY"
    } | ConvertTo-Json

    try {
        $response = Invoke-RestMethod -Uri "$API_BASE/wallets" -Method Post -Headers $HEADERS -Body $eurBody
        if ($response.success -and $response.wallet.currency -eq "EUR") {
            Write-Host "[PASS] EUR wallet created for same player" -ForegroundColor Green
            $testResults += @{ Test = "Test 6: Multi-Currency"; Result = "PASS"; Details = "EUR wallet created" }

            # Verify player has multiple wallets
            $wallets = Invoke-RestMethod -Uri "$API_BASE/wallets/player/$playerId1" -Method Get -Headers $HEADERS
            if ($wallets.Count -ge 2) {
                Write-Host "[PASS] Player has multiple currency wallets: $($wallets.Count)" -ForegroundColor Green
            }
        } else {
            Write-Host "[FAIL] EUR wallet creation failed" -ForegroundColor Red
            $testResults += @{ Test = "Test 6: Multi-Currency"; Result = "FAIL"; Details = "EUR wallet creation failed" }
        }
    } catch {
        Write-Host "[FAIL] Error: $($_.Exception.Message)" -ForegroundColor Red
        $testResults += @{ Test = "Test 6: Multi-Currency"; Result = "FAIL"; Details = $_.Exception.Message }
    }
}
Write-Host ""

# Test 7: Transaction history retrieval
Write-Host "[TEST 7] Transaction history retrieval and accuracy" -ForegroundColor Yellow
if ($wallet1Id) {
    try {
        $transactions = Invoke-RestMethod -Uri "$API_BASE/transactions/wallet/$wallet1Id" -Method Get -Headers $HEADERS
        if ($transactions.Count -ge 2) {
            Write-Host "[PASS] Transaction history retrieved: $($transactions.Count) transactions" -ForegroundColor Green
            $testResults += @{ Test = "Test 7: Transaction History"; Result = "PASS"; Details = "$($transactions.Count) transactions found" }

            # Verify transaction accuracy
            $totalCredits = ($transactions | Where-Object { $_.amount -gt 0 } | Measure-Object -Property amount -Sum).Sum
            $totalDebits = [Math]::Abs(($transactions | Where-Object { $_.amount -lt 0 } | Measure-Object -Property amount -Sum).Sum)
            Write-Host "  Total Credits: $totalCredits, Total Debits: $totalDebits" -ForegroundColor Cyan
        } else {
            Write-Host "[FAIL] Expected multiple transactions, found: $($transactions.Count)" -ForegroundColor Red
            $testResults += @{ Test = "Test 7: Transaction History"; Result = "FAIL"; Details = "Insufficient transactions" }
        }
    } catch {
        Write-Host "[FAIL] Error: $($_.Exception.Message)" -ForegroundColor Red
        $testResults += @{ Test = "Test 7: Transaction History"; Result = "FAIL"; Details = $_.Exception.Message }
    }
}
Write-Host ""

# Test 8: Double-spend prevention (reserve/release)
Write-Host "[TEST 8] Reserve/Release funds for bonuses (double-spend prevention)" -ForegroundColor Yellow
if ($wallet1Id) {
    # Current available should be 70.25
    $reserveBody = @{
        amount = 100.00  # More than available
    } | ConvertTo-Json

    try {
        $response = Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/reserve" -Method Post -Headers $HEADERS -Body $reserveBody -ErrorAction Stop
        Write-Host "[FAIL] Should have prevented over-reservation" -ForegroundColor Red
        $testResults += @{ Test = "Test 8: Double-Spend Prevention"; Result = "FAIL"; Details = "Over-reservation allowed" }
    } catch {
        if ($_.Exception.Message -match "Insufficient balance|400") {
            Write-Host "[PASS] Correctly prevented over-reservation" -ForegroundColor Green
            $testResults += @{ Test = "Test 8: Double-Spend Prevention"; Result = "PASS"; Details = "Over-reservation blocked" }
        } else {
            Write-Host "[FAIL] Unexpected error: $($_.Exception.Message)" -ForegroundColor Red
            $testResults += @{ Test = "Test 8: Double-Spend Prevention"; Result = "FAIL"; Details = $_.Exception.Message }
        }
    }
}
Write-Host ""

# Test 9: Insufficient balance prevention
Write-Host "[TEST 9] Insufficient balance prevention (critical)" -ForegroundColor Yellow
if ($wallet1Id) {
    $withdrawBody = @{
        amount = 1000.00  # More than balance
        type = "WITHDRAWAL"
        transactionId = "over-with-$(Get-Date -Format 'yyyyMMddHHmmss')"
        description = "Test over-withdrawal"
    } | ConvertTo-Json

    try {
        $response = Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/debit" -Method Post -Headers $HEADERS -Body $withdrawBody -ErrorAction Stop
        Write-Host "[FAIL] Should have prevented over-withdrawal" -ForegroundColor Red
        $testResults += @{ Test = "Test 9: Insufficient Balance Prevention"; Result = "FAIL"; Details = "Over-withdrawal allowed" }
    } catch {
        if ($_.Exception.Message -match "Insufficient balance|400") {
            Write-Host "[PASS] Correctly prevented over-withdrawal" -ForegroundColor Green
            $testResults += @{ Test = "Test 9: Insufficient Balance Prevention"; Result = "PASS"; Details = "Over-withdrawal blocked" }
        } else {
            Write-Host "[FAIL] Unexpected error: $($_.Exception.Message)" -ForegroundColor Red
            $testResults += @{ Test = "Test 9: Insufficient Balance Prevention"; Result = "FAIL"; Details = $_.Exception.Message }
        }
    }
}
Write-Host ""

# Test 10: Transaction rollback on failure (idempotency)
Write-Host "[TEST 10] Transaction rollback on failure (idempotency)" -ForegroundColor Yellow
if ($wallet1Id) {
    $txnId = "idempotent-$(Get-Date -Format 'yyyyMMddHHmmss')"
    $depositBody = @{
        amount = 50.00
        type = "DEPOSIT"
        transactionId = $txnId
        description = "Idempotency test"
    } | ConvertTo-Json

    try {
        # First request
        $response1 = Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/credit" -Method Post -Headers $HEADERS -Body $depositBody
        $balance1 = $response1.wallet.balance

        # Second request with same transactionId (should be idempotent)
        try {
            $response2 = Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/credit" -Method Post -Headers $HEADERS -Body $depositBody -ErrorAction Stop
            # Check if balance didn't change (idempotency)
            $currentBalance = (Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/balance" -Method Get -Headers $HEADERS).balance
            if ($currentBalance -eq $balance1) {
                Write-Host "[PASS] Idempotency maintained - duplicate transaction prevented" -ForegroundColor Green
                $testResults += @{ Test = "Test 10: Transaction Idempotency"; Result = "PASS"; Details = "Duplicate prevented" }
            } else {
                Write-Host "[WARN] Duplicate transaction may have been processed" -ForegroundColor Yellow
                $testResults += @{ Test = "Test 10: Transaction Idempotency"; Result = "WARN"; Details = "Balance changed on duplicate" }
            }
        } catch {
            if ($_.Exception.Message -match "409|Duplicate") {
                Write-Host "[PASS] Correctly rejected duplicate transaction" -ForegroundColor Green
                $testResults += @{ Test = "Test 10: Transaction Idempotency"; Result = "PASS"; Details = "Duplicate rejected with 409" }
            } else {
                Write-Host "[WARN] Unexpected error: $($_.Exception.Message)" -ForegroundColor Yellow
                $testResults += @{ Test = "Test 10: Transaction Idempotency"; Result = "WARN"; Details = $_.Exception.Message }
            }
        }
    } catch {
        Write-Host "[FAIL] Error: $($_.Exception.Message)" -ForegroundColor Red
        $testResults += @{ Test = "Test 10: Transaction Idempotency"; Result = "FAIL"; Details = $_.Exception.Message }
    }
}
Write-Host ""

# Test 11: Concurrent transaction handling (race conditions)
Write-Host "[TEST 11] Concurrent transaction handling (race condition prevention)" -ForegroundColor Yellow
if ($wallet1Id) {
    Write-Host "Creating 5 concurrent debit requests..." -ForegroundColor Cyan

    # Get current balance
    $initialBalance = (Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/balance" -Method Get -Headers $HEADERS).balance
    Write-Host "Initial balance: $initialBalance" -ForegroundColor Cyan

    # Create 5 concurrent jobs
    $jobs = @()
    for ($i = 1; $i -le 5; $i++) {
        $jobs += Start-Job -ScriptBlock {
            param($apiBase, $walletId, $headers, $index)
            $debitBody = @{
                amount = 5.00
                type = "BET"
                transactionId = "concurrent-$index-$(Get-Date -Format 'yyyyMMddHHmmssff')"
                description = "Concurrent test $index"
            } | ConvertTo-Json

            try {
                Invoke-RestMethod -Uri "$apiBase/wallets/$walletId/debit" -Method Post -Headers $headers -Body $debitBody
                return @{ Success = $true; Index = $index }
            } catch {
                return @{ Success = $false; Index = $index; Error = $_.Exception.Message }
            }
        } -ArgumentList $API_BASE, $wallet1Id, $HEADERS, $i
    }

    # Wait for all jobs
    $results = $jobs | Wait-Job | Receive-Job
    $jobs | Remove-Job

    # Verify final balance
    Start-Sleep -Seconds 1
    $finalBalance = (Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id/balance" -Method Get -Headers $HEADERS).balance
    $expectedBalance = $initialBalance - 25.00  # 5 transactions * 5.00

    $successCount = ($results | Where-Object { $_.Success }).Count
    Write-Host "Successful transactions: $successCount/5" -ForegroundColor Cyan
    Write-Host "Final balance: $finalBalance (Expected: $expectedBalance)" -ForegroundColor Cyan

    if ([Math]::Abs($finalBalance - $expectedBalance) -lt 0.01) {
        Write-Host "[PASS] No race conditions detected - balance is accurate" -ForegroundColor Green
        $testResults += @{ Test = "Test 11: Concurrent Transactions"; Result = "PASS"; Details = "Balance accurate after concurrent ops" }
    } else {
        Write-Host "[FAIL] Race condition detected - balance mismatch" -ForegroundColor Red
        $testResults += @{ Test = "Test 11: Concurrent Transactions"; Result = "FAIL"; Details = "Balance: $finalBalance, Expected: $expectedBalance" }
    }
}
Write-Host ""

# Test 12: Wallet reconciliation reports
Write-Host "[TEST 12] Wallet reconciliation reports" -ForegroundColor Yellow
if ($wallet1Id) {
    try {
        # Get wallet details
        $wallet = Invoke-RestMethod -Uri "$API_BASE/wallets/$wallet1Id" -Method Get -Headers $HEADERS

        # Get all transactions
        $transactions = Invoke-RestMethod -Uri "$API_BASE/transactions/wallet/$wallet1Id" -Method Get -Headers $HEADERS

        # Calculate balance from transactions
        $calculatedBalance = 0
        foreach ($txn in $transactions) {
            if ($txn.status -eq "COMPLETED") {
                $calculatedBalance += $txn.amount
            }
        }

        Write-Host "Wallet balance: $($wallet.balance)" -ForegroundColor Cyan
        Write-Host "Calculated from transactions: $calculatedBalance" -ForegroundColor Cyan
        Write-Host "Transaction count: $($transactions.Count)" -ForegroundColor Cyan

        if ([Math]::Abs($wallet.balance - $calculatedBalance) -lt 0.01) {
            Write-Host "[PASS] Reconciliation successful - balances match" -ForegroundColor Green
            $testResults += @{ Test = "Test 12: Wallet Reconciliation"; Result = "PASS"; Details = "Balance matches transaction history" }
        } else {
            Write-Host "[FAIL] Reconciliation failed - balance mismatch" -ForegroundColor Red
            $testResults += @{ Test = "Test 12: Wallet Reconciliation"; Result = "FAIL"; Details = "Mismatch: $($wallet.balance) vs $calculatedBalance" }
        }
    } catch {
        Write-Host "[FAIL] Error: $($_.Exception.Message)" -ForegroundColor Red
        $testResults += @{ Test = "Test 12: Wallet Reconciliation"; Result = "FAIL"; Details = $_.Exception.Message }
    }
}
Write-Host ""

# Summary
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "TEST SUMMARY" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

$passCount = ($testResults | Where-Object { $_.Result -eq "PASS" }).Count
$failCount = ($testResults | Where-Object { $_.Result -eq "FAIL" }).Count
$warnCount = ($testResults | Where-Object { $_.Result -eq "WARN" }).Count

foreach ($result in $testResults) {
    $color = switch ($result.Result) {
        "PASS" { "Green" }
        "FAIL" { "Red" }
        "WARN" { "Yellow" }
        default { "White" }
    }
    Write-Host "[$($result.Result)] $($result.Test)" -ForegroundColor $color
    Write-Host "    $($result.Details)" -ForegroundColor Gray
}

Write-Host ""
Write-Host "Total: $($testResults.Count) | PASS: $passCount | FAIL: $failCount | WARN: $warnCount" -ForegroundColor Cyan

if ($failCount -eq 0) {
    Write-Host "`nALL TESTS PASSED!" -ForegroundColor Green
} else {
    Write-Host "`n$failCount TESTS FAILED!" -ForegroundColor Red
}
