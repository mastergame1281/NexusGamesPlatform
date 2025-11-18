# Migration Guide: Casino Internal Gateway Removal

## Overview

The casino-engine internal API gateway (`services/api-gateway/`) has been removed. All API access now goes through the centralized Kong gateway.

## What Changed

### Before
```
Local Dev:  Client → Internal Gateway :3000 → Casino Services
Production: Client → Kong :8000 → Casino-Engine :8002 → Services
```

### After
```
All Envs:   Client → Kong :8000/casino → Casino Services
```

## Impact Summary

| Aspect | Before | After | Impact |
|--------|--------|-------|--------|
| **Local API URL** | `localhost:3000/api/games` | `localhost:8000/casino/games` | 🔴 Breaking |
| **Production API** | `kong:8000/casino` | `kong:8000/casino` | ✅ No change |
| **Services** | 7 (including api-gateway) | 6 (api-gateway removed) | ℹ️ Info |
| **Docker Containers** | 8 total | 7 total | ℹ️ Info |
| **Startup Dependency** | None (all independent) | Kong must start first | ⚠️ Requires action |

## Action Required

### For All Developers

#### Step 1: Pull Latest Code

```bash
git checkout main  # or your target branch
git pull origin main
```

#### Step 2: Clean Old Environment

```bash
cd agents/casino-engine
docker-compose down -v

# Remove old images (optional but recommended)
docker system prune -f
```

#### Step 3: Start Kong Gateway

If Kong isn't already running:

```bash
cd agents/api-gateway
docker-compose up -d

# Wait for Kong to be healthy
docker-compose logs -f kong
# Watch for: "start worker process"

# Configure Kong routes
npm install  # If first time
npm run configure-kong
```

**Verify Kong is ready:**
```bash
curl http://localhost:8001/status
# Expected: {"database":{"reachable":true},...}

curl http://localhost:8000/
# Expected: {"message":"no Route matched with those values"}
```

#### Step 4: Start Casino Services

```bash
cd agents/casino-engine
docker-compose up -d

# Watch startup
docker-compose logs -f
```

#### Step 5: Test New Endpoints

```bash
# Via Kong (new way)
curl http://localhost:8000/casino/games

# Direct service access (debugging only)
curl http://localhost:3001/games  # game-catalog
```

#### Step 6: Update Your Bookmarks/Scripts

Update all references:

**Postman/Thunder Client:**
```
Old: http://localhost:3000/api/games
New: http://localhost:8000/casino/games
```

**Shell Scripts:**
```bash
# Old
CASINO_URL=http://localhost:3000

# New
CASINO_URL=http://localhost:8000/casino
```

**Code/Tests:**
```javascript
// Old
const CASINO_API = 'http://localhost:3000';

// New
const CASINO_API = 'http://localhost:8000/casino';
```

### For CI/CD Pipelines

Update environment variables in:
- GitHub Actions workflows (`.github/workflows/*.yml`)
- GitLab CI (`.gitlab-ci.yml`)
- Jenkins pipelines
- Docker Compose files used in CI

**Example:**
```yaml
# .github/workflows/casino-tests.yml
env:
  CASINO_URL: http://localhost:8000/casino  # Was: http://localhost:3000
```

### For Integration Tests

Update test configuration files:

**Jest/Vitest:**
```javascript
// test/config.ts
export const CASINO_BASE_URL = process.env.CASINO_URL || 'http://localhost:8000/casino';
```

**Postman/Newman:**
```json
{
  "values": [
    {
      "key": "base_url",
      "value": "http://localhost:8000/casino"
    }
  ]
}
```

## Troubleshooting

### Issue: "Connection refused on port 3000"

**Cause:** Port 3000 no longer used

**Solution:** Use Kong at port 8000:
```bash
curl http://localhost:8000/casino/games
```

### Issue: "Connection refused on port 8000"

**Cause:** Kong not started

**Solution:**
```bash
cd agents/api-gateway
docker-compose up -d
docker-compose logs kong  # Check for errors
```

### Issue: Kong returns "no Route matched"

**Cause:** Kong routes not configured

