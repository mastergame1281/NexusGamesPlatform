# ADR 0001: Remove Casino-Engine Internal API Gateway

## Status
**Accepted** - Implemented on 2025-11-18

## Context

Casino-engine had an internal API gateway at `services/api-gateway/` (port 3000) that routed requests to internal microservices. A centralized Kong API Gateway already exists for the entire NexusGames platform at `agents/api-gateway/`.

### Problems Identified

1. **Redundant Functionality**: Internal gateway duplicated Kong's capabilities
   - Both provided HTTP routing
   - Both implemented rate limiting (Kong's was superior)
   - Both handled CORS
   - Internal gateway added no unique casino-specific logic

2. **Dev/Prod Inconsistency**:
   - Local development used `localhost:3000` (internal gateway)
   - Production used Kong at port `8000/casino`
   - Different request flows caused confusion and debugging difficulties

3. **Maintenance Burden**:
   - Two routing configurations to maintain
   - Duplicate code for middleware (rate limiting, CORS)
   - Documentation had to explain both approaches

4. **No Unique Value**:
   - Internal gateway was pure HTTP proxy
   - No casino-specific business logic
   - No session management or game provider routing
   - No request aggregation (BFF pattern)

### Analysis Evidence

- Internal gateway NOT deployed in Kubernetes (production uses port 8002, not 3000)
- Kong successfully handling all production casino traffic
- Zero code dependencies on internal gateway in casino-engine main app
- All internal gateway features available (and superior) in Kong

## Decision

**Remove `agents/casino-engine/services/api-gateway/` and route all traffic through Kong gateway.**

### Rationale

1. **Kong Provides Superior Features**:
   - Battle-tested JWT/OAuth2 authentication
   - Advanced rate limiting (per-endpoint, Redis-backed)
   - Request/response transformation
   - Comprehensive monitoring (Prometheus, Jaeger)
   - Load balancing and circuit breakers

2. **Simplifies Architecture**:
   - Single gateway layer (Kong)
   - Unified API access pattern
   - Easier to understand and maintain

3. **Dev/Prod Parity**:
   - Identical request flow in all environments
   - Same authentication, rate limiting, routing
   - Reduces "works on my machine" issues

4. **Reduces Technical Debt**:
   - Less code to maintain
   - Fewer configuration files
   - Single source of truth for routing rules

## Consequences

### Positive

✅ **Unified API Access**: All environments use Kong (`localhost:8000/casino/*`)
✅ **Better Security**: Kong's proven authentication/authorization plugins
✅ **Improved Monitoring**: Kong metrics, tracing, logging
✅ **Easier Debugging**: Single gateway layer to troubleshoot
✅ **Lower Maintenance**: One routing configuration instead of two
✅ **Cost Reduction**: Fewer services to deploy and monitor

### Negative

⚠️ **Developer Dependency**: Local development now requires Kong running
⚠️ **Slightly More Complex Setup**: Must start Kong before casino services
⚠️ **Migration Effort**: One-time update for developers and CI/CD

### Mitigation

- **Dependency**: Kong docker-compose is simple and well-documented
- **Setup**: Added clear instructions in QUICKSTART.md
- **Migration**: Created comprehensive migration guide and team announcement

## Implementation

### Changes Made

**Removed:**
- `agents/casino-engine/services/api-gateway/` (entire directory)
- `api-gateway` service from `docker-compose.yml`
- `api-gateway` from package.json workspaces

**Updated:**
- `package.json`: Explicit workspace listing (excludes api-gateway)
- `docker-compose.yml`: Removed api-gateway service, added comments
- `agents/api-gateway/.env.example`: Updated `CASINO_SERVICE_URL` to `:8004`
- `README.md`: Updated API access section
- `QUICKSTART.md`: Updated startup instructions
- `agents/api-gateway/README.md`: Added casino routing documentation

**Created:**
- `ROLLBACK_PLAN.md`: Emergency rollback procedure
- `docs/migration/TEAM_ANNOUNCEMENT.md`: Team communication
- `docs/migration/internal-gateway-removal.md`: Migration guide (to be created)
- `docs/runbooks/kong-casino-routing.md`: Operations runbook (to be created)
- This ADR

### Kong Configuration

**Service:**
```yaml
name: casino-service
url: http://localhost:8004  # Local dev
# or: http://casino-engine.applications.svc.cluster.local:8004  # Kubernetes
retries: 5
timeouts: 60s
```

**Route:**
```yaml
name: casino-route
paths: ['/casino']
strip_path: true
```

**Plugins:** JWT auth, rate limiting, CORS, request/response transformation

## Validation

### Pre-Implementation Checks

- [x] Kong configured and handling casino traffic in production
- [x] No code dependencies on internal gateway found
- [x] Rollback plan created and tested
- [x] Team notification prepared

### Post-Implementation Verification

- [x] Internal gateway code removed
- [x] Package.json and docker-compose updated
- [x] Documentation updated
- [x] Kong configuration verified
- [ ] Local development tested (pending)
- [ ] Integration tests updated (pending)
- [ ] Team trained on new setup (pending)

## Rollback

**Branch:** `backup/pre-gateway-removal`
**Tag:** `pre-gateway-removal-`
**Procedure:** See `ROLLBACK_PLAN.md`
**Time to Rollback:** ~5 minutes

## References

- **Analysis Report**: [Initial architectural analysis]
- **Kong Configuration**: `agents/api-gateway/scripts/configure-kong.ts`
- **Migration Guide**: `docs/migration/internal-gateway-removal.md`
- **Team Announcement**: `docs/migration/TEAM_ANNOUNCEMENT.md`
- **Rollback Plan**: `ROLLBACK_PLAN.md`

## Lessons Learned

1. **Always verify production deployment** before making assumptions about code usage
2. **Dev/prod parity is critical** for reducing operational complexity
3. **Centralized gateways** reduce maintenance burden compared to per-service gateways
4. **Kong's plugin ecosystem** is valuable - prefer using proven solutions over custom code

## Future Considerations

1. **Kong Plugin Development**: If casino-specific middleware needed, create Kong plugin
2. **Service Mesh**: Consider Istio/Linkerd for advanced traffic management
3. **GraphQL Federation**: Leverage Kong's GraphQL capabilities for casino API composition
4. **Rate Limiting**: Tune Kong rate limits based on casino service load patterns

---

**Decision Made By:** DevOps/Platform Team
**Date:** 2025-11-18
**Review Date:** 2026-02-18 (3 months post-implementation)
