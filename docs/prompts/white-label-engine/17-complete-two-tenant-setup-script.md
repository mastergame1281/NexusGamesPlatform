# Prompt 09: Complete Two-Tenant Setup Script

## Overview
This script creates two fully isolated tenants with players and tenant-specific bonuses.

## Prerequisites
- Admin access to staging environment
- `curl` and `jq` installed
- Access to API at `https://api.staging.nexusgames.xyz`

## Full Setup Script

```bash
#!/bin/bash
set -e

BASE_URL="https://api.staging.nexusgames.xyz"

echo "=== NexusGames Multi-Tenant Setup Script ==="
echo ""

# ============================================
# STEP 1: Admin Authentication
# ============================================
echo "Step 1: Authenticating as Super Admin..."

ADMIN_RESPONSE=$(curl -s -X POST "${BASE_URL}/auth/api/v1/login" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "superadmin@nexusgames.com",
    "password": "SuperAdminPass123!"
  }')

ADMIN_TOKEN=$(echo $ADMIN_RESPONSE | jq -r '.accessToken')

if [ "$ADMIN_TOKEN" == "null" ] || [ -z "$ADMIN_TOKEN" ]; then
  echo "ERROR: Failed to authenticate as admin"
  exit 1
fi
echo "✓ Admin authenticated"

# ============================================
# STEP 2: Create Tenant A - CasinoRoyale
# ============================================
echo ""
echo "Step 2: Creating Tenant A (CasinoRoyale)..."

TENANT_A_RESPONSE=$(curl -s -X POST "${BASE_URL}/whitelabel/api/v1/admin/tenants" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Casino Royale",
    "slug": "casino-royale",
    "subdomain": "casinoroyale",
    "ownerEmail": "admin@casinoroyale.test",
    "ownerName": "CR Admin",
    "tier": "PROFESSIONAL",
    "companyName": "Casino Royale Ltd",
    "country": "MT",
    "description": "Premium online casino experience",
    "resourceLimits": {
      "maxPlayers": 50000,
      "maxApiCallsPerDay": 1000000,
      "maxStorageMB": 5000,
      "maxCustomDomains": 3,
      "maxAdminUsers": 10,
      "features": ["casino", "live-dealer", "loyalty", "bonuses"]
    }
  }')

TENANT_A_ID=$(echo $TENANT_A_RESPONSE | jq -r '.id')

if [ "$TENANT_A_ID" == "null" ] || [ -z "$TENANT_A_ID" ]; then
  echo "ERROR: Failed to create Tenant A"
  echo $TENANT_A_RESPONSE | jq .
  exit 1
fi
echo "✓ Tenant A created: ${TENANT_A_ID}"

# ============================================
# STEP 3: Create Tenant B - SportsBet365
# ============================================
echo ""
echo "Step 3: Creating Tenant B (SportsBet365)..."

TENANT_B_RESPONSE=$(curl -s -X POST "${BASE_URL}/whitelabel/api/v1/admin/tenants" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "SportsBet365",
    "slug": "sportsbet365",
    "subdomain": "sportsbet365",
    "ownerEmail": "admin@sportsbet365.test",
    "ownerName": "SB Admin",
    "tier": "PROFESSIONAL",
    "companyName": "SportsBet Ltd",
    "country": "GB",
    "description": "Premier sports betting platform",
    "resourceLimits": {
      "maxPlayers": 100000,
      "maxApiCallsPerDay": 2000000,
      "maxStorageMB": 10000,
      "maxCustomDomains": 5,
      "maxAdminUsers": 15,
      "features": ["sportsbook", "live-betting", "virtual-sports", "bonuses"]
    }
  }')

TENANT_B_ID=$(echo $TENANT_B_RESPONSE | jq -r '.id')

if [ "$TENANT_B_ID" == "null" ] || [ -z "$TENANT_B_ID" ]; then
  echo "ERROR: Failed to create Tenant B"
  echo $TENANT_B_RESPONSE | jq .
  exit 1
fi
echo "✓ Tenant B created: ${TENANT_B_ID}"

# ============================================
# STEP 4: Configure Tenant A Features
# ============================================
echo ""
echo "Step 4: Configuring Tenant A features..."

curl -s -X PUT "${BASE_URL}/whitelabel/api/v1/tenants/${TENANT_A_ID}/config" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "featureFlags": {
      "casino": true,
      "liveDealer": true,
      "sportsbook": false,
      "virtualSports": false,
      "lottery": true,
      "poker": true,
      "bonusEngine": true,
      "loyalty": true,
      "affiliates": true,
      "kyc": true,
      "multiCurrency": true
    },
    "currencies": {
      "default": "EUR",
      "supported": ["EUR", "USD", "GBP", "BTC"]
    },
    "jurisdictions": {
      "allowed": ["MT", "GB", "DE", "AT", "FI", "NO", "SE"],
      "blocked": ["US", "AU", "FR"]
    },
    "pricing": {
      "currency": "EUR",
      "minDeposit": 10,
      "maxDeposit": 10000,
      "minWithdrawal": 20,
      "maxWithdrawal": 5000
    }
  }' > /dev/null

echo "✓ Tenant A features configured"

# ============================================
# STEP 5: Configure Tenant B Features
# ============================================
echo ""
echo "Step 5: Configuring Tenant B features..."

curl -s -X PUT "${BASE_URL}/whitelabel/api/v1/tenants/${TENANT_B_ID}/config" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "featureFlags": {
      "casino": false,
      "liveDealer": false,
      "sportsbook": true,
      "virtualSports": true,
      "lottery": false,
      "poker": false,
      "bonusEngine": true,
      "loyalty": true,
      "affiliates": true,
      "kyc": true,
      "multiCurrency": true
    },
    "currencies": {
      "default": "GBP",
      "supported": ["GBP", "EUR", "USD"]
    },
    "jurisdictions": {
      "allowed": ["GB", "IE", "DE", "AT"],
      "blocked": ["US", "AU", "FR", "IT"]
    },
    "pricing": {
      "currency": "GBP",
      "minDeposit": 5,
      "maxDeposit": 20000,
      "minWithdrawal": 10,
      "maxWithdrawal": 10000
    }
  }' > /dev/null

echo "✓ Tenant B features configured"

# ============================================
# STEP 6: Configure Tenant A Branding
# ============================================
echo ""
echo "Step 6: Configuring Tenant A branding..."

curl -s -X PUT "${BASE_URL}/whitelabel/api/v1/tenants/${TENANT_A_ID}/branding" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "brandName": "Casino Royale",
    "tagline": "Experience Royal Gaming",
    "colors": {
      "primary": "#D4AF37",
      "primaryHover": "#C9A227",
      "secondary": "#1A1A2E",
      "accent": "#E6BE8A",
      "background": "#0F0F1A",
      "surface": "#1A1A2E",
      "text": "#FFFFFF",
      "textSecondary": "#B8B8B8",
      "success": "#4CAF50",
      "warning": "#FF9800",
      "error": "#F44336",
      "info": "#2196F3"
    },
    "typography": {
      "fontFamily": "Playfair Display, serif",
      "fontFamilyHeading": "Cinzel, serif"
    },
    "seo": {
      "title": "Casino Royale - Premium Online Casino",
      "description": "Experience the finest online casino gaming at Casino Royale",
      "keywords": ["casino", "slots", "blackjack", "roulette", "live dealer"]
    }
  }' > /dev/null

echo "✓ Tenant A branding configured"

# ============================================
# STEP 7: Configure Tenant B Branding
# ============================================
echo ""
echo "Step 7: Configuring Tenant B branding..."

curl -s -X PUT "${BASE_URL}/whitelabel/api/v1/tenants/${TENANT_B_ID}/branding" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "brandName": "SportsBet365",
    "tagline": "Bet on Champions",
    "colors": {
      "primary": "#00A651",
      "primaryHover": "#008C44",
      "secondary": "#1E3A5F",
      "accent": "#FFD700",
      "background": "#0D1B2A",
      "surface": "#1B2838",
      "text": "#FFFFFF",
      "textSecondary": "#A8B2BD",
      "success": "#00C853",
      "warning": "#FFB300",
      "error": "#FF5252",
      "info": "#448AFF"
    },
    "typography": {
      "fontFamily": "Roboto, sans-serif",
      "fontFamilyHeading": "Montserrat, sans-serif"
    },
    "seo": {
      "title": "SportsBet365 - Premier Sports Betting",
      "description": "The best odds on football, basketball, tennis and more",
      "keywords": ["sports betting", "football", "live betting", "odds", "sports"]
    }
  }' > /dev/null

echo "✓ Tenant B branding configured"

# ============================================
# STEP 8: Activate Both Tenants
# ============================================
echo ""
echo "Step 8: Activating tenants..."

curl -s -X POST "${BASE_URL}/whitelabel/api/v1/admin/tenants/${TENANT_A_ID}/activate" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" > /dev/null
echo "✓ Tenant A activated"

curl -s -X POST "${BASE_URL}/whitelabel/api/v1/admin/tenants/${TENANT_B_ID}/activate" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" > /dev/null
echo "✓ Tenant B activated"

# ============================================
# STEP 9: Register Players on Each Tenant
# ============================================
echo ""
echo "Step 9: Registering test players..."

# Player 1 on Casino Royale
PLAYER_A1_RESPONSE=$(curl -s -X POST "${BASE_URL}/auth/api/v1/register" \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: ${TENANT_A_ID}" \
  -d '{
    "email": "player1@casinoroyale.test",
    "password": "TestPass123!",
    "username": "royalplayer1",
    "firstName": "Alice",
    "lastName": "Royal",
    "country": "MT",
    "currency": "EUR",
    "acceptTerms": true,
    "acceptPrivacy": true
  }')

PLAYER_A1_ID=$(echo $PLAYER_A1_RESPONSE | jq -r '.user.id // .id')
PLAYER_A1_TOKEN=$(echo $PLAYER_A1_RESPONSE | jq -r '.accessToken')
echo "✓ Player A1 registered on CasinoRoyale: ${PLAYER_A1_ID}"

# Player 2 on Casino Royale
PLAYER_A2_RESPONSE=$(curl -s -X POST "${BASE_URL}/auth/api/v1/register" \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: ${TENANT_A_ID}" \
  -d '{
    "email": "player2@casinoroyale.test",
    "password": "TestPass123!",
    "username": "royalplayer2",
    "firstName": "Bob",
    "lastName": "Royal",
    "country": "DE",
    "currency": "EUR",
    "acceptTerms": true,
    "acceptPrivacy": true
  }')

PLAYER_A2_ID=$(echo $PLAYER_A2_RESPONSE | jq -r '.user.id // .id')
echo "✓ Player A2 registered on CasinoRoyale: ${PLAYER_A2_ID}"

# Player 1 on SportsBet365
PLAYER_B1_RESPONSE=$(curl -s -X POST "${BASE_URL}/auth/api/v1/register" \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: ${TENANT_B_ID}" \
  -d '{
    "email": "player1@sportsbet.test",
    "password": "TestPass123!",
    "username": "betplayer1",
    "firstName": "Charlie",
    "lastName": "Betson",
    "country": "GB",
    "currency": "GBP",
    "acceptTerms": true,
    "acceptPrivacy": true
  }')

PLAYER_B1_ID=$(echo $PLAYER_B1_RESPONSE | jq -r '.user.id // .id')
PLAYER_B1_TOKEN=$(echo $PLAYER_B1_RESPONSE | jq -r '.accessToken')
echo "✓ Player B1 registered on SportsBet365: ${PLAYER_B1_ID}"

# Player 2 on SportsBet365 (SAME EMAIL as Casino Royale player - should work)
PLAYER_B2_RESPONSE=$(curl -s -X POST "${BASE_URL}/auth/api/v1/register" \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: ${TENANT_B_ID}" \
  -d '{
    "email": "player1@casinoroyale.test",
    "password": "DifferentPass456!",
    "username": "crossplayer",
    "firstName": "Alice",
    "lastName": "Royal",
    "country": "GB",
    "currency": "GBP",
    "acceptTerms": true,
    "acceptPrivacy": true
  }')

PLAYER_B2_ID=$(echo $PLAYER_B2_RESPONSE | jq -r '.user.id // .id')
echo "✓ Player B2 (same email as A1) registered on SportsBet365: ${PLAYER_B2_ID}"

# ============================================
# STEP 10: Verify Tenant Isolation
# ============================================
echo ""
echo "Step 10: Verifying tenant isolation..."

# Try to access SportsBet365 API with CasinoRoyale token
ISOLATION_TEST=$(curl -s -w "\n%{http_code}" -X GET "${BASE_URL}/api/v1/players/me" \
  -H "Authorization: Bearer ${PLAYER_A1_TOKEN}" \
  -H "X-Tenant-ID: ${TENANT_B_ID}")

HTTP_CODE=$(echo "$ISOLATION_TEST" | tail -n1)

if [ "$HTTP_CODE" == "403" ] || [ "$HTTP_CODE" == "401" ]; then
  echo "✓ Cross-tenant access correctly blocked (HTTP ${HTTP_CODE})"
else
  echo "⚠ WARNING: Cross-tenant access may not be blocked (HTTP ${HTTP_CODE})"
fi

# ============================================
# SUMMARY
# ============================================
echo ""
echo "============================================"
echo "SETUP COMPLETE"
echo "============================================"
echo ""
echo "Tenant A (CasinoRoyale):"
echo "  ID: ${TENANT_A_ID}"
echo "  URL: https://casinoroyale.staging.nexusgames.xyz"
echo "  Players: ${PLAYER_A1_ID}, ${PLAYER_A2_ID}"
echo ""
echo "Tenant B (SportsBet365):"
echo "  ID: ${TENANT_B_ID}"
echo "  URL: https://sportsbet365.staging.nexusgames.xyz"
echo "  Players: ${PLAYER_B1_ID}, ${PLAYER_B2_ID}"
echo ""
echo "Test Credentials:"
echo "  CasinoRoyale: player1@casinoroyale.test / TestPass123!"
echo "  SportsBet365: player1@sportsbet.test / TestPass123!"
echo ""
echo "============================================"

# Export variables for further use
cat > tenant-setup-vars.sh << EOF
export TENANT_A_ID="${TENANT_A_ID}"
export TENANT_B_ID="${TENANT_B_ID}"
export PLAYER_A1_ID="${PLAYER_A1_ID}"
export PLAYER_A2_ID="${PLAYER_A2_ID}"
export PLAYER_B1_ID="${PLAYER_B1_ID}"
export PLAYER_B2_ID="${PLAYER_B2_ID}"
export ADMIN_TOKEN="${ADMIN_TOKEN}"
EOF

echo "Variables exported to tenant-setup-vars.sh"
echo "Run: source tenant-setup-vars.sh"
```