**Solution:**
```bash
cd agents/api-gateway
npm run configure-kong

# Verify route exists
curl http://localhost:8001/routes | jq '.data[] | select(.paths[] | contains("casino"))'
```

### Issue: Kong returns "503 Service Unavailable"

**Cause:** Casino services not running

**Solution:**
```bash
# Check casino services
docker ps | grep casino

# Start if needed
cd agents/casino-engine
docker-compose up -d

# Check logs
docker-compose logs game-catalog
```

### Issue: "I need to test a single service directly"

**Solution:** Direct access still available for debugging:

```bash
# Game Catalog
curl http://localhost:3001/games

# Lobby Service
curl http://localhost:3003/lobby/categories

# Session Service
curl http://localhost:3004/sessions

# Free Rounds
curl http://localhost:3005/free-rounds

# Content Service
curl http://localhost:3006/content
```

### Issue: Kong authentication errors

**Cause:** JWT plugin may be enabled

**Solution:**
For local development, you can disable JWT temporarily:

```bash
# Check JWT plugin
curl http://localhost:8001/plugins | jq '.data[] | select(.name == "jwt")'

# If you need to disable it for local testing
# (Contact DevOps team for proper configuration)
```

## Rollback Procedure

If you encounter blocking issues:

### Quick Rollback

```bash
# Stop current services
cd agents/casino-engine
docker-compose down -v

# Switch to backup branch
git checkout backup/pre-gateway-removal

# Restart with old setup
docker-compose up -d

# Verify internal gateway works
curl http://localhost:3000/health
```

### Return to New Setup

```bash
# Stop old services
docker-compose down

# Return to main branch
git checkout main

# Start Kong
cd agents/api-gateway
docker-compose up -d

# Start casino services
cd ../casino-engine
docker-compose up -d
```

## Verification Checklist

After migration, verify:

- [ ] Kong gateway running: `docker ps | grep kong`
- [ ] Kong status healthy: `curl http://localhost:8001/status`
- [ ] Casino route configured: `curl http://localhost:8001/routes | grep casino`
- [ ] Casino services running: `docker ps | grep casino`
- [ ] API accessible via Kong: `curl http://localhost:8000/casino/games`
- [ ] Bookmarks/scripts updated
- [ ] Tests passing with new URLs
- [ ] CI/CD pipelines updated

## Getting Help

**Questions about migration?**
- Check troubleshooting section above
- See Kong setup: `agents/api-gateway/README.md`
- Review ADR: `docs/adr/0001-remove-casino-internal-gateway.md`

**Still stuck?**
- Contact DevOps team
- Post in #engineering-support Slack channel
- Check runbook: `docs/runbooks/kong-casino-routing.md`

**Found a bug?**
- Create GitHub issue with `migration` label
- Include error logs and steps to reproduce

## Timeline

- **Planning Completed:** 2025-11-18
- **Implementation:** 2025-11-18
- **Team Notification:** [Pending]
- **Rollout:** [Pending]
- **Rollback Available Until:** [30 days post-rollout]

## FAQ

### Q: Why remove the internal gateway?

A: It was redundant with Kong, unused in production, and created dev/prod inconsistency. Kong provides superior features.

### Q: Will this affect production?

A: No. Production already uses Kong exclusively. This aligns local development with production.

### Q: Do I need to change my application code?

A: Only if your code hardcoded `localhost:3000`. Update to use environment variables pointing to Kong.

### Q: Can I still access services directly?

A: Yes, for debugging. Services still expose their ports (3001-3006).

### Q: What if Kong goes down?

A: Fallback to direct service access temporarily, but this should be rare. Kong is production-grade and highly reliable.

### Q: Will this slow down local development?

A: No. Kong adds minimal latency (<10ms typical). Benefits of dev/prod parity outweigh minor overhead.

### Q: How do I test without authentication locally?

A: Configure Kong JWT plugin to allow anonymous access for local development (contact DevOps for guidance).

---

**Last Updated:** 2025-11-18
**Document Owner:** DevOps Team
**Feedback:** Submit issues or PRs to improve this guide
