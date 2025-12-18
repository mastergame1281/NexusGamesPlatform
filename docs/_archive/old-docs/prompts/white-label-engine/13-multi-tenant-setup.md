# Prompt 05: Multi-Tenant Setup Guide

## Context
You are configuring multi-tenancy for NexusGames Platform. The white-label-engine manages tenant lifecycle, configuration, and branding.

## Task
Create two separate tenants with complete isolation:
- **Tenant A**: "CasinoRoyale" - Premium casino brand
- **Tenant B**: "SportsBet365" - Sports betting focused brand

## Requirements

### 1. Tenant Creation via API

```bash
# Create Tenant A: CasinoRoyale
curl -X POST "https://api.staging.nexusgames.xyz/whitelabel/api/v1/admin/tenants" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "CasinoRoyale",
    "slug": "casino-royale",
    "subdomain": "casinoroyale",
    "ownerEmail": "admin@casinoroyale.com",
    "ownerName": "Casino Royale Admin",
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
  }'

# Create Tenant B: SportsBet365
curl -X POST "https://api.staging.nexusgames.xyz/whitelabel/api/v1/admin/tenants" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "SportsBet365",
    "slug": "sportsbet365",
    "subdomain": "sportsbet365",
    "ownerEmail": "admin@sportsbet365.com",
    "ownerName": "SportsBet Admin",
    "tier": "PROFESSIONAL",
    "companyName": "SportsBet Ltd",
    "country": "UK",
    "description": "Premier sports betting platform",
    "resourceLimits": {
      "maxPlayers": 100000,
      "maxApiCallsPerDay": 2000000,
      "maxStorageMB": 10000,
      "maxCustomDomains": 5,
      "maxAdminUsers": 15,
      "features": ["sportsbook", "live-betting", "virtual-sports", "bonuses"]
    }
  }'
```

### 2. Configure Tenant Features

For each tenant, configure feature flags appropriate to their business model:

```bash
# Configure CasinoRoyale features
curl -X PUT "https://api.staging.nexusgames.xyz/whitelabel/api/v1/tenants/${TENANT_A_ID}/config" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "featureFlags": {
      "casino": true,
      "liveDealer": true,
      "sportsbook": false,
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
    }
  }'

# Configure SportsBet365 features
curl -X PUT "https://api.staging.nexusgames.xyz/whitelabel/api/v1/tenants/${TENANT_B_ID}/config" \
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
    }
  }'
```

### 3. Set Up Branding/Theme

```bash
# CasinoRoyale branding (luxury gold theme)
curl -X PUT "https://api.staging.nexusgames.xyz/whitelabel/api/v1/tenants/${TENANT_A_ID}/branding" \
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
      "textSecondary": "#B8B8B8"
    },
    "typography": {
      "fontFamily": "Playfair Display, serif",
      "fontFamilyHeading": "Cinzel, serif"
    }
  }'

# SportsBet365 branding (sporty green theme)
curl -X PUT "https://api.staging.nexusgames.xyz/whitelabel/api/v1/tenants/${TENANT_B_ID}/branding" \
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
      "textSecondary": "#A8B2BD"
    },
    "typography": {
      "fontFamily": "Roboto, sans-serif",
      "fontFamilyHeading": "Montserrat, sans-serif"
    }
  }'
```

### 4. Activate Tenants

```bash
# Activate CasinoRoyale
curl -X POST "https://api.staging.nexusgames.xyz/whitelabel/api/v1/admin/tenants/${TENANT_A_ID}/activate" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}"

# Activate SportsBet365
curl -X POST "https://api.staging.nexusgames.xyz/whitelabel/api/v1/admin/tenants/${TENANT_B_ID}/activate" \
  -H "Authorization: Bearer ${ADMIN_TOKEN}"
```

## Expected Output
- Two fully configured, active tenants
- Each tenant accessible via their subdomain
- Distinct branding and feature sets
- Proper jurisdiction and currency configuration

## Verification Steps
1. Access `https://casinoroyale.staging.nexusgames.xyz` - should show gold casino theme
2. Access `https://sportsbet365.staging.nexusgames.xyz` - should show green sports theme
3. Verify feature flags prevent cross-feature access
4. Test player registration on each tenant
