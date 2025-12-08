# Prompt 06: Tenant-Player Isolation Guide

## Context
Players must be completely isolated per tenant. A player registered on CasinoRoyale cannot access SportsBet365 and vice versa.

## Current Architecture

### Player Registration Flow
```
Frontend (tenant subdomain) → Auth-Service → Gammatrix-Core
                                    ↓
                            JWT with tenantId
```

### Database Structure
```
auth-service.users
├── id (UUID)
├── email (unique per tenant)
├── tenantId ← CRITICAL ISOLATION FIELD
└── ...

gammatrix-core.players
├── id (UUID, same as auth-service user.id)
├── email
├── tenantId ← CRITICAL ISOLATION FIELD
└── ...
```

## Task: Register Players on Each Tenant

### 1. Register Player on CasinoRoyale

```bash
# Player registration on CasinoRoyale tenant
curl -X POST "https://casinoroyale.staging.nexusgames.xyz/auth/api/v1/register" \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: ${TENANT_A_ID}" \
  -d '{
    "email": "player1@example.com",
    "password": "SecurePass123!",
    "username": "royalplayer1",
    "firstName": "John",
    "lastName": "Doe",
    "country": "MT",
    "currency": "EUR",
    "acceptTerms": true,
    "acceptPrivacy": true
  }'
```

**Expected Response:**
```json
{
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "user": {
    "id": "uuid-player-1",
    "email": "player1@example.com",
    "username": "royalplayer1",
    "tenantId": "${TENANT_A_ID}"
  }
}
```

### 2. Register Same Email on SportsBet365 (Should Work - Different Tenant)

```bash
# Same email, different tenant - should succeed
curl -X POST "https://sportsbet365.staging.nexusgames.xyz/auth/api/v1/register" \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: ${TENANT_B_ID}" \
  -d '{
    "email": "player1@example.com",
    "password": "DifferentPass456!",
    "username": "betplayer1",
    "firstName": "John",
    "lastName": "Doe",
    "country": "GB",
    "currency": "GBP",
    "acceptTerms": true,
    "acceptPrivacy": true
  }'
```

**Expected:** Success - same email allowed on different tenant

### 3. Verify Cross-Tenant Access is Blocked

```bash
# Try to login to SportsBet365 with CasinoRoyale token
CASINO_TOKEN="eyJ...from_casino_login..."

curl -X GET "https://sportsbet365.staging.nexusgames.xyz/api/v1/players/me" \
  -H "Authorization: Bearer ${CASINO_TOKEN}"
```

**Expected Response:**
```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "message": "Access denied to this tenant"
}
```

## Isolation Verification Checklist

| Test Case | Expected Result |
|-----------|-----------------|
| Register on Tenant A | Success, tenantId = A |
| Register same email on Tenant B | Success, tenantId = B |
| Login to Tenant A | Success |
| Login to Tenant B with Tenant A creds | Fail (user not found) |
| Access Tenant B API with Tenant A token | Fail (403 Forbidden) |
| Query players on Tenant A | Only returns Tenant A players |

## Database Verification

```sql
-- Verify player isolation in auth-service
SELECT id, email, tenant_id, username
FROM users
WHERE email = 'player1@example.com';

-- Should return 2 rows with different tenant_ids

-- Verify player isolation in gammatrix-core
SELECT id, email, tenant_id, username
FROM players
WHERE email = 'player1@example.com';

-- Should return 2 rows with different tenant_ids
```

## Security Notes

1. **JWT Contains tenantId**: Every JWT token includes `tenantId` claim
2. **Middleware Validates**: TenantResolverMiddleware checks `user.tenantId === resolvedTenantId`
3. **Super Admin Bypass**: Only `SUPER_ADMIN` role can access cross-tenant
4. **Same Error Response**: Use same error for "not found" and "wrong tenant" to prevent enumeration
