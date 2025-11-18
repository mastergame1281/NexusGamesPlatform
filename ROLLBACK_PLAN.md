# Rollback Plan - Internal Gateway Removal

## Pre-Migration State
- Internal gateway: agents/casino-engine/services/api-gateway/
- Local access: http://localhost:3000
- Docker Compose: Runs api-gateway service on port 3000
- Services: 7 total (api-gateway + 6 casino services)

## Rollback Procedure

### Option 1: Quick Rollback (Git Branch)
```bash
# Stop current services
cd agents/casino-engine
docker-compose down -v

# Switch to backup branch
git checkout backup/pre-gateway-removal

# Restart services
docker-compose up -d

# Verify internal gateway works
curl http://localhost:3000/health
```

### Option 2: Using Git Tag
```bash
# Stop current services
cd agents/casino-engine
docker-compose down -v

# Checkout tagged version
git checkout pre-gateway-removal-

# Restart services
docker-compose up -d

# Verify
curl http://localhost:3000/health
```

### Option 3: Manual File Restoration
If branches are unavailable, restore from git history:
```bash
git checkout HEAD~1 -- agents/casino-engine/services/api-gateway/
git checkout HEAD~1 -- agents/casino-engine/docker-compose.yml
git checkout HEAD~1 -- agents/casino-engine/package.json

# Restart
docker-compose down && docker-compose up -d
```

## Verification After Rollback

1. **Check Internal Gateway Status:**
   ```bash
   curl http://localhost:3000/health
   # Expected: 200 OK
   ```

2. **Test API Endpoints:**
   ```bash
   curl http://localhost:3000/api/games
   # Expected: Game list response
   ```

3. **Check All Services Running:**
   ```bash
   docker ps | grep casino
   # Should show 7 containers including nexus-api-gateway
   ```

## Time to Rollback
**Estimated: 3-5 minutes**

## Emergency Contacts
- Tech Lead: [Your Contact]
- DevOps Team: [Contact]
- On-Call Engineer: [Contact]

## When to Rollback

Rollback if:
- Kong gateway completely fails
- Casino services inaccessible via Kong
- Critical production issues within first 24h
- Team unable to work due to local dev issues

## Post-Rollback Actions

1. Document what failed
2. Notify team of rollback
3. Schedule post-mortem
4. Plan remediation strategy

---

**Created:** $(date)
**Branch:** backup/pre-gateway-removal
**Tag:** pre-gateway-removal-
