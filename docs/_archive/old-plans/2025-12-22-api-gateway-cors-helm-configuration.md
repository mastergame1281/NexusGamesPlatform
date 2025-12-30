# API Gateway CORS Helm Configuration Design

**Date:** 2025-12-22
**Status:** Design Approved - Ready for Implementation
**Environment:** Staging and Production

---

## Overview

Configure CORS (Cross-Origin Resource Sharing) for the NexusGames API Gateway through Helm values, enabling secure browser access from specific frontend origins while maintaining the current architecture.

### Objectives

1. Replace wildcard CORS (`*`) with a static allow-list of approved origins
2. Manage CORS configuration through Helm values per environment
3. Maintain backward compatibility - keep configuration disabled by default
4. Provide easy tenant onboarding process for adding new domains

---

## Architecture

### Current State

All traffic flows through: **Nginx Ingress Controller** → **Kong API Gateway** → **Backend Services**

CORS is currently configured at the Nginx Ingress level with wildcard (`*`) in `values-staging.yaml`:
```yaml
nginx.ingress.kubernetes.io/cors-allow-origin: "*"
```

### New Design

Replace wildcard CORS with a **static allow-list** of specific origins, configured through Helm values. The CORS policy will be enforced at the **Nginx Ingress layer** (before traffic reaches Kong).

**Why at Nginx Ingress level?**
- Single point of enforcement (no need to configure CORS on each backend service)
- Prevents unauthorized origins from even reaching Kong
- Consistent with current architecture (already using nginx ingress annotations)
- Easy to manage through Helm values per environment

**How it works:**
1. Browser makes request from `https://admin.staging.nexusgames.xyz`
2. Nginx Ingress checks if origin is in allowed list
3. If allowed → adds CORS headers and forwards to Kong
4. If not allowed → rejects with CORS error
5. Kong continues routing to appropriate backend service (unchanged)

---

## CORS Scope - Which Ingresses Need It

The Helm chart manages three ingress configurations:

### 1. Callback Ingress (`callback.staging.nexusgames.xyz`)
- **Purpose:** Game provider server-to-server callbacks
- **CORS needed:** ❌ NO - Server requests don't include Origin headers
- **Action:** No changes needed

### 2. Webhook Ingress (`webhook.staging.nexusgames.xyz`)
- **Purpose:** Payment provider webhooks (Stripe, PayPal, etc.)
- **CORS needed:** ❌ NO - Also server-to-server
- **Action:** No changes needed

### 3. Kong API Gateway Ingress (`api.staging.nexusgames.xyz`)
- **Purpose:** All frontend browser requests (admin portal, player portal, etc.)
- **CORS needed:** ✅ YES - Browser enforces CORS
- **Action:** Implement new CORS configuration

**Summary:** Only the Kong ingress receives the new CORS configuration.

---

## Helm Values Structure

### Base Configuration (`values.yaml`)

Add CORS section under `kong:` with disabled-by-default behavior:

```yaml
kong:
  enabled: true
  certIssuer: letsencrypt-prod
  hosts:
    - api.example.nexusgames.xyz

  # ... existing config ...

  # CORS configuration (disabled by default)
  cors:
    enabled: false  # Set to true to activate CORS allow-list
    allowedOrigins: []
    allowMethods: "GET, POST, PUT, DELETE, PATCH, OPTIONS"
    allowHeaders: "DNT,Keep-Alive,User-Agent,X-Requested-With,If-Modified-Since,Cache-Control,Content-Type,Range,Authorization,X-Tenant-ID"
    allowCredentials: "true"
```

### Staging Configuration (`values-staging.yaml`)

```yaml
kong:
  enabled: true
  certIssuer: letsencrypt-staging
  hosts:
    - api.staging.nexusgames.xyz

  # ... existing config ...

  # CORS configuration (ready but disabled)
  cors:
    enabled: false  # Change to true to activate
    allowedOrigins:
      # Local development
      - "http://127.0.0.1:3000"
      - "http://localhost:3000"
      # NexusGames admin portal
      - "https://admin.staging.nexusgames.xyz"
      # Tenant: mmmbet
      - "https://staging.mmmbet.xyz"
      - "https://affiliate.staging.mmmbet.xyz"
      - "https://mmmbet.staging.nexusgames.xyz"
      # Add more tenant domains as needed

  # Keep existing wildcard for now (until cors.enabled: true)
  annotations:
    nginx.ingress.kubernetes.io/enable-access-log: "true"
    nginx.ingress.kubernetes.io/cors-allow-origin: "*"  # Active until cors.enabled: true
```

