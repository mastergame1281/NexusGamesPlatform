# Tenant Creation Wizard & Detail Page Design

**Date**: 2025-12-30
**Status**: Approved
**Author**: Design Session

## Overview

This design implements a comprehensive multi-step tenant onboarding wizard and a dedicated tenant detail page for the NexusGamesPlatform admin portal. Currently, tenant creation is limited and editing capabilities are incomplete. This design addresses both by providing:

1. A 6-step mandatory wizard for complete tenant provisioning
2. A full-page tenant detail view with tabbed editing

## Problem Statement

Current limitations:
- Create tenant dialog captures only basic fields (name, code, domain, owner, currency)
- Missing: slug, subdomain, company details, tier selection
- No payment provider configuration during tenant creation
- No affiliate settings configuration during tenant creation
- No dedicated edit page - only modal dialog with limited tabs
- Payment providers and affiliate settings tabs missing from UI

## Solution Architecture

### Multi-Step Onboarding Wizard

6 mandatory steps that must be completed before tenant creation:

```
┌─────────────────────────────────────────────────────────────────┐
│  Create New Tenant                                    [X Close] │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ● Basic Info  ○ Domains  ○ Payments  ○ Affiliate  ○ Branding  ○ Review │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  │
│                                                                 │
│  Step Content Area                                             │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│                              [Back]  [Next: Step Name →]       │
└─────────────────────────────────────────────────────────────────┘
```

### Wizard Steps

| Step | Name | Purpose |
|------|------|---------|
| 1 | Basic Info | Tenant identity, owner, company details |
| 2 | Domains | Portal domain configuration |
| 3 | Payment Providers | Select and configure payment gateways |
| 4 | Affiliate Settings | Commission structure, tracking, postbacks |
| 5 | Branding | Logo, colors, typography |
| 6 | Review & Create | Summary and final confirmation |

---

## Step 1: Basic Information

### Fields

| Field | Type | Required | Validation |
|-------|------|----------|------------|
| Tenant Name | text | ✓ | 2-100 chars |
| Slug | text | ✓ | lowercase, alphanumeric + hyphens, unique |
| Subdomain | text | ✓ | auto-suggested from slug, editable |
| Owner Name | text | ✓ | 2-100 chars |
| Owner Email | email | ✓ | valid email format |
| Owner Phone | text | | optional |
| Company Name | text | ✓ | business legal name |
| Company Registration | text | | business reg number |
| Tax ID | text | | VAT/tax identifier |
| Country | select | ✓ | country dropdown |
| Tier | select | ✓ | STARTER, PROFESSIONAL, ENTERPRISE |
| Description | textarea | | internal notes |

### Auto-generation Logic

- When user types `Casino Royale` in Name → Slug auto-fills `casino-royale`
- Subdomain auto-fills from slug (editable)

### Backend Changes

None required - existing `CreateTenantDto` supports all fields.

---

## Step 2: Domains Configuration

### Portal Types

| Portal | Default Subdomain | Custom Domain |
|--------|-------------------|---------------|
| Player Portal | `{slug}.play.nexusgames.xyz` | ✓ Optional |
| Affiliate Portal | `{slug}.affiliate.nexusgames.xyz` | ✓ Optional |
| Admin Portal | `{slug}.admin.nexusgames.xyz` | ✗ Default only |

