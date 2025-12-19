# E2E Test Script Prompt - White-Label-Engine

## Purpose
Create end-to-end test scripts for white-label-engine API endpoints.

## Prompt Template

```
Create an E2E test script for white-label-engine API endpoints.

Base URL: http://localhost:3000
Auth: JWT token or API key (nxg_xxxxx.secret format)

Test flow:
1. Health check: GET /health
2. Create tenant: POST /api/v1/tenants
   - Validate slug auto-generation from name
   - Validate default resource limits by tier
3. Get tenant: GET /api/v1/tenants/:id
4. Update tenant: PUT /api/v1/tenants/:id
5. Create API key: POST /api/v1/api-keys
   - Capture returned key.secret (only shown once)
6. Test API key auth: Use X-API-Key header
7. Check rate limiting: Exceed rateLimitPerMinute
8. Configure theme: PUT /api/v1/tenants/:id/theme
9. Start provisioning: POST /api/v1/provisioning/:id/start
10. Check provisioning status: GET /api/v1/provisioning/:id/status

Output: JSON results with pass/fail, response times, error details
```

## API Endpoints Reference

### Tenant Endpoints
- `POST /api/v1/tenants` - Create tenant
- `GET /api/v1/tenants` - List tenants
- `GET /api/v1/tenants/:id` - Get by ID
- `PUT /api/v1/tenants/:id` - Update tenant
- `POST /api/v1/tenants/:id/activate` - Activate
- `POST /api/v1/tenants/:id/suspend` - Suspend

### API Key Endpoints
- `POST /api/v1/api-keys` - Create API key
- `GET /api/v1/api-keys?tenantId=xxx` - List keys
- `POST /api/v1/api-keys/:id/revoke` - Revoke key

### Theme Endpoints
- `GET /api/v1/tenants/:id/theme` - Get theme
- `PUT /api/v1/tenants/:id/theme` - Update theme

## Expected Output
Node.js script using axios/fetch that:
- Executes tests sequentially
- Reports pass/fail with response times
- Handles authentication
- Cleans up test data
