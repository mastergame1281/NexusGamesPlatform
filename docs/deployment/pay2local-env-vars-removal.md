# Pay2Local Environment Variables Removal

**Date:** 2025-12-28
**Status:** Completed

## Summary

Pay2Local provider credentials have been migrated from environment variables to tenant-specific database storage with AES-256-GCM encryption.

## Environment Variables Removed

The following environment variables are no longer used and should be removed from all deployment configurations:

- `PAY2LOCAL_ACCESS_KEY`
- `PAY2LOCAL_PUBLIC_KEY`
- `PAY2LOCAL_BASE_URL`
- `PAY2LOCAL_REDIRECT_URL`

## Required Environment Variable

Ensure the following environment variable is present in all deployments:

- `ENCRYPTION_KEY` - AES-256 key for encrypting/decrypting provider credentials

## Deployment Configuration Updates

### Kubernetes Secrets

If Pay2Local credentials were stored in Kubernetes secrets, remove or archive them:

```bash
# Remove Pay2Local secrets (if they exist)
kubectl delete secret pay2local-secrets -n applications --ignore-not-found
```

### Helm Values

If Pay2Local env vars were configured in Helm values files, remove them:

```yaml
# REMOVE THESE from values.yaml or values-*.yaml:
# env:
#   - name: PAY2LOCAL_ACCESS_KEY
#     valueFrom:
#       secretKeyRef:
#         name: pay2local-secrets
#         key: access-key
#   - name: PAY2LOCAL_PUBLIC_KEY
#     valueFrom:
#       secretKeyRef:
#         name: pay2local-secrets
#         key: public-key
#   - name: PAY2LOCAL_BASE_URL
#     value: "https://api.pay2local.com/api/v1"
#   - name: PAY2LOCAL_REDIRECT_URL
#     value: "https://api.nexusgames.xyz/money/api/v1/webhooks/pay2local"
```

### Docker Compose / .env Files

If using Docker Compose or .env files, remove Pay2Local variables:

```bash
# Remove from .env files:
# PAY2LOCAL_ACCESS_KEY=xxx
# PAY2LOCAL_PUBLIC_KEY=xxx
# PAY2LOCAL_BASE_URL=xxx
# PAY2LOCAL_REDIRECT_URL=xxx
```

## Migration Steps

1. ✅ Code changes deployed (factory pattern, database storage)
2. ⏳ Configure tenant credentials via Admin API (see migration guide)
3. ⏳ Verify all tenants can process Pay2Local payments
4. ⏳ Remove environment variables from deployment configs
5. ⏳ Remove/archive Kubernetes secrets

## Credential Configuration

Credentials are now configured per-tenant via the Admin API:

```bash
POST /money/api/v1/tenant-providers/{providerId}/enable
Authorization: Bearer <admin-token>

{
  "credentials": {
    "accessKey": "tenant-specific-access-key",
    "publicKey": "tenant-specific-public-key",
    "baseUrl": "https://api.pay2local.com/api/v1",
    "redirectUrl": "https://api.nexusgames.xyz/money/api/v1/webhooks/pay2local"
  }
}
```

## Rollback Plan

If issues arise, rollback by:

1. Revert code to commit before `6dd1cf6`
2. Re-add environment variables to deployment configs
3. Restart services

## References

- Implementation commits: `6dd1cf6` through `8b4b1e7`
- Migration guide: `docs/guides/pay2local-migration-guide.md`
- Design document: `docs/plans/2025-12-28-multi-tenant-pay2local-credentials-design.md`
