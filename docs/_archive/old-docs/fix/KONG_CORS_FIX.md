# CORS Fix - Kong Gateway Configuration

**Issue:** CORS blocking affiliate.mmmbet.xyz from accessing partner API
**Error:** "No 'Access-Control-Allow-Origin' header is present on the requested resource"
**Affected Endpoint:** `POST /partner/auth/login`
**Origin:** `https://affiliate.mmmbet.xyz`

---

## Problem

The Kong API Gateway is not configured to allow CORS requests from the affiliate portal to the partner-matrix backend service.

**Request Flow:**
```
Browser: https://affiliate.mmmbet.xyz
  ↓ (CORS preflight)
Kong Gateway (135.171.244.223)
  ↓
partner-matrix service → /partner/auth/login
  ↗ (missing CORS headers)
Browser: CORS blocked!
```

---

## Solution: Configure Kong CORS Plugin

Kong has CORS plugin enabled in the gateway namespace:
```
KONG_PLUGINS=bundled,rate-limiting,jwt,cors,request-transformer,response-transformer
```

But CORS plugins are **not configured on the routes**. We need to add them.

### Current Gateway Status
- **Kong Pod:** `kong-gateway-5fb5f84d7d-rw275`
- **Namespace:** `gateway`
- **Admin API:** `http://kong-admin:8001`
- **Routes Configured:** 10 (gammatrix, casino, bonus, money, partner, datahub, etc.)
- **CORS Plugins:** 0 (needs configuration)

---

## Step 1: Access Kong Admin API

### Option A: Via kubectl port-forward
```bash
# Terminal 1: Create port-forward
kubectl port-forward -n gateway svc/kong-admin 8001:8001

# Terminal 2: Test connection
curl http://localhost:8001/status
# Expected: HTTP 200 with Kong status
```

### Option B: Via External Kong Admin IP
Check if Kong admin is exposed:
```bash
kubectl get svc -n gateway kong-admin -o wide
# If EXTERNAL-IP is set, use that instead of localhost
```

### Option C: Via Internal Cluster DNS
From inside a pod:
```bash
curl http://kong-admin.gateway.svc.cluster.local:8001/status
```

---

## Step 2: Configure CORS Plugins

### Add CORS to partner-route (affiliate.mmmbet.xyz)

```bash
curl -X POST http://localhost:8001/routes/partner-route/plugins \
  -H "Content-Type: application/json" \
  -d '{
    "name": "cors",
    "config": {
      "origins": [
        "https://affiliate.mmmbet.xyz",
        "https://www.mmmbet.xyz",
        "https://mmmbet.xyz",
        "https://api.staging.nexusgames.xyz",
        "https://staging.nexusgames.xyz"
      ],
      "methods": ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
      "headers": ["Accept", "Accept-Version", "Content-Length", "Content-MD5", "Content-Type", "Date", "X-Auth-Token", "X-CSRF-Token", "X-API-Key", "Authorization", "X-Internal-Api-Key"],
      "exposed_headers": ["X-Auth-Token", "X-Total-Count", "X-Page-Number"],
      "max_age": 3600,
      "credentials": true,
      "preflight_continue": false
    }
  }'
```

**Expected Response (201 Created):**
```json
{
  "id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "name": "cors",
  "route": {"id": "partner-route"},
  "config": { ... }
}
```

---

### Add CORS to Other Key Routes (Wildcard)

For development/internal API routes, allow all origins:

```bash
for route in gammatrix-route casino-route bonus-route money-route datahub-route compliance-route; do
  curl -X POST http://localhost:8001/routes/$route/plugins \
    -H "Content-Type: application/json" \
    -d '{
      "name": "cors",
      "config": {
        "origins": ["*"],
        "methods": ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
        "headers": ["*"],
        "exposed_headers": ["*"],
        "max_age": 3600,
        "credentials": true,
        "preflight_continue": false
      }
    }'
done
```

---

## Step 3: Verify CORS Plugins

### List all configured plugins:
```bash
curl http://localhost:8001/plugins | jq '.data[] | select(.name=="cors")'
```

**Expected Output:**
```json
{
  "id": "xxx",
  "name": "cors",
  "route": {"id": "partner-route"},
  "config": {...}
}
```

### List plugins for specific route:
```bash
curl http://localhost:8001/routes/partner-route/plugins | jq '.data[] | .name'

# Expected: cors
```

### Test CORS preflight request:
```bash
curl -X OPTIONS http://localhost/partner/auth/login \
  -H "Origin: https://affiliate.mmmbet.xyz" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: Content-Type" \
  -v

# Expected headers in response:
# Access-Control-Allow-Origin: https://affiliate.mmmbet.xyz
# Access-Control-Allow-Methods: GET, HEAD, PUT, PATCH, POST, DELETE, OPTIONS
# Access-Control-Allow-Headers: ...
# Access-Control-Max-Age: 3600
# Access-Control-Allow-Credentials: true
```