### Production Configuration (`values-production.yaml`)

```yaml
kong:
  enabled: true
  certIssuer: letsencrypt-prod
  hosts:
    - api.prod.nexusgames.xyz

  # ... existing config ...

  # CORS configuration (ready but disabled)
  cors:
    enabled: false  # Change to true to activate
    allowedOrigins:
      # NexusGames admin portal (no localhost in prod)
      - "https://admin.prod.nexusgames.xyz"
      # Tenant: mmmbet
      - "https://mmmbet.xyz"
      - "https://affiliate.mmmbet.xyz"
      - "https://mmmbet.prod.nexusgames.xyz"
      # Add production tenant domains here

  # Keep existing wildcard for now
  annotations:
    nginx.ingress.kubernetes.io/enable-access-log: "true"
    nginx.ingress.kubernetes.io/cors-allow-origin: "*"  # Active until cors.enabled: true
```

---

## Template Implementation

### Update `kong-ingress.yaml`

Modify the annotations section (currently around lines 32-36) to conditionally apply CORS from values:

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ include "nexusgames-ingress.fullname" . }}-kong
  namespace: {{ .Values.namespace }}
  labels:
    {{- include "nexusgames-ingress.labels" . | nindent 4 }}
    app.kubernetes.io/component: api-gateway
  annotations:
    # SSL/TLS configuration
    cert-manager.io/cluster-issuer: {{ .Values.kong.certIssuer }}
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/force-ssl-redirect: "true"

    # General API settings
    nginx.ingress.kubernetes.io/proxy-body-size: {{ .Values.kong.maxBodySize }}
    nginx.ingress.kubernetes.io/proxy-connect-timeout: {{ .Values.kong.connectTimeout | quote }}
    nginx.ingress.kubernetes.io/proxy-send-timeout: {{ .Values.kong.sendTimeout | quote }}
    nginx.ingress.kubernetes.io/proxy-read-timeout: {{ .Values.kong.readTimeout | quote }}

    # Buffering settings
    nginx.ingress.kubernetes.io/proxy-buffering: "on"
    nginx.ingress.kubernetes.io/proxy-buffers-number: "4"
    nginx.ingress.kubernetes.io/proxy-buffer-size: "8k"

    # Keep-alive
    nginx.ingress.kubernetes.io/upstream-keepalive-connections: "100"
    nginx.ingress.kubernetes.io/upstream-keepalive-timeout: "60"

    {{- if .Values.kong.cors.enabled }}
    # CORS Configuration (managed by Helm values)
    nginx.ingress.kubernetes.io/enable-cors: "true"
    nginx.ingress.kubernetes.io/cors-allow-origin: {{ join ", " .Values.kong.cors.allowedOrigins | quote }}
    nginx.ingress.kubernetes.io/cors-allow-methods: {{ .Values.kong.cors.allowMethods | quote }}
    nginx.ingress.kubernetes.io/cors-allow-headers: {{ .Values.kong.cors.allowHeaders | quote }}
    nginx.ingress.kubernetes.io/cors-allow-credentials: {{ .Values.kong.cors.allowCredentials | quote }}
    {{- end }}

    # Rate limiting
    nginx.ingress.kubernetes.io/limit-rps: {{ .Values.kong.rateLimit.rps | quote }}

    # ACME challenge and security headers
    nginx.ingress.kubernetes.io/configuration-snippet: |
      location ~ /\.well-known/acme-challenge/ {
        return 200;
      }
      more_set_headers "X-Frame-Options: SAMEORIGIN";
      more_set_headers "X-Content-Type-Options: nosniff";
      more_set_headers "X-XSS-Protection: 1; mode=block";
      more_set_headers "Referrer-Policy: strict-origin-when-cross-origin";

    {{- with .Values.kong.annotations }}
    {{- toYaml . | nindent 4 }}
    {{- end }}
