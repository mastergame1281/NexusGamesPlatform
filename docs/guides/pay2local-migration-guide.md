# Pay2Local Multi-Tenant Migration Guide

## Overview

As of 2025-12-28, Pay2Local credentials are now managed per-tenant in the database rather than via environment variables. Each tenant must configure their own Pay2Local merchant credentials.

## For Platform Administrators

### Step 1: Identify Tenants Using Pay2Local

Query the database to find tenants currently using Pay2Local:

```sql
SELECT DISTINCT tenant_id
FROM transactions
WHERE provider_code = 'pay2local'
  AND created_at > NOW() - INTERVAL '30 days'
ORDER BY tenant_id;
```

### Step 2: Collect Credentials from Each Tenant

Contact each tenant admin to obtain their Pay2Local merchant credentials:
- **Access Key** (from Pay2Local merchant dashboard)
- **Public Key** (from Pay2Local merchant dashboard)
- **API Base URL** (usually `https://api.pay2local.com/api/v1`)
- **Redirect/Callback URL** (tenant-specific or platform default)

### Step 3: Get Pay2Local Provider ID

```bash
# Set admin JWT token
ADMIN_TOKEN="your-super-admin-jwt"

# Get Pay2Local provider ID
curl -s -H "Authorization: Bearer $ADMIN_TOKEN" \
  https://api.staging.nexusgames.xyz/money/api/v1/providers \
  | jq -r '.[] | select(.code=="pay2local") | .id'
```

### Step 4: Configure Credentials via API

For each tenant, call the enable endpoint:

```bash
# Example for tenant-1
PROVIDER_ID="<pay2local-provider-id-from-step-3>"
TENANT_ID="tenant-1"

curl -X POST \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "credentials": {
      "accessKey": "tenant1-access-key-from-merchant-dashboard",
      "publicKey": "tenant1-public-key-from-merchant-dashboard",
      "baseUrl": "https://api.pay2local.com/api/v1",
      "redirectUrl": "https://api.staging.nexusgames.xyz/money/api/v1/webhooks/pay2local"
    }
  }' \
  "https://api.staging.nexusgames.xyz/money/api/v1/tenant-providers/${PROVIDER_ID}/enable"
```

**Expected Response:**

```json
{
  "id": "tp-uuid",
  "tenantId": "tenant-1",
  "providerId": "provider-uuid",
  "status": "ACTIVE",
  "credentials": {
    "accessKey": "encrypted:...",
    "publicKey": "encrypted:...",
    "baseUrl": "encrypted:...",
    "redirectUrl": "encrypted:..."
  },
  "activatedAt": "2025-12-28T10:00:00Z"
}
```

**Note:** Credentials are encrypted in the response. The system validates credentials before storing them.

### Step 5: Verify Configuration

Test a small deposit for each tenant to ensure credentials work:

```bash
# Get a player token for the tenant
PLAYER_TOKEN="player-jwt-token"

# Test deposit
curl -X POST \
  -H "Authorization: Bearer $PLAYER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 10,
    "currency": "BDT",
    "paymentMethodId": "pay2local-method-id"
  }' \
  "https://api.staging.nexusgames.xyz/money/api/v1/payments/deposit"
```

**Expected:** Should return a payment initiation response with redirectUrl or pending status.

### Step 6: Monitor for Errors

After configuration, monitor logs for any `PROVIDER_NOT_CONFIGURED` errors:

```bash
# Check money-matrix logs
kubectl logs -f deployment/money-matrix-nexusgames-service -n applications \
  | grep -E "PROVIDER_NOT_CONFIGURED|Pay2Local"
```

### Step 7: Remove Environment Variables (After All Tenants Configured)

Once all tenants are configured and tested, remove environment variables:

**Kubernetes:**
```bash
# Remove Pay2Local secrets if they exist
kubectl delete secret pay2local-secrets -n applications --ignore-not-found
```

**Helm Values:**
Remove any Pay2Local environment variable references from values files.

**Verify Removal:**
```bash
# Check money-matrix deployment for Pay2Local env vars
kubectl get deployment money-matrix-nexusgames-service -n applications \
  -o jsonpath='{.spec.template.spec.containers[0].env}' \
  | jq '.[] | select(.name | contains("PAY2LOCAL"))'
```

Should return empty result.

## For Tenant Administrators

