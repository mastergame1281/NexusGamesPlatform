# Multi-Tenant Email Branding Design

## Problem

All notification emails currently send from `Nexus Games <noreply@nexusgames.xyz>` regardless of tenant. Players on goldplay.net receive emails from an unfamiliar domain, reducing trust and deliverability.

## Goal

Each tenant's player-facing emails send from their own branded domain. Backoffice/admin emails continue from `nexusgames.xyz`.

| Tenant | From Address |
|--------|-------------|
| goldplay | `GoldPlay <noreply@goldplay.net>` |
| jb007 | `JB007 <noreply@jb007.live>` |
| platform | `Nexus Games <noreply@nexusgames.xyz>` |

## Approach: Knock Tenants with Brand Overrides

Knock's native Tenant feature applies per-tenant branding (sender name, from email) when a workflow is triggered with a `tenant` parameter. Single Resend channel handles all domains.

### Why This Approach

- `KnockService.triggerWorkflow` already accepts a `tenant` option
- No duplicate workflows or channels needed
- Adding a new tenant = one Knock API call + verify domain in Resend
- Fallback: workflows triggered without `tenant` use channel default (`noreply@nexusgames.xyz`)

## Implementation

### Phase 1: Domain Verification (no downtime)

1. Add `goldplay.net` and `jb007.live` to Resend
2. Add DNS records to Cloudflare for each domain:
   - TXT: `resend._domainkey` (DKIM)
   - MX: `send` subdomain (SPF)
   - TXT: `send` subdomain (SPF)
3. Verify both domains in Resend

### Phase 2: Knock Tenant Setup (no downtime)

1. Create tenants in Knock via API:

```
PUT /v1/tenants/goldplay
{
  "name": "GoldPlay",
  "settings": {
    "branding": { "name": "GoldPlay" },
    "email": {
      "from_address": "noreply@goldplay.net",
      "from_name": "GoldPlay",
      "reply_to_address": "support@goldplay.net"
    }
  }
}
```

```
PUT /v1/tenants/jb007
{
  "name": "JB007",
  "settings": {
    "branding": { "name": "JB007" },
    "email": {
      "from_address": "noreply@jb007.live",
      "from_name": "JB007",
      "reply_to_address": "support@jb007.live"
    }
  }
}
```

2. Update `email-verification` workflow channel from `knock-email` to `resend`
3. Push and promote workflow to production

### Phase 3: Code Changes (single deploy per service)

**notification-gateway:**

| File | Change |
|------|--------|
| `knock-workflow.service.ts` | Add `tenantId` param to all workflow methods, pass as `{ tenant: tenantId }` |
| `kafka/handlers/transaction-events.handler.ts` | Pass `tenantId` from Kafka event payload |
| `kafka/handlers/player-events.handler.ts` | Pass `tenantId` from Kafka event payload |

**auth-service:**

| File | Change |
|------|--------|
| `services/knock-email.service.ts` | Add `tenantId` to `SendVerificationEmailParams`, pass as `tenant` in workflow trigger |
| `services/email-verification.service.ts` | Accept and forward `tenantId` to KnockEmailService |
| `identity.controller.ts` | Extract `tenantId` from request context (JWT/header) |

### Phase 4: Verification

1. Trigger test notification per tenant, confirm correct from address
2. Verify inbox delivery (not spam) for both tenant domains

## Rollback

Safe at every step. Workflows without a `tenant` param fall back to the channel default (`noreply@nexusgames.xyz`). Deploying code before or after Knock tenant setup both work.

## Future Tenants

Adding a new tenant requires:
1. Verify new domain in Resend
2. Add DNS records to Cloudflare
3. Create tenant object in Knock (one API call)

No code changes or redeployment needed.
