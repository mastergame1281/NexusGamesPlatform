# Auth Migration Progress Tracker

## Overview
Centralizing authentication to auth-service while maintaining domain-specific data in respective services.

---

## Phase 1: Auth-Service Enhancement
**Status:** ✅ Complete

### Tasks
| Task | Status | Notes |
|------|--------|-------|
| Add `permissions` field to User entity | ✅ Done | Added to user.entity.ts |
| Add `SERVICE` type to UserType enum | ✅ Done | Already existed |
| Enhance `/internal/users/sync` endpoint | ✅ Done | Already existed |
| Update registration to call domain services | ✅ Done | Calls gammatrix/partner-matrix |

### Files Modified
- [x] `agents/auth-service/src/modules/identity/entities/user.entity.ts` - Added permissions field
- [x] `agents/auth-service/src/modules/identity/identity.service.ts` - Added domain service calls
- [x] `agents/auth-service/src/modules/identity/identity.module.ts` - Added HttpModule

---

## Phase 2: Gammatrix-Core Internal Endpoints
**Status:** ✅ Complete

### Tasks
| Task | Status | Notes |
|------|--------|-------|
| Create `/internal/players` POST endpoint | ✅ Done | Accepts player from auth-service |
| Create `/internal/players/:id` GET endpoint | ✅ Done | Returns player domain data |
| Create `/internal/players/:id/claims` GET endpoint | ✅ Done | For token enrichment |
| Add InternalApiKeyGuard | ✅ Done | Secures internal endpoints |
| Create internal.module.ts | ✅ Done | Registered in app.module |

### Files Created
- [x] `agents/gammatrix-core/src/modules/internal/internal.module.ts`
- [x] `agents/gammatrix-core/src/modules/internal/internal.controller.ts`
- [x] `agents/gammatrix-core/src/modules/internal/internal.service.ts`
- [x] `agents/gammatrix-core/src/modules/internal/dto/create-player.dto.ts`
- [x] `agents/gammatrix-core/src/modules/internal/guards/internal-api-key.guard.ts`
- [x] `agents/gammatrix-core/src/app.module.ts` - Added InternalModule import

---

## Phase 3: Partner-Matrix Internal Endpoints
**Status:** ✅ Complete

### Tasks
| Task | Status | Notes |
|------|--------|-------|
| Create `/internal/affiliates` POST endpoint | ✅ Done | Accepts affiliate from auth-service |
| Create `/internal/affiliates/:id` GET endpoint | ✅ Done | Returns affiliate domain data |
| Create `/internal/affiliates/:id/claims` GET endpoint | ✅ Done | For token enrichment |
| Add InternalApiKeyGuard | ✅ Done | Secures internal endpoints |

### Files Created
- [x] `agents/partner-matrix/src/modules/internal/internal.module.ts`
- [x] `agents/partner-matrix/src/modules/internal/internal.controller.ts`
- [x] `agents/partner-matrix/src/modules/internal/internal.service.ts`
- [x] `agents/partner-matrix/src/modules/internal/dto/create-affiliate.dto.ts`
- [x] `agents/partner-matrix/src/modules/internal/guards/internal-api-key.guard.ts`
- [x] `agents/partner-matrix/src/app.module.ts` - Added InternalModule import

---

## Phase 4: Migration Scripts
**Status:** ✅ Complete

### Tasks
| Task | Status | Notes |
|------|--------|-------|
| Create player migration script | ✅ Done | scripts/migrate-players-to-auth.ts |
| Create affiliate migration script | ✅ Done | scripts/migrate-affiliates-to-auth.ts |
| Test migration in staging | ⬜ Pending | |
| Run migration in production | ⬜ Pending | |

### Files Created
- [x] `scripts/migrate-players-to-auth.ts`
- [x] `scripts/migrate-affiliates-to-auth.ts`

### Usage
```bash
# Dry run (no changes)
DRY_RUN=true AUTH_SERVICE_URL=http://localhost:3001 npx ts-node scripts/migrate-players-to-auth.ts

# Actual migration
AUTH_SERVICE_URL=http://localhost:3001 INTERNAL_API_KEY=your-key npx ts-node scripts/migrate-players-to-auth.ts
```

---

## Phase 5: Update Domain Services Auth Flow
**Status:** ✅ Complete

### Gammatrix-Core
| Task | Status | Notes |
|------|--------|-------|
| Add login/register proxy to auth-service | ✅ Done | auth-service.client.ts updated |
| Add USE_CENTRALIZED_AUTH flag | ✅ Done | Feature flag for gradual rollout |
| Login with auth-service fallback | ✅ Done | Tries auth-service first, falls back to local |

### Partner-Matrix
| Task | Status | Notes |
|------|--------|-------|
| Verify auth delegation works | ✅ Done | Already delegates to auth-service |