### How to Update Your Pay2Local Credentials

Contact platform support with your Pay2Local merchant credentials. They will configure them securely in the system.

### What Information is Needed

- **Pay2Local Access Key** (from your merchant dashboard)
- **Pay2Local Public Key** (from your merchant dashboard)
- **Preferred callback URL** (optional, platform can use default)

### Where to Find Your Credentials

1. Log in to Pay2Local merchant dashboard
2. Navigate to **Settings** → **API Credentials**
3. Copy your **Access Key** and **Public Key**

## Troubleshooting

### Error: PROVIDER_NOT_CONFIGURED

**Cause:** Your tenant hasn't been configured with Pay2Local credentials yet.

**Solution:** Contact platform support to configure your credentials.

### Error: CREDENTIAL_VALIDATION_FAILED

**Cause:** The credentials provided are invalid or incorrect.

**Solution:**
1. Verify credentials in your Pay2Local merchant dashboard
2. Ensure you're using the correct Access Key and Public Key
3. Check that your Pay2Local account is active
4. Try again with correct credentials

### Error: PROVIDER_NOT_ACTIVE

**Cause:** The Pay2Local provider has been disabled for your tenant.

**Solution:** Contact platform support to re-enable the provider.

### Deposits Failing After Migration

**Symptoms:** Pay2Local deposits that worked before now fail.

**Troubleshooting Steps:**

1. **Check tenant configuration:**
   ```bash
   # Admin only
   curl -H "Authorization: Bearer $ADMIN_TOKEN" \
     "https://api.staging.nexusgames.xyz/money/api/v1/tenant-providers/${PROVIDER_ID}"
   ```

2. **Verify credentials are correct:**
   - Test credentials directly in Pay2Local merchant dashboard
   - Ensure API is not rate-limited or blocked

3. **Check logs for specific error:**
   ```bash
   kubectl logs deployment/money-matrix-nexusgames-service -n applications \
     --since=1h | grep "tenant-id-here"
   ```

4. **Test credential validation:**
   ```bash
   # Admin only - Update credentials to re-validate
   curl -X PATCH \
     -H "Authorization: Bearer $ADMIN_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "credentials": {
         "accessKey": "corrected-access-key",
         "publicKey": "corrected-public-key",
         "baseUrl": "https://api.pay2local.com/api/v1",
         "redirectUrl": "https://api.staging.nexusgames.xyz/money/api/v1/webhooks/pay2local"
       }
     }' \
     "https://api.staging.nexusgames.xyz/money/api/v1/tenant-providers/${PROVIDER_ID}/config"
   ```

## Migration Checklist

### Pre-Migration
- [ ] Identify all tenants using Pay2Local
- [ ] Collect credentials from each tenant
- [ ] Test credentials in Pay2Local dashboard
- [ ] Schedule migration window (if downtime needed)

### During Migration
- [ ] Deploy code changes to staging
- [ ] Configure each tenant via Admin API
- [ ] Verify each tenant can process test deposits
- [ ] Monitor logs for errors
- [ ] Test withdrawals (if supported)

### Post-Migration
- [ ] Verify all tenants processing payments successfully
- [ ] Remove environment variables from deployment configs
- [ ] Remove/archive Kubernetes secrets
- [ ] Update runbooks and documentation
- [ ] Monitor for 48 hours for any issues

## Rollback Plan

If critical issues arise during migration:

1. **Immediate Rollback:**
   ```bash
   # Revert to previous deployment
   kubectl rollout undo deployment/money-matrix-nexusgames-service -n applications
   ```

2. **Re-add Environment Variables:**
   - Add Pay2Local env vars back to deployment configs
   - Redeploy with original configuration

3. **Notify Stakeholders:**
   - Inform tenant admins of rollback
   - Schedule new migration window after resolving issues

## Support Contacts

- **Platform Engineering:** platform-team@nexusgames.xyz
- **Pay2Local Support:** support@pay2local.com
- **Emergency Hotline:** +1-XXX-XXX-XXXX

## References

- Implementation Plan: `docs/plans/2025-12-28-multi-tenant-pay2local-implementation.md`
- Design Document: `docs/plans/2025-12-28-multi-tenant-pay2local-credentials-design.md`
- API Documentation: `docs/api/tenant-providers.md`
- Deployment Guide: `docs/deployment/pay2local-env-vars-removal.md`