### UI Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  Step 2: Portal Domains                                        │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│  Player Portal                                                  │
│  Default: casino-royale.play.nexusgames.xyz                    │
│  [✓] Add custom domain                                         │
│      [play.casinoroyale.com_______________________]            │
│                                                                 │
│  Affiliate Portal                                              │
│  Default: casino-royale.affiliate.nexusgames.xyz               │
│  [✓] Add custom domain                                         │
│      [partners.casinoroyale.com___________________]            │
│                                                                 │
│  Admin Portal                                                  │
│  Default: casino-royale.admin.nexusgames.xyz      (read-only)  │
│                                                                 │
│  ℹ️ Custom domains require DNS verification after creation     │
└─────────────────────────────────────────────────────────────────┘
```

### Backend Changes

- Add `portalType` field to `TenantDomain` entity: `'player' | 'affiliate' | 'admin'`
- Auto-create 3 default subdomain records on tenant creation
- Only player/affiliate support custom domain addition

---

## Step 3: Payment Providers

### UI Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  Step 3: Payment Providers                                     │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│  Select and configure payment providers for this tenant        │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ [✓] Pay2Local                              [Configure ▼]│   │
│  │     ┌─────────────────────────────────────────────────┐ │   │
│  │     │ Access Key    [______________________________]  │ │   │
│  │     │ Public Key    [______________________________]  │ │   │
│  │     │ Base URL      [https://api.pay2local.com____]   │ │   │
│  │     │ Redirect URL  [https://callback.example.com_]   │ │   │
│  │     │ [✓] Set as default provider                     │ │   │
│  │     └─────────────────────────────────────────────────┘ │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ [ ] Stripe                                 [Configure ▼]│   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ⚠️ At least one payment provider must be configured           │
└─────────────────────────────────────────────────────────────────┘
```

### Validation

- At least 1 provider must be enabled and configured
- One provider must be marked as default
- Credentials validated on "Next" (API call to verify keys work)

### Backend Changes

- New endpoint: `POST /tenant-providers/bulk` - configure multiple providers at once
- Reuse existing validation from `money-matrix`

---

## Step 4: Affiliate Settings

