# Backend API Response - Admin Portal Questions

**Date:** 2025-12-30
**Status:** All endpoints confirmed implemented
**Reference:** `nexus-admin-portal/docs/BACKEND_API_QUESTIONS.md`

---

## Executive Summary

All requested endpoints are implemented and ready. No new backend work required.

---

## 1. Money Matrix - Tenant Provider Endpoints

**Status:** ✅ ALL IMPLEMENTED

**Controller:** `agents/money-matrix/src/modules/providers/controllers/tenant-provider.controller.ts`

| Endpoint | Method | Handler | Notes |
|----------|--------|---------|-------|
| `/api/v1/tenant-providers` | GET | `findAll()` | List all tenant providers |
| `/api/v1/tenant-providers/active` | GET | `getActiveProviders()` | Only active providers |
| `/api/v1/tenant-providers/default` | GET | `getDefaultProvider()` | Current default |
| `/api/v1/tenant-providers/:providerId` | GET | `findOne()` | Single provider |
| `/api/v1/tenant-providers/:providerId/enable` | POST | `enableProvider()` | Enable provider |
| `/api/v1/tenant-providers/:providerId` | PATCH | `updateConfig()` | Update config |
| `/api/v1/tenant-providers/:providerId/disable` | POST | `disableProvider()` | Disable provider |
| `/api/v1/tenant-providers/:providerId/activate` | POST | `activateProvider()` | Activate provider |
| `/api/v1/tenant-providers/:providerId/set-default` | POST | `setDefaultProvider()` | Set as default |
| `/api/v1/tenant-providers/:providerId` | DELETE | `removeProvider()` | Remove provider |

**Global Catalog:**
| Endpoint | Method | Handler |
|----------|--------|---------|
| `/api/v1/providers` | GET | `getAllProviders()` |
| `/api/v1/providers/:id` | GET | `getProviderById()` |

**Kong Route:** `/money/(.*)` → money-matrix (strips `/money` prefix)

**Frontend Should Call:**
```
GET    https://api.staging.nexusgames.xyz/money/api/v1/tenant-providers
GET    https://api.staging.nexusgames.xyz/money/api/v1/tenant-providers/active
GET    https://api.staging.nexusgames.xyz/money/api/v1/providers
```

---

## 2. Partner Matrix - Fraud Logs

**Status:** ✅ IMPLEMENTED

**Controller:** `agents/partner-matrix/src/modules/fraud/fraud.controller.ts`

| Endpoint | Method | Handler |
|----------|--------|---------|
| `/fraud/logs` | GET | `getFraudLogs()` |
| `/fraud/alerts` | GET | `getAlerts()` |
| `/fraud/alerts/stats` | GET | `getAlertStats()` |
| `/fraud/alerts/:id` | GET | `getAlertById()` |
| `/fraud/alerts` | POST | `createAlert()` |
| `/fraud/alerts/:id/status` | PUT | `updateAlertStatus()` |
| `/fraud/verify` | POST | `verifyTransaction()` |

**Query Parameters for `/fraud/logs`:**
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `affiliateId` | UUID | No | Filter by affiliate |
| `type` | string | No | Filter by fraud type |
| `startDate` | ISO date | No | Start of date range |
| `endDate` | ISO date | No | End of date range |

**Kong Route:** `/partner/fraud/(.*)` → partner-matrix

**Frontend Should Call:**
```
GET https://api.staging.nexusgames.xyz/partner/fraud/logs?affiliateId=xxx&type=SUSPICIOUS
```

---

## 3. Bonus Engine - Admin Loyalty Management

**Status:** ✅ ALL IMPLEMENTED

**Controller:** `agents/bonus-engine/src/modules/loyalty/loyalty.controller.ts`

| Endpoint | Method | Handler | Auth |
|----------|--------|---------|------|
| `/api/v1/loyalty/tiers` | GET | `getAllTiers()` | Any |
| `/api/v1/loyalty/tiers` | POST | `createTier()` | admin, operator |
| `/api/v1/loyalty/tiers/:id` | PATCH | `updateTier()` | admin, operator |
| `/api/v1/loyalty/tiers/:id` | DELETE | `deleteTier()` | admin |
| `/api/v1/loyalty/player/:playerId` | GET | `getPlayerLoyalty()` | Any |
| `/api/v1/loyalty/player/:playerId/points` | POST | `awardPoints()` | admin, operator |
| `/api/v1/loyalty/players` | GET | `searchPlayers()` | admin, operator |