## Post-Setup Verification

### 1. Verify Tenants via API
```bash
source tenant-setup-vars.sh

# List all tenants
curl -s "${BASE_URL}/whitelabel/api/v1/admin/tenants" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" | jq '.[] | {id, name, status}'
```

### 2. Verify Player Isolation via Database
```sql
-- Connect to auth-service database
SELECT id, email, tenant_id, username
FROM users
WHERE email LIKE '%@casinoroyale.test' OR email LIKE '%@sportsbet.test'
ORDER BY tenant_id, email;

-- Verify same email exists in both tenants
SELECT email, COUNT(DISTINCT tenant_id) as tenant_count
FROM users
WHERE email = 'player1@casinoroyale.test'
GROUP BY email;
-- Should return: player1@casinoroyale.test | 2
```

### 3. Access Tenant Portals
- CasinoRoyale: `https://casinoroyale.staging.nexusgames.xyz`
- SportsBet365: `https://sportsbet365.staging.nexusgames.xyz`

### 4. Verify Branding
Each tenant should display:
- CasinoRoyale: Gold theme, serif fonts, casino games
- SportsBet365: Green theme, sans-serif fonts, sports betting

## Cleanup Script

```bash
#!/bin/bash
# cleanup-tenants.sh
source tenant-setup-vars.sh

echo "Cleaning up test tenants..."

# Suspend and delete tenants
curl -X POST "${BASE_URL}/whitelabel/api/v1/admin/tenants/${TENANT_A_ID}/suspend" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}"

curl -X POST "${BASE_URL}/whitelabel/api/v1/admin/tenants/${TENANT_B_ID}/suspend" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}"

curl -X DELETE "${BASE_URL}/whitelabel/api/v1/admin/tenants/${TENANT_A_ID}" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}"

curl -X DELETE "${BASE_URL}/whitelabel/api/v1/admin/tenants/${TENANT_B_ID}" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}"

rm tenant-setup-vars.sh
echo "Cleanup complete"
```