### UI Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  Step 4: Affiliate Settings                                    │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│  Commission Structure                                          │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Default Commission Type    (●) Revenue Share  ( ) CPA   │   │
│  │                                                         │   │
│  │ Revenue Share %     [35___] %                           │   │
│  │ CPA Amount          [50____] USD  (per qualified player)│   │
│  │ Hybrid              [ ] Enable both models              │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Tracking Configuration                                        │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Tracking Domain     [track.casinoroyale.com___________] │   │
│  │ Cookie Duration     [30__] days                         │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Postback URLs                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Registration        [https://partner.example.com/reg__] │   │
│  │ First Deposit       [https://partner.example.com/ftd__] │   │
│  │ Deposit             [https://partner.example.com/dep__] │   │
│  │ [+ Add Custom Event]                                    │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Default Deal Template                                         │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Template Name       [Standard Partner Deal___________]  │   │
│  │ Min Payout          [100___] USD                        │   │
│  │ Payment Frequency   [Monthly_________▼]                 │   │
│  │ Negative Carryover  [✓] Enabled                         │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### Fields Summary

| Section | Fields |
|---------|--------|
| Commission | Type (RevShare/CPA/Hybrid), RevShare %, CPA amount |
| Tracking | Tracking domain, Cookie duration |
| Postbacks | Registration URL, FTD URL, Deposit URL, Custom events |
| Deal Template | Name, Min payout, Payment frequency, Negative carryover |

### Backend Changes

- New entity: `TenantAffiliateConfig` in partner-matrix
- New endpoint: `POST /tenants/:tenantId/affiliate-config`
- New endpoint: `GET /tenants/:tenantId/affiliate-config`

---

## Step 5: Branding

### UI Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  Step 5: Branding                                              │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│  Logo & Assets                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐              │   │
│  │  │  Logo    │  │Logo Dark │  │ Favicon  │              │   │
│  │  │ [Upload] │  │ [Upload] │  │ [Upload] │              │   │
│  │  └──────────┘  └──────────┘  └──────────┘              │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Colors                                                        │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Primary     [#1976d2] [■]    Secondary  [#dc004e] [■]  │   │
│  │ Accent      [#ff9800] [■]    Background [#ffffff] [■]  │   │
│  │ Text        [#212121] [■]    Error      [#f44336] [■]  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Typography                                                    │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Font Family    [Inter_________________▼]                │   │
│  │ Border Radius  [8___] px                                │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Preview                                                       │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  Mini mockup showing selected branding                  │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### Fields

| Section | Fields |
|---------|--------|
| Assets | Logo (light), Logo (dark), Favicon |
| Colors | Primary, Secondary, Accent, Background, Text, Error |
| Typography | Font family (dropdown), Border radius |

### Backend Changes

None required - existing `TenantTheme` entity supports all fields.

---

## Step 6: Review & Create

### UI Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  Step 6: Review & Create                                       │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│  Basic Information                                    [Edit ✎] │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Name: Casino Royale          Slug: casino-royale        │   │
│  │ Owner: John Smith            Email: john@example.com    │   │
│  │ Company: Casino Royale Ltd   Tier: PROFESSIONAL         │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Domains                                              [Edit ✎] │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Player:    play.casinoroyale.com (custom)               │   │
│  │ Affiliate: partners.casinoroyale.com (custom)           │   │
│  │ Admin:     casino-royale.admin.nexusgames.xyz           │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Payment Providers                                    [Edit ✎] │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ ✓ Pay2Local (default)    ✓ Stripe                       │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Affiliate Settings                                   [Edit ✎] │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Commission: 35% Revenue Share    Cookie: 30 days        │   │
│  │ Postbacks: 3 configured          Deal: Standard Partner │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Branding                                             [Edit ✎] │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ [Logo ■] Primary: #1976d2  Font: Inter                  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  [Back]                              [Create Tenant →]         │
└─────────────────────────────────────────────────────────────────┘
```

### Behavior

- Each section has [Edit] button → jumps back to that step
- "Create Tenant" triggers single API transaction
- Shows loading spinner during creation
- On success → redirects to tenant detail page

### Creation Flow (Backend)

1. Create tenant (white-label-engine)
2. Create 3 default domains + custom domains if specified
3. Enable & configure payment providers (money-matrix)
4. Create affiliate config (partner-matrix)
5. Save branding/theme

### Error Handling

If any step fails, show error and allow retry. Partial creation should be rolled back.

---

## Tenant Detail Page

### Route

`/tenants/:id`

### Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  ← Back to Tenants                                             │
│                                                                 │
│  Casino Royale                         [ACTIVE ✓] [PROFESSIONAL]│
│  casino-royale.play.nexusgames.xyz                             │
│                                                                 │
│  [Suspend] [Upgrade Tier] [Delete]                             │
├─────────────────────────────────────────────────────────────────┤
│  [Overview][Basic Info][Domains][Payments][Affiliate][Branding]│
│  [Config][Currencies][Webhooks][API Keys][Usage][Billing]      │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Tab Content Area                                              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Tabs (12 total)

| Tab | Content | Status |
|-----|---------|--------|
| Overview | Summary dashboard, quick stats | Existing (move from dialog) |
| Basic Info | Edit name, slug, owner, company | **New** |
| Domains | Manage portal domains | Existing component |
| Payments | Configure payment providers | **New** |
| Affiliate | Commission, postbacks, deals | **New** |
| Branding | Logo, colors, typography | Existing component |
| Config | Feature flags, compliance | Existing component |
| Currencies | Manage supported currencies | Existing |
| Webhooks | Webhook endpoints | Existing component |
| API Keys | Manage API keys | Existing |
| Usage | Usage statistics | Existing component |
| Billing | Invoices | Existing |

---

## Backend Changes Summary

### white-label-engine

| Change | Type | Description |
|--------|------|-------------|
| `TenantDomain.portalType` | Entity field | Add `'player' \| 'affiliate' \| 'admin'` |
| Auto-create domains | Service logic | Create 3 default subdomains on tenant creation |
| `POST /tenants/:id/provision` | New endpoint | Atomic tenant creation with all config |

### money-matrix

| Change | Type | Description |
|--------|------|-------------|
| `POST /tenant-providers/bulk` | New endpoint | Configure multiple providers at once |
| Validation endpoint | Enhancement | Verify credentials before saving |

### partner-matrix

| Change | Type | Description |
|--------|------|-------------|
| `TenantAffiliateConfig` | New entity | Stores default commission, tracking, postbacks |
| `POST /tenants/:id/affiliate-config` | New endpoint | Create/update affiliate settings |
| `GET /tenants/:id/affiliate-config` | New endpoint | Fetch affiliate settings |
| `DealTemplate` | New entity | Default deal templates per tenant |

### New Entity: TenantAffiliateConfig

```typescript
interface TenantAffiliateConfig {
  id: string;
  tenantId: string;
  commissionType: 'REVENUE_SHARE' | 'CPA' | 'HYBRID';
  revenueSharePercent: number;
  cpaAmount: number;
  trackingDomain: string;
  cookieDurationDays: number;
  postbackUrls: {
    registration?: string;
    firstDeposit?: string;
    deposit?: string;
    custom?: { event: string; url: string }[];
  };
  defaultDealTemplate: {
    name: string;
    minPayout: number;
    paymentFrequency: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
    negativeCarryover: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}
```

---

## Frontend Implementation

### New Files

```
src/
├── pages/
│   └── TenantDetailPage.tsx           # New full-page tenant editor
│
├── components/tenants/
│   ├── wizard/
│   │   ├── TenantWizard.tsx           # Main wizard container
│   │   ├── WizardContext.tsx          # State management
│   │   ├── WizardStepper.tsx          # Step indicator
│   │   ├── BasicInfoStep.tsx          # Step 1
│   │   ├── DomainsStep.tsx            # Step 2
│   │   ├── PaymentProvidersStep.tsx   # Step 3
│   │   ├── AffiliateSettingsStep.tsx  # Step 4
│   │   ├── BrandingStep.tsx           # Step 5
│   │   └── ReviewStep.tsx             # Step 6
│   │
│   ├── TenantBasicInfoForm.tsx        # Reused in wizard + detail page
│   ├── TenantPaymentProviders.tsx     # New - provider config UI
│   └── TenantAffiliateSettings.tsx    # New - affiliate config UI
│
├── hooks/
│   ├── useWhiteLabel.ts               # Add new queries/mutations
│   └── usePartnerMatrix.ts            # New - affiliate config hooks
│
├── services/
│   └── api.ts                         # Add new API endpoints
│
└── types/
    └── index.ts                       # Add new types
```

### Modified Files

| File | Changes |
|------|---------|
| `TenantsPage.tsx` | Replace create dialog with wizard, link to detail page |
| `App.tsx` | Add route `/tenants/:id` → TenantDetailPage |
| `useWhiteLabel.ts` | Add bulk provider, provision endpoints |
| `types/index.ts` | Add `TenantAffiliateConfig`, `PortalType` |

---

## Implementation Order

### Phase 1: Backend Foundation
1. Add `portalType` to `TenantDomain` entity (white-label-engine)
2. Auto-create 3 default domains on tenant creation
3. Create `TenantAffiliateConfig` entity (partner-matrix)
4. Add affiliate config endpoints (GET/POST)
5. Add bulk provider endpoint (money-matrix)

### Phase 2: Frontend Wizard
1. Create `WizardContext` and `TenantWizard` container
2. Build `BasicInfoStep` with auto-slug generation
3. Build `DomainsStep` for player/affiliate custom domains
4. Build `PaymentProvidersStep` with credential forms
5. Build `AffiliateSettingsStep` with commission/postback forms
6. Build `BrandingStep` (reuse existing form)
7. Build `ReviewStep` with edit navigation
8. Wire up wizard to TenantsPage

### Phase 3: Detail Page
1. Create `TenantDetailPage` route and layout
2. Add "Basic Info" tab with edit form
3. Add "Payments" tab with provider management
4. Add "Affiliate" tab with config editor
5. Move existing tabs from dialog to page
6. Update TenantsPage to link to detail page

### Phase 4: Polish
1. Form validation and error handling
2. Loading states and optimistic updates
3. Success/error notifications
4. Mobile responsiveness

---

## Security Considerations

- Payment provider credentials encrypted at rest (AES-256-GCM)
- Credentials never exposed in API responses (only `{ configured: true }`)
- Tenant isolation enforced at database query level
- All endpoints require authentication and appropriate roles
- Credential validation before storage

## Future Enhancements

- Tenant cloning (copy settings from existing tenant)
- Bulk tenant import via CSV
- Tenant templates (pre-configured settings packages)
- Automated DNS verification polling
- Provider credential rotation alerts