---

## Step 4: Test Affiliate Login

### Request from affiliate portal:
```bash
curl -X POST https://api.staging.nexusgames.xyz/partner/auth/login \
  -H "Content-Type: application/json" \
  -H "Origin: https://affiliate.mmmbet.xyz" \
  -d '{
    "email": "affiliate@example.com",
    "password": "password"
  }' \
  -i

# Expected: 200 OK (not CORS error)
# Response should include:
# Access-Control-Allow-Origin: https://affiliate.mmmbet.xyz
```

---

## Permanent Configuration (Kubernetes)

### Create ConfigMap with CORS settings:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: kong-cors-config
  namespace: gateway
data:
  cors-config.json: |
    {
      "partner-route": {
        "origins": ["https://affiliate.mmmbet.xyz", "https://www.mmmbet.xyz"],
        "methods": ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
        "headers": ["*"],
        "max_age": 3600,
        "credentials": true
      },
      "wildcard-routes": {
        "origins": ["*"],
        "methods": ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
        "headers": ["*"],
        "max_age": 3600,
        "credentials": true
      }
    }
```

### Create Kong DBless initialization script:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: kong-init-script
  namespace: gateway
data:
  init-cors.sh: |
    #!/bin/sh
    echo "Initializing Kong CORS plugins..."
    # See Step 2 above for curl commands
    # Execute on Kong container startup
```

---

## Troubleshooting

### CORS plugin not working?

1. **Check if plugin is applied:**
   ```bash
   curl http://localhost:8001/plugins | grep cors
   ```

2. **Verify route configuration:**
   ```bash
   curl http://localhost:8001/routes/partner-route
   ```

3. **Check Kong logs:**
   ```bash
   kubectl logs -n gateway pod/kong-gateway-5fb5f84d7d-rw275 | grep -i cors
   ```

4. **Reload Kong configuration:**
   ```bash
   curl -X POST http://localhost:8001/config \
     -H "Content-Type: application/json" \
     -d '{}'
   ```

### Plugin exists but headers missing?

- Check `preflight_continue: false` is set
- Verify `credentials: true` if needed
- Ensure origins match exactly (case-sensitive)

---

## Configuration Files to Update

### 1. Kong Deployment (Production)

Add init container to run CORS setup:

```yaml
spec:
  template:
    spec:
      initContainers:
      - name: kong-cors-setup
        image: curlimages/curl:latest
        command:
        - /bin/sh
        - -c
        - |
          # Wait for Kong to be ready
          until curl -f http://kong-gateway:8001/status; do sleep 1; done

          # Run CORS setup from ConfigMap
          sh /etc/kong/init-cors.sh
        volumeMounts:
        - name: cors-init-script
          mountPath: /etc/kong

      volumes:
      - name: cors-init-script
        configMap:
          name: kong-init-script
          defaultMode: 0755
```

### 2. Update kong-routes-config ConfigMap

Add CORS configuration to route definitions:

```json
{
  "routes": [
    {
      "name": "partner-route",
      "service": "partner-matrix",
      "paths": ["/partner"],
      "strip_path": true,
      "protocols": ["http", "https"],
      "plugins": [
        {
          "name": "cors",
          "config": {
            "origins": ["https://affiliate.mmmbet.xyz"],
            "methods": ["*"],
            "headers": ["*"],
            "max_age": 3600,
            "credentials": true
          }
        }
      ]
    }
  ]
}
```

---

## Testing Checklist

- [ ] Port-forward to Kong admin API
- [ ] Add CORS plugin to partner-route
- [ ] Verify plugin appears in /plugins endpoint
- [ ] Test OPTIONS preflight from browser console
- [ ] Test actual POST request from affiliate.mmmbet.xyz
- [ ] Check response headers include `Access-Control-Allow-Origin`
- [ ] Test from affiliate portal - login should work
- [ ] No CORS errors in browser console

---

## References

- [Kong CORS Plugin Documentation](https://docs.konghq.com/hub/kong-inc/cors/)
- [Kong Admin API - Plugins](https://docs.konghq.com/latest/admin-api/#add-plugin)
- [MDN: CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)

---

## Summary

**Time to implement:** 5-10 minutes
**Complexity:** Low
**Risk:** Low (only affects CORS headers, no business logic changes)

The CORS plugin needs to be configured on Kong routes to allow cross-origin requests from affiliate.mmmbet.xyz to the partner-matrix service.