### Files Modified
- [x] `agents/gammatrix-core/src/clients/auth-service.client.ts` - Added login/register/refresh methods
- [x] `agents/gammatrix-core/src/modules/auth/auth.service.ts` - Added centralized auth with fallback

---

## Phase 6: Update Consumer Services
**Status:** ✅ Complete (Already Implemented)

### Money-Matrix
| Task | Status | Notes |
|------|--------|-------|
| Auth-service client | ✅ Done | Already exists in clients/auth-service.client.ts |
| JWT guard with introspect | ✅ Done | Uses auth-service validation |
| Kong header support | ✅ Done | Extracts user from Kong headers |

### Bonus-Engine
| Task | Status | Notes |
|------|--------|-------|
| Auth-service client | ✅ Done | Already exists in clients/auth-service.client.ts |
| JWT guard with introspect | ✅ Done | Uses auth-service + local fallback |
| Internal API key support | ✅ Done | For service-to-service calls |

### Casino-Engine (Aggregator)
| Task | Status | Notes |
|------|--------|-------|
| Auth-service client | ✅ Done | Already exists |
| JWT guard with introspect | ✅ Done | Uses auth-service + local fallback |
| Kong header support | ✅ Done | Multi-level validation |

---

## Implementation Log

### 2024-12-07
- Created architecture document (`docs/CentralizedAuthArchitecture.md`)
- Created progress tracker
- **Phase 1 Complete:**
  - Added `permissions` field to User entity
  - Updated registration to support type (PLAYER/AFFILIATE)
  - Registration now calls domain services to create records
- **Phase 2 Complete:**
  - Created internal module for gammatrix-core
  - POST /internal/players endpoint for player creation
  - GET /internal/players/:id for player lookup
  - GET /internal/players/:id/claims for token enrichment
- **Phase 3 Complete:**
  - Created internal module for partner-matrix
  - POST /internal/affiliates endpoint for affiliate creation
  - GET /internal/affiliates/:id for affiliate lookup
  - GET /internal/affiliates/:id/claims for token enrichment
- **Phase 4 Complete:**
  - Created migration scripts for players and affiliates
  - Scripts support dry-run mode and batch processing
- **Phase 5 Complete:**
  - Updated gammatrix-core auth service with centralized login
  - Added USE_CENTRALIZED_AUTH feature flag
  - Login tries auth-service first, falls back to local
- **Phase 6 Complete:**
  - Verified money-matrix, bonus-engine, casino-engine already have auth-service integration
  - All services use auth-service for token validation with local fallback

---

## API Endpoints Summary

### Auth-Service (New/Modified)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/auth/register` | POST | Register with type (PLAYER/AFFILIATE) |
| `/api/v1/auth/login` | POST | Centralized login |
| `/api/v1/auth/refresh` | POST | Refresh tokens |
| `/api/v1/internal/users/sync` | POST | Sync user from external service |
| `/api/v1/internal/tokens/introspect` | POST | Validate JWT token |

### Gammatrix-Core (New)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/internal/players` | POST | Create player from auth-service |
| `/api/v1/internal/players/:id` | GET | Get player domain data |
| `/api/v1/internal/players/:id/claims` | GET | Get player claims for token |
| `/api/v1/internal/health` | GET | Health check |

### Partner-Matrix (New)
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/internal/affiliates` | POST | Create affiliate from auth-service |
| `/api/v1/internal/affiliates/:id` | GET | Get affiliate domain data |
| `/api/v1/internal/affiliates/:id/claims` | GET | Get affiliate claims for token |
| `/api/v1/internal/health` | GET | Health check |

---

## Environment Variables Required

```env
# Auth-Service
GAMMATRIX_URL=http://gammatrix-core:3000
PARTNER_MATRIX_URL=http://partner-matrix:3000
INTERNAL_API_KEY=your-secure-key

# Gammatrix-Core (new)
USE_CENTRALIZED_AUTH=true  # Set to 'true' to enable centralized auth

# All Services
INTERNAL_API_KEY=your-secure-key
AUTH_SERVICE_URL=http://auth-service:3000
AUTH_SERVICE_API_KEY=your-internal-key
```

---

## Rollback Plan

### If auth-service fails:
1. All services have fallback to local JWT validation
2. Set `USE_CENTRALIZED_AUTH=false` in gammatrix-core to revert to local auth
3. Keep password hashes in domain DBs until fully confident

### Database rollback:
- Keep backup of Player.password column until fully migrated
- Keep backup of Affiliate.passwordHash until fully migrated

---

## Next Steps (Post-Migration)

1. **Enable centralized auth:** Set `USE_CENTRALIZED_AUTH=true` in gammatrix-core
2. **Run migration scripts:** Sync existing users to auth-service
3. **Monitor:** Watch for auth failures in logs
4. **Remove fallbacks:** Once stable, remove local JWT validation
5. **Clean up:** Remove password columns from domain tables