spec:
  ingressClassName: {{ .Values.ingressClassName }}
  # ... rest of spec unchanged ...
```

### Template Logic Explanation

- `{{- if .Values.kong.cors.enabled }}` - Only applies CORS config when enabled
- `join ", " .Values.kong.cors.allowedOrigins` - Converts list to comma-separated string
- When `cors.enabled: false` → Wildcard from `annotations` section applies (current behavior)
- When `cors.enabled: true` → Specific allow-list applies, remove wildcard from annotations

---

## Implementation Steps

### Files to Modify

1. **`infrastructure/helm/ingress/values.yaml`**
   - Add `cors` section under `kong:` with `enabled: false`

2. **`infrastructure/helm/ingress/values-staging.yaml`**
   - Add `cors` section with staging origins list
   - Keep existing wildcard annotation (line 107)

3. **`infrastructure/helm/ingress/values-production.yaml`**
   - Add `cors` section with production origins list
   - Add wildcard annotation if not present

4. **`infrastructure/helm/ingress/templates/kong-ingress.yaml`**
   - Add conditional CORS block in annotations section
   - Wrap with `{{- if .Values.kong.cors.enabled }}`

### Deployment Process

**Initial deployment (disabled state):**
1. Create Helm chart changes
2. Commit to Git
3. ArgoCD syncs changes
4. **Current behavior continues** (wildcard CORS still active)

**Activation (when ready):**
1. Edit `values-staging.yaml`: Change `cors.enabled: false` → `cors.enabled: true`
2. Remove wildcard annotation: Comment out or delete `nginx.ingress.kubernetes.io/cors-allow-origin: "*"`
3. Commit and push
4. ArgoCD syncs automatically
5. Test from allowed origins (should work) and blocked origins (should fail with CORS error)

**Production activation:**
- Repeat activation steps for `values-production.yaml`
- Test thoroughly before enabling

---

## Adding New Tenants

When onboarding a new tenant (e.g., `casino-royale.com`):

### Staging Environment

Edit `infrastructure/helm/ingress/values-staging.yaml`:

```yaml
cors:
  allowedOrigins:
    # ... existing origins ...
    # Tenant: casino-royale
    - "https://staging.casino-royale.com"
    - "https://affiliate.staging.casino-royale.com"
    - "https://casino-royale.staging.nexusgames.xyz"
```

### Production Environment

Edit `infrastructure/helm/ingress/values-production.yaml`:

```yaml
cors:
  allowedOrigins:
    # ... existing origins ...
    # Tenant: casino-royale
    - "https://casino-royale.com"
    - "https://affiliate.casino-royale.com"
    - "https://casino-royale.prod.nexusgames.xyz"
```

**Process:**
1. Edit values file
2. Commit to Git
3. ArgoCD auto-syncs (< 2 minutes)
4. New tenant domains are immediately allowed

---

## Testing Strategy

### Before Activation (cors.enabled: false)

- All origins should work (wildcard active)
- Verify Helm renders correctly: `helm template infrastructure/helm/ingress -f values-staging.yaml`
- Check that CORS annotations are NOT present in rendered output

### After Activation (cors.enabled: true)

**Positive tests (should succeed):**
- Request from `https://admin.staging.nexusgames.xyz` → API → Should work
- Request from `http://localhost:3000` → API → Should work
- Request from `https://staging.mmmbet.xyz` → API → Should work

**Negative tests (should fail with CORS error):**
- Request from `https://unauthorized-site.com` → API → Should get CORS error
- Request from `http://127.0.0.1:8080` → API → Should get CORS error (not in list)
- Request from `https://staging.nexusgames.xyz` → API → Should get CORS error (subdomain mismatch)

**Browser console error example:**
```
Access to XMLHttpRequest at 'https://api.staging.nexusgames.xyz/auth/login'
from origin 'https://unauthorized-site.com' has been blocked by CORS policy:
The 'Access-Control-Allow-Origin' header has a value that is not equal to the supplied origin.
```

### Testing Tools

- Browser DevTools Network tab (check preflight OPTIONS requests)
- `curl` with Origin header:
  ```bash
  curl -H "Origin: https://admin.staging.nexusgames.xyz" \
       -H "Access-Control-Request-Method: POST" \
       -H "Access-Control-Request-Headers: authorization" \
       -X OPTIONS https://api.staging.nexusgames.xyz/auth/login -v
  ```

