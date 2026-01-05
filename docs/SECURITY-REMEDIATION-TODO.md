# Security Remediation TODO

**Created:** 2026-01-05
**Priority:** HIGH
**Estimated Effort:** 2-3 days

## Summary

100+ vulnerabilities across 6 services. All HIGH severity issues require NestJS v11 upgrade.

---

## TODO List

### Phase 1: Preparation
- [ ] Create branch `feature/nestjs-v11-upgrade`
- [ ] Verify Node.js 20+ installed (NestJS 11 requirement)
- [ ] Review NestJS 11 migration guide: https://docs.nestjs.com/migration-guide

### Phase 2: Service Upgrades

| Service | Vulnerabilities | Status |
|---------|-----------------|--------|
| [ ] auth-service | 16 (11 high) | Pending |
| [ ] money-matrix | 20 (15 high) | Pending |
| [ ] gammatrix-core | 18 (13 high) | Pending |
| [ ] bonus-engine | 25 (20 high) | Pending |
| [ ] white-label-engine | 16 (11 high) | Pending |
| [ ] partner-matrix | 23 (18 high) | Pending |

### Phase 3: Per-Service Steps

For each service in `agents/`:

```bash
cd agents/<service-name>

# 1. Update dependencies
npm install @nestjs/common@^11.1.11 @nestjs/core@^11.1.11 \
  @nestjs/platform-express@^11.1.11 @nestjs/cli@^11.0.14 \
  @nestjs/microservices@^11.1.11 @nestjs/testing@^11.1.11

# 2. Fix remaining vulnerabilities
npm audit fix

# 3. Run tests
npm test

# 4. Build
npm run build

# 5. Verify
npm audit
```

### Phase 4: Validation
- [ ] Run full test suite on all services
- [ ] Verify `npm audit` shows 0 high/critical across all services
- [ ] Test inter-service communication
- [ ] Deploy to staging
- [ ] Run integration tests

### Phase 5: Deployment
- [ ] Create PR for review
- [ ] Schedule maintenance window
- [ ] Deploy to production
- [ ] Monitor for errors

---

## Key Packages to Upgrade

| Package | From | To |
|---------|------|-----|
| @nestjs/core | 10.x | 11.1.11 |
| @nestjs/cli | 10.x | 11.0.14 |
| @nestjs/platform-express | 10.x | 11.1.11 |
| @nestjs/microservices | 10.x | 11.1.11 |
| @nestjs/testing | 10.x | 11.1.11 |
| @nestjs/typeorm | 10.x | 11.0.0 |
| @nestjs/swagger | 7.x | 11.2.3 |
| @nestjs/schedule | 4.x | 6.1.0 |
| @nestjs/graphql | 12.x | 13.2.3 |
| @nestjs/apollo | 12.x | 13.2.3 |
| @nestjs/bull | 10.x | 11.0.4 |

---

## Quick Fix Script

Save as `scripts/upgrade-nestjs.sh`:

```bash
#!/bin/bash
SERVICES=(auth-service money-matrix gammatrix-core bonus-engine white-label-engine partner-matrix)

for svc in "${SERVICES[@]}"; do
  echo "=== $svc ==="
  cd agents/$svc
  npm audit fix --force
  npm test || echo "FAILED: $svc"
  cd ../..
done
```

---

## Notes

- Breaking changes expected - review NestJS 11 changelog
- Express adapter API may have changed
- GraphQL schema-first has deprecations
- Requires Node.js 20+