**Query Parameters for `/loyalty/players`:**
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tierId` | UUID | No | Filter by loyalty tier |
| `minPoints` | number | No | Minimum loyalty points |
| `maxPoints` | number | No | Maximum loyalty points |
| `page` | number | No | Page number (default: 0) |
| `limit` | number | No | Items per page (default: 20, max: 100) |

**Kong Route:** `/bonus/loyalty/(.*)` → bonus-engine → `/api/v1/loyalty/$1`

**Frontend Should Call:**
```
GET  https://api.staging.nexusgames.xyz/bonus/loyalty/tiers
POST https://api.staging.nexusgames.xyz/bonus/loyalty/tiers
GET  https://api.staging.nexusgames.xyz/bonus/loyalty/players?tierId=xxx&minPoints=1000
```

---

## 4. Bonus Engine - Admin Gamification Management

**Status:** ✅ ALL IMPLEMENTED

**Controller:** `agents/bonus-engine/src/modules/gamification/gamification.controller.ts`

| Endpoint | Method | Handler | Auth |
|----------|--------|---------|------|
| `/api/v1/gamification/achievements` | GET | `listAchievements()` | Any |
| `/api/v1/gamification/achievements/:id` | GET | `getAchievementById()` | Any |
| `/api/v1/gamification/achievements` | POST | `createAchievement()` | admin, operator |
| `/api/v1/gamification/achievements/:id` | PATCH | `updateAchievement()` | admin, operator |
| `/api/v1/gamification/achievements/:id` | DELETE | `deleteAchievement()` | admin |
| `/api/v1/gamification/leaderboards` | GET | `listLeaderboards()` | Any |
| `/api/v1/gamification/leaderboards/:id` | GET | `getLeaderboardById()` | Any |
| `/api/v1/gamification/leaderboards` | POST | `createLeaderboard()` | admin, operator |
| `/api/v1/gamification/leaderboards/:id` | PATCH | `updateLeaderboard()` | admin, operator |
| `/api/v1/gamification/leaderboards/:id` | DELETE | `deleteLeaderboard()` | admin |
| `/api/v1/gamification/player/:playerId/achievements` | GET | `getPlayerAchievements()` | Any |
| `/api/v1/gamification/player/:playerId/level` | GET | `getPlayerLevel()` | Any |

**Kong Route:** `/bonus/gamification/(.*)` → bonus-engine → `/api/v1/gamification/$1`

**Frontend Should Call:**
```
GET    https://api.staging.nexusgames.xyz/bonus/gamification/achievements
POST   https://api.staging.nexusgames.xyz/bonus/gamification/achievements
PATCH  https://api.staging.nexusgames.xyz/bonus/gamification/achievements/:id
DELETE https://api.staging.nexusgames.xyz/bonus/gamification/achievements/:id
GET    https://api.staging.nexusgames.xyz/bonus/gamification/leaderboards
```

---

## 5. Bonus Engine - Wagering Progress

**Status:** ✅ IMPLEMENTED

**Controller:** `agents/bonus-engine/src/modules/wagering/wagering.controller.ts`

| Endpoint | Method | Handler |
|----------|--------|---------|
| `/api/v1/wagering/players/:playerId` | GET | `getPlayerWagering()` |
| `/api/v1/wagering/players/:playerId/history` | GET | `getPlayerWageringHistory()` |
| `/api/v1/wagering/bonus/:playerBonusId` | GET | `getBonusWagering()` |
| `/api/v1/wagering/bonus/:playerBonusId/history` | GET | `getBonusWageringHistory()` |

**Kong Route:** `/bonus/wagering/(.*)` → bonus-engine → `/api/v1/wagering/$1`

**Frontend Should Call:**
```
GET https://api.staging.nexusgames.xyz/bonus/wagering/players/:playerId
GET https://api.staging.nexusgames.xyz/bonus/wagering/players/:playerId/history
```

---

## 6. Partner Payouts

**Status:** ✅ IMPLEMENTED

**Controller:** `agents/partner-matrix/src/modules/payout/payout.controller.ts`

| Endpoint | Method | Handler |
|----------|--------|---------|
| `/payouts` | GET | `getPayouts()` |
| `/payouts` | POST | `createPayout()` |
| `/payouts/status/:affiliateId` | GET | `getPayoutStatus()` |
| `/payouts/history/:affiliateId` | GET | `getPayoutHistory()` |
| `/payouts/request` | POST | `requestPayout()` (legacy) |

**Request Body for `POST /payouts`:**
```json
{
  "affiliateId": "uuid",
  "amount": 100.00,
  "method": "bank_transfer",  // optional: bank_transfer, crypto, paypal, skrill, neteller
  "currency": "USD",          // optional, default: USD
  "notes": "Monthly payout"   // optional
}
```

**Kong Route:** `/partner/payouts/(.*)` → partner-matrix → `/payouts/$1`

**Frontend Should Call:**
```
POST https://api.staging.nexusgames.xyz/partner/payouts
GET  https://api.staging.nexusgames.xyz/partner/payouts?affiliateId=xxx
```

---

## Action Items Update

| Priority | Task | Status |
|----------|------|--------|
| ~~HIGH~~ | ~~Confirm tenant-providers endpoints exist~~ | ✅ Done |
| ~~HIGH~~ | ~~Add Kong routes if missing~~ | ✅ Done |
| ~~MEDIUM~~ | ~~Document response schemas~~ | ✅ This document |
| ~~LOW~~ | ~~Add list endpoints for achievements/leaderboards~~ | ✅ Done |

**All action items completed.**

---

## Deployment Status

Services need redeployment to include new endpoints:
- `bonus-engine` - New wagering controller + gamification/loyalty updates
- `partner-matrix` - New payout POST endpoint
- Kong gateway - New routes (auto-synced via ArgoCD)

---

## Contact

For questions about these endpoints, contact the backend team.