---

## Rollback Strategy

If issues arise after activation:

**Quick rollback:**
1. Set `cors.enabled: false` in values file
2. Re-add wildcard annotation if removed
3. Commit and push
4. ArgoCD syncs (< 2 minutes)
5. Back to permissive CORS

**Or via ArgoCD UI:**
1. Navigate to ingress application
2. Click "History and Rollback"
3. Select previous revision
4. Click "Rollback"

---

## Security Considerations

### Benefits of Allow-List Approach

- ✅ Prevents unauthorized origins from accessing the API
- ✅ Protects against CSRF attacks from malicious sites
- ✅ Explicit control over which domains can make requests
- ✅ Easy to audit (all origins in version-controlled values files)

### Limitations

- CORS is a **browser security feature**, not server-side authentication
- Server-to-server requests bypass CORS entirely
- Still need proper authentication/authorization in backend services
- CORS does not protect against:
  - Direct API calls with tools like curl/Postman
  - Compromised frontend applications
  - XSS vulnerabilities in allowed origins

### Best Practices

- Keep the allowed origins list as small as possible
- Use HTTPS for all production origins (no HTTP except localhost)
- Regularly audit the origins list when offboarding tenants
- Monitor for CORS errors in application logs (may indicate misconfiguration)
- Combine with other security measures (API keys, JWT, rate limiting)

---

## Monitoring and Observability

### Metrics to Track

- CORS preflight OPTIONS request rate
- CORS error rate (blocked origins)
- Response times for CORS requests vs non-CORS

### Logging

Nginx Ingress logs will show:
```
2025-12-22 10:15:23 [info] 12345#12345: *67890 access forbidden by rule, client: 1.2.3.4,
server: api.staging.nexusgames.xyz, request: "OPTIONS /auth/login HTTP/1.1",
host: "api.staging.nexusgames.xyz", referrer: "https://unauthorized-site.com"
```

### Alerts to Configure

- Sudden spike in CORS errors (may indicate misconfiguration)
- Legitimate origin being blocked (missing from allow-list)
- High rate of OPTIONS requests (potential CORS misconfiguration)

---

## Migration Path

### Phase 1: Infrastructure Setup (Current)
- ✅ Create Helm values structure
- ✅ Update templates with conditional logic
- ✅ Deploy with `cors.enabled: false` (no behavior change)

### Phase 2: Staging Validation
- Enable CORS in staging: `cors.enabled: true`
- Remove wildcard annotation
- Test all frontend applications
- Verify new tenant onboarding process
- Monitor for issues

### Phase 3: Production Deployment
- After successful staging validation (1-2 weeks)
- Enable CORS in production
- Gradual rollout if possible (blue/green)
- Monitor closely for issues

### Phase 4: Maintenance
- Regular audits of allowed origins list
- Remove origins when tenants are offboarded
- Update documentation as needed

---

## Future Enhancements

### Potential Improvements (Not in Scope)

1. **Pattern-based matching** - Use regex for `*.nexusgames.xyz` instead of explicit list
2. **Dynamic CORS via Kong** - Move CORS logic to Kong for more granular control per route
3. **Automated tenant domain sync** - Pull allowed origins from tenant database
4. **CORS policy per environment** - Different policies for dev/staging/prod
5. **Origin validation webhook** - Dynamic origin checking against database

---

## References

- [Nginx Ingress CORS Documentation](https://kubernetes.github.io/ingress-nginx/user-guide/nginx-configuration/annotations/#enable-cors)
- [MDN CORS Guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)
- NexusGames Backend Endpoints: `docs/BACKEND_ENDPOINTS.md`
- NexusGames Frontend Design: `infrastructure/docs/plans/2025-12-22-frontend-build-pipeline-design.md`
- Existing Ingress Helm Chart: `infrastructure/helm/ingress/`

---

## Approval

- [x] Architecture validated
- [x] Values structure approved
- [x] Template implementation confirmed
- [x] Disabled-by-default approach accepted
- [x] Tenant onboarding process clear

**Status:** Ready for implementation
