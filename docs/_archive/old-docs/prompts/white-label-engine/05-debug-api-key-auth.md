# API Key Authentication Debug Prompt - White-Label-Engine

## Purpose
Debug API key authentication failures.

## Prompt Template

```
Debug API key authentication failure in white-label-engine:

Error: 401 Unauthorized or "Invalid API key"
Request headers: [include Authorization or X-API-Key]

ApiKeyGuard flow (api-key.guard.ts):
1. Extract key from Bearer token, X-API-Key header, or query param
2. Parse key.secret format (split on '.')
3. Find key in DB: apiKeyRepository.findOne({ where: { key } })
4. Compare secret with bcrypt.compare(providedSecret, storedHash)
5. Check status === 'ACTIVE' and not expired
6. Verify rate limits not exceeded

Debug checklist:
- Key format correct? (nxg_xxxxx.yyyyy)
- Key exists in tenant_api_keys table?
- Secret hashed correctly during creation?
- Key status is ACTIVE?
- Rate limits (per minute/hour/day) not exceeded?
- IP in allowedIps whitelist (if configured)?
```

## API Key Format
```
Authorization: Bearer nxg_abc123def456.secretpart789
X-API-Key: nxg_abc123def456.secretpart789
?api_key=nxg_abc123def456.secretpart789
```

## Database Check Query
```sql
SELECT id, key, status, rate_limit_per_minute,
       rate_limit_per_hour, rate_limit_per_day,
       total_requests, last_used_at, expires_at
FROM tenant_api_keys
WHERE key = 'nxg_xxxxx';
```

## Key File
- `agents/white-label-engine/src/modules/api/guards/api-key.guard.ts`
