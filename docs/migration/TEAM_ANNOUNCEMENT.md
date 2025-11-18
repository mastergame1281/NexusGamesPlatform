# 📢 Casino-Engine Gateway Consolidation - Team Announcement

## Summary

We're removing the redundant internal API gateway from casino-engine and consolidating all routing through Kong gateway.

## What's Changing

**BEFORE:**
- Local Dev: Casino APIs at `http://localhost:3000`
- Production: Casino APIs via Kong at `:8000/casino`
- **Problem:** Different architecture in dev vs production

**AFTER:**
- All Environments: Casino APIs via Kong at `http://localhost:8000/casino`
- **Benefit:** Dev/prod parity, simplified architecture

## Why This Change?

1. **Redundancy:** Internal gateway duplicates Kong functionality
2. **Inconsistency:** Local dev (:3000) ≠ Production (Kong :8000)
3. **Maintenance:** Two routing configurations to maintain
4. **No Unique Value:** Internal gateway is pure HTTP proxy

## Timeline

- **Planning:** Completed
- **Implementation:** [To be scheduled]
- **Rollout:** [Date TBD]
- **Rollback Available:** Yes (5 min recovery time)

## Impact Assessment

### Who's Affected?
- ✅ All developers working on casino-engine
- ✅ CI/CD pipelines using casino APIs
- ✅ Integration tests referencing `:3000`

### What's NOT Affected?
- ❌ Production (already uses Kong)
- ❌ Other microservices
- ❌ API contracts (endpoints remain same)

## Action Required (After Merge)

### For Developers

1. **Pull latest code:**
   ```bash
   git pull origin main  # or your working branch
   ```

2. **Clean old environment:**
   ```bash
   cd agents/casino-engine
   docker-compose down -v
   ```

3. **Start Kong first** (if not running):
   ```bash
   cd agents/api-gateway
   docker-compose up -d
   npm run configure-kong
   ```

4. **Start casino services:**
   ```bash
   cd agents/casino-engine
   docker-compose up -d
   ```

5. **Update bookmarks/scripts:**
   - Old: `http://localhost:3000/api/games`
   - New: `http://localhost:8000/casino/games`

### For CI/CD Pipelines

Update test scripts and environment variables:
```bash
# Old
CASINO_URL=http://localhost:3000

# New
CASINO_URL=http://localhost:8000/casino
```

### For Integration Tests

Update base URLs:
```javascript
// Old
const CASINO_API = 'http://localhost:3000';

// New
const CASINO_API = 'http://localhost:8000/casino';
```

## Resources

📚 **Documentation:**
- Migration Guide: `docs/migration/internal-gateway-removal.md`
- Rollback Plan: `ROLLBACK_PLAN.md`
- Architecture Decision: `docs/adr/0001-remove-casino-internal-gateway.md`

🔧 **Troubleshooting:**
- Runbook: `docs/runbooks/kong-casino-routing.md`
- Kong Setup: `agents/api-gateway/README.md`

## Benefits

✅ **Simplified Architecture:** Single gateway layer
✅ **Dev/Prod Parity:** Identical request flow everywhere
✅ **Better Security:** Kong's battle-tested auth plugins
✅ **Improved Monitoring:** Prometheus + Jaeger via Kong
✅ **Less Maintenance:** One routing config instead of two

## Rollback Plan

If issues arise:
```bash
git checkout backup/pre-gateway-removal
docker-compose down && docker-compose up -d
```

**Rollback time:** ~5 minutes
**Backup branch:** `backup/pre-gateway-removal`

## Questions & Support

❓ **Have questions?** Reply to this message or contact:
- [Your Name/Team]
- DevOps Team: [Contact]

🚨 **Issues after migration?**
- Check troubleshooting guide
- Contact on-call engineer
- We can rollback quickly if needed

## Timeline & Next Steps

1. ✅ **Phase 1 Complete:** Planning & analysis
2. 🔄 **Phase 2 In Progress:** Code changes
3. ⏳ **Phase 3 Pending:** Testing & validation
4. ⏳ **Phase 4 Pending:** Documentation & rollout

**Expected Merge:** [Date]
**Team Training:** [Schedule walkthrough session]

---

**This is a low-risk, high-value refactoring.** Kong is already handling production traffic successfully. We're simply aligning local development to match.

Thank you for your cooperation!

---
*Last Updated: [Date]*
*Questions? Contact: [Your Contact Info]*
