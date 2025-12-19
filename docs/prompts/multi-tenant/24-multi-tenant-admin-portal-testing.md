# 24. Multi-Tenant Admin Portal Pre-Production Testing Prompt

## Context

You are testing the NexusGames multi-tenant admin portal (nexus-admin-portal) before production deployment. The portal implements tenant isolation through subdomain detection, JWT token enforcement, and TenantContext state management.

**Test Environment:** https://admin.staging.nexusgames.xyz
**Tenant Portals:**
- https://sports-bet.admin.staging.nexusgames.xyz
- https://casino-royale.admin.staging.nexusgames.xyz

---

## Pre-Requisites

```yaml
Environment Setup:
  - [ ] Admin portal deployed to staging
  - [ ] Auth-service running with admin login endpoints
  - [ ] API gateway (Kong) configured for admin routes
  - [ ] Test tenants created: default, sports-bet-365, casino-royale
  - [ ] DNS/subdomain routing configured

Test Accounts:
  Super Admin:
    email: superadmin@nexusgames.com
    tenantId: default
    roles: [super_admin]
    portal: admin.staging.nexusgames.xyz

  Tenant Admin A:
    email: admin@sports-bet.com
    tenantId: sports-bet-365
    roles: [tenant_admin]
    portal: sports-bet.admin.staging.nexusgames.xyz

  Tenant Admin B:
    email: admin@casino-royale.com
    tenantId: casino-royale
    roles: [tenant_admin]
    portal: casino-royale.admin.staging.nexusgames.xyz

Browser Requirements:
  - Chrome DevTools for network inspection
  - Multiple incognito windows for parallel sessions
  - localStorage/sessionStorage access
```

---

## Test Categories

### Category 1: Subdomain Tenant Detection

#### TC-FE-SUB-001: Tenant Detection from Subdomain
```yaml
Test ID: TC-FE-SUB-001
Description: Portal correctly extracts tenant from URL subdomain
Priority: CRITICAL
Component: utils/tenant.ts, TenantContext

Test Matrix:
  | URL | Expected Tenant | Source |
  |-----|-----------------|--------|
  | admin.nexusgames.xyz | null (super admin) | default |
  | sports-bet.admin.nexusgames.xyz | sports-bet-365 | subdomain |
  | casino-royale.admin.nexusgames.xyz | casino-royale | subdomain |
  | localhost:3000 | null | default |

Steps:
  1. Open DevTools > Console
  2. Navigate to sports-bet.admin.staging.nexusgames.xyz
  3. Execute: localStorage.getItem('selectedTenantId')
  4. Verify tenant context via React DevTools or console

Expected Results:
  - getTenantFromSubdomain() returns "sports-bet"
  - TenantContext.detectedTenant = "sports-bet"
  - No tenant selector visible for tenant admin
  - API calls include X-Tenant-ID: sports-bet-365 header

Console Verification:
  // In browser console after login
  const tenantInfo = window.__TENANT_CONTEXT__;
  console.log(tenantInfo.tenantId);  // "sports-bet-365"
  console.log(tenantInfo.source);    // "subdomain"
```

#### TC-FE-SUB-002: Invalid Subdomain Handling
```yaml
Test ID: TC-FE-SUB-002
Description: Invalid subdomains handled gracefully
Priority: HIGH
Component: TenantContext

Steps:
  1. Navigate to: invalid-tenant.admin.staging.nexusgames.xyz
  2. Attempt login with valid credentials

Expected Results:
  - Option A: Redirect to error page "Tenant not found"
  - Option B: Falls back to default tenant detection from JWT
  - No JavaScript errors in console
  - Clear error message to user

NOT Acceptable:
  - White screen / app crash
  - Access to wrong tenant's data
  - Silent fallback without notification
```

---

### Category 2: Authentication & Tenant Enforcement

#### TC-FE-AUTH-001: Login with Tenant Context
```yaml
Test ID: TC-FE-AUTH-001
Description: Login enforces tenant from subdomain
Priority: CRITICAL
Component: LoginPage, AuthContext

Steps:
  1. Navigate to sports-bet.admin.staging.nexusgames.xyz
  2. Enter credentials: admin@sports-bet.com / password
  3. Click Login
  4. Inspect Network > login request

Expected Results:
  - Login payload includes tenantId from subdomain OR
  - JWT response contains tenantId: "sports-bet-365"
  - Redirects to dashboard
  - TenantContext initialized with correct tenant

Network Verification:
  POST /api/v1/auth/admin/login
  Request Body:
    {
      "email": "admin@sports-bet.com",
      "password": "xxx",
      "tenantId": "sports-bet-365"  // From subdomain
    }

  Response:
    {
      "accessToken": "eyJ...",
      "admin": {
        "tenantId": "sports-bet-365",
        "roles": ["tenant_admin"]
      }
    }
```

#### TC-FE-AUTH-002: Cross-Tenant Login Prevention
```yaml
Test ID: TC-FE-AUTH-002
Description: Cannot login to wrong tenant's portal
Priority: CRITICAL
Component: LoginPage, AuthContext

Steps:
  1. Navigate to sports-bet.admin.staging.nexusgames.xyz
  2. Enter credentials for casino-royale admin:
     admin@casino-royale.com / password
  3. Click Login

Expected Results:
  - Login REJECTED with clear error message
  - Error: "Access denied for this tenant" OR
  - Error: "Invalid credentials" (generic for security)
  - No token stored in localStorage
  - No redirect to dashboard

Security Check:
  - Response must NOT reveal if user exists in different tenant
  - No token issued for wrong tenant
```

#### TC-FE-AUTH-003: JWT Token Validation
```yaml
Test ID: TC-FE-AUTH-003
Description: Frontend validates JWT tenant claim
Priority: CRITICAL
Component: AuthContext, apiClient

Steps:
  1. Login as sports-bet admin
  2. Open DevTools > Application > Local Storage
  3. Copy the token value
  4. Decode JWT at jwt.io

JWT Verification:
  {
    "sub": "admin-uuid",
    "email": "admin@sports-bet.com",
    "type": "ADMIN",
    "tenantId": "sports-bet-365",    // MUST be present
    "roles": ["tenant_admin"],
    "iat": 1702345678,
    "exp": 1702432078
  }

Expected:
  - tenantId in JWT matches subdomain
  - type is "ADMIN" or "admin"
  - roles array present
  - Valid expiration
```

#### TC-FE-AUTH-004: Session Persistence Across Refresh
```yaml
Test ID: TC-FE-AUTH-004
Description: Tenant context survives page refresh
Priority: HIGH
Component: TenantContext, localStorage

Steps:
  1. Login as tenant admin
  2. Navigate to Players page
  3. Press F5 to refresh page
  4. Verify tenant context maintained

Expected:
  - Still logged in after refresh
  - Tenant context preserved
  - Players list shows same tenant's data
  - No re-login required

Storage Verification:
  localStorage.getItem('token')      // JWT present
  localStorage.getItem('selectedTenantId')  // May be null for tenant admin
```

---

### Category 3: Super Admin Tenant Switching

#### TC-FE-SUPER-001: Tenant Selector Visibility
```yaml
Test ID: TC-FE-SUPER-001
Description: Super admin sees tenant selector dropdown
Priority: HIGH
Component: Header/Layout, TenantContext

Steps:
  1. Login as super admin at admin.staging.nexusgames.xyz
  2. Observe header/navigation area

Expected Results:
  - Tenant selector dropdown visible
  - Options include:
    - "All Tenants" (default)
    - "sports-bet-365"
    - "casino-royale"
    - Other active tenants
  - Current selection clearly indicated

UI Verification:
  - Dropdown accessible via keyboard
  - Selected tenant highlighted
  - Loading indicator during switch
```

#### TC-FE-SUPER-002: Tenant Switching Updates Data
```yaml
Test ID: TC-FE-SUPER-002
Description: Switching tenant filters all data views
Priority: CRITICAL
Component: TenantContext, all pages

Steps:
  1. Login as super admin
  2. Navigate to Players page
  3. Note total count (all tenants)
  4. Select "sports-bet-365" from tenant selector
  5. Verify player list updates
  6. Switch to "casino-royale"
  7. Verify player list changes again

Expected Results:
  - Player count changes per tenant selection
  - All visible data scoped to selected tenant
  - URL may include ?tenantId=sports-bet-365
  - API calls include X-Tenant-ID header

Verification Checklist:
  □ Players page filtered
  □ Dashboard stats filtered
  □ Transactions filtered
  □ Bonuses filtered
  □ Games/activity filtered
```

#### TC-FE-SUPER-003: Tenant Selection Persistence
```yaml
Test ID: TC-FE-SUPER-003
Description: Super admin tenant selection persists
Priority: MEDIUM
Component: TenantContext, localStorage

Steps:
  1. Login as super admin
  2. Select "sports-bet-365" from dropdown
  3. Navigate to multiple pages
  4. Refresh browser
  5. Verify selection maintained

Expected:
  - Selection stored in localStorage
  - Persists across page navigation
  - Persists after refresh
  - Clear option available ("View All Tenants")

Storage Check:
  localStorage.getItem('selectedTenantId')  // "sports-bet-365"
```

#### TC-FE-SUPER-004: Tenant Admin Cannot Switch
```yaml
Test ID: TC-FE-SUPER-004
Description: Tenant admin has no tenant switching capability
Priority: CRITICAL
Component: TenantContext, Header

Steps:
  1. Login as tenant admin (sports-bet)
  2. Inspect header for tenant selector
  3. Try accessing tenant selector via console

Expected Results:
  - NO tenant selector dropdown visible
  - TenantContext.canSwitchTenants = false
  - Direct manipulation prevented:

    // Console attempt
    tenantContext.switchTenant('casino-royale')
    // Should log: "User cannot switch tenants"

Security Check:
  - No UI element to switch
  - API enforces tenant from JWT regardless
```

---

### Category 4: Data Filtering by Tenant

#### TC-FE-DATA-001: Players Page Tenant Filtering
```yaml
Test ID: TC-FE-DATA-001
Description: Players page respects tenant boundaries
Priority: CRITICAL
Page: PlayersPage.tsx

Test as Tenant Admin:
  1. Login as sports-bet admin
  2. Navigate to Players page
  3. Verify only sports-bet players shown

Test as Super Admin:
  1. Login as super admin
  2. Navigate to Players page (no filter)
  3. Verify ALL tenant players shown
  4. Select specific tenant
  5. Verify filtered to that tenant

Network Verification:
  GET /api/v1/players
  Headers:
    Authorization: Bearer {token}
    X-Tenant-ID: sports-bet-365  // If tenant admin or selected

Expected:
  - Tenant admin: Only their players
  - Super admin (all): Players from all tenants
  - Super admin (filtered): Only selected tenant players
  - Player tenantId column visible for super admin
```

#### TC-FE-DATA-002: Dashboard Stats Tenant Scoping
```yaml
Test ID: TC-FE-DATA-002
Description: Dashboard metrics filtered by tenant
Priority: HIGH
Page: DashboardPage.tsx

Steps:
  1. Login as super admin
  2. View dashboard (all tenants)
  3. Note: Total players, Active players, Revenue
  4. Switch to sports-bet-365
  5. Verify metrics change

Expected Metrics Filtering:
  - Total Players: Tenant-specific count
  - Active Players: Last 7 days for tenant
  - Revenue: Tenant GGR only
  - Recent Activity: Tenant transactions only

API Calls Verification:
  GET /api/v1/dashboard/stats?tenantId=sports-bet-365
  GET /api/v1/dashboard/activity?tenantId=sports-bet-365
```

#### TC-FE-DATA-003: Financial/Transactions Tenant Filtering
```yaml
Test ID: TC-FE-DATA-003
Description: Financial data strictly tenant-isolated
Priority: CRITICAL
Page: FinancialPage.tsx, WithdrawalApprovalPage.tsx

Steps:
  1. Login as tenant admin (sports-bet)
  2. Navigate to Financial page
  3. View transactions list
  4. Attempt URL manipulation:
     ?tenantId=casino-royale

Expected Results:
  - Only sports-bet transactions visible
  - URL manipulation ignored (uses JWT tenant)
  - No casino-royale financial data accessible
  - Withdrawal approvals show only own tenant

Critical Security:
  - Tenant admin CANNOT see other tenant wallets
  - Revenue figures isolated per tenant
  - Transaction details tenant-locked
```

#### TC-FE-DATA-004: Bonuses & Campaigns Tenant Filtering
```yaml
Test ID: TC-FE-DATA-004
Description: Bonus/campaign management tenant-scoped
Priority: HIGH
Pages: BonusesPage.tsx, CampaignManagementPage.tsx

Steps:
  1. Login as tenant admin
  2. Navigate to Bonuses page
  3. Create new bonus campaign
  4. Verify tenantId assignment
  5. Check bonus visibility for other tenant

Expected:
  - New bonus auto-assigned to admin's tenant
  - Bonus list filtered to own tenant
  - Cannot edit/delete other tenant's bonuses
  - Campaign targeting respects tenant

Creation Verification:
  POST /api/v1/bonuses
  Body: {
    "name": "Welcome Bonus",
    "type": "WELCOME",
    // tenantId NOT in body - derived from JWT
  }

  Response: {
    "id": "...",
    "tenantId": "sports-bet-365"  // Auto-assigned
  }
```

#### TC-FE-DATA-005: Admin Users Tenant Scoping
```yaml
Test ID: TC-FE-DATA-005
Description: Admin user management tenant-isolated
Priority: HIGH
Page: AdminUsersPage.tsx

Super Admin View:
  1. Login as super admin
  2. Navigate to Admin Users
  3. Verify can see admins from all tenants
  4. Can create admin for any tenant

Tenant Admin View:
  1. Login as tenant admin
  2. Navigate to Admin Users (if accessible)
  3. Should ONLY see own tenant admins
  4. Cannot create admin for other tenant

Expected:
  - Super admin: Full cross-tenant visibility
  - Tenant admin: Restricted to own tenant admins
  - tenantId immutable after admin creation
```

---

### Category 5: UI/UX Tenant Awareness

#### TC-FE-UI-001: Tenant Branding Display
```yaml
Test ID: TC-FE-UI-001
Description: Portal displays tenant-specific branding
Priority: MEDIUM
Component: TenantContext, Layout

Steps:
  1. Navigate to sports-bet.admin.staging.nexusgames.xyz
  2. Login as tenant admin
  3. Observe branding elements

Expected (if tenant theming enabled):
  - Tenant logo in header
  - Tenant-specific color scheme
  - Tenant name displayed
  - Favicon matches tenant brand

CSS Variables Check:
  getComputedStyle(document.documentElement)
    .getPropertyValue('--color-primary')  // Tenant-specific
```

#### TC-FE-UI-002: Tenant Context Indicator
```yaml
Test ID: TC-FE-UI-002
Description: Clear indication of current tenant context
Priority: HIGH
Component: Header/Layout

For Tenant Admin:
  - Tenant name visible in header
  - No ambiguity about data scope
  - Badge or label showing tenant

For Super Admin (filtered):
  - Selected tenant prominently displayed
  - Clear when viewing "All Tenants"
  - Visual distinction from tenant admin view

Expected UI Elements:
  - Tenant badge/chip in header
  - Page titles may include tenant name
  - Filter indicator on data tables
```

#### TC-FE-UI-003: Loading States During Tenant Switch
```yaml
Test ID: TC-FE-UI-003
Description: Graceful loading during tenant operations
Priority: MEDIUM
Component: TenantContext, pages

Steps:
  1. Login as super admin
  2. Switch tenant rapidly
  3. Observe UI behavior

Expected:
  - Loading indicator during switch
  - Data tables show skeleton/loading state
  - No flash of wrong tenant data
  - Smooth transition between tenants

NOT Acceptable:
  - Brief display of other tenant's data
  - Partial data loading
  - UI freeze during switch
```

---

### Category 6: Security Tests

#### TC-FE-SEC-001: localStorage Token Tampering
```yaml
Test ID: TC-FE-SEC-001
Description: Tampered tokens rejected
Priority: CRITICAL
Component: AuthContext, apiClient

Steps:
  1. Login as sports-bet admin
  2. Open DevTools > Application > Local Storage
  3. Modify token payload (change tenantId)
  4. Refresh page
  5. Attempt to access data

Expected:
  - Modified token fails validation
  - User logged out
  - Redirect to login page
  - No data exposure

Token Tampering Test:
  // Original token tenantId: sports-bet-365
  // Modified to: casino-royale
  // Backend should reject: 401 Invalid token
```

#### TC-FE-SEC-002: API Request Tenant Header Injection
```yaml
Test ID: TC-FE-SEC-002
Description: Cannot inject X-Tenant-ID header via client
Priority: CRITICAL
Component: apiClient

Steps:
  1. Login as tenant admin (sports-bet)
  2. Open Network tab
  3. Copy a GET request as cURL
  4. Modify X-Tenant-ID header to casino-royale
  5. Execute modified request

Expected:
  - Backend ignores client-provided header
  - Uses tenantId from JWT instead
  - Returns only sports-bet data
  - OR returns 403 Forbidden

Backend Enforcement:
  // apiClient.ts should NOT allow tenant header override
  // Backend extracts tenant from JWT, not headers
```

#### TC-FE-SEC-003: URL Parameter Tenant Injection
```yaml
Test ID: TC-FE-SEC-003
Description: URL tenantId parameter ignored for non-super-admins
Priority: CRITICAL
Component: TenantContext, pages

Steps:
  1. Login as tenant admin (sports-bet)
  2. Navigate to: /players?tenantId=casino-royale
  3. Observe data displayed

Expected:
  - URL parameter IGNORED
  - Data filtered by JWT tenant (sports-bet)
  - No casino-royale data visible
  - TenantContext uses JWT, not URL

Code Pattern:
  // CORRECT: Use JWT tenant
  const { tenantId } = useTenantContext();
  // tenantId comes from JWT for tenant admin, NOT from URL
```

#### TC-FE-SEC-004: Direct Navigation Protection
```yaml
Test ID: TC-FE-SEC-004
Description: Direct URL access respects tenant boundaries
Priority: HIGH
Component: Route guards

Steps:
  1. Login as tenant admin (sports-bet)
  2. Copy a player detail URL from another session:
     /players/{casino-royale-player-id}
  3. Paste and navigate directly

Expected:
  - 404 Not Found (player not in tenant) OR
  - 403 Forbidden
  - No data from other tenant displayed
  - Error message does NOT reveal player exists

NOT Acceptable:
  - Display casino-royale player data
  - Generic error revealing cross-tenant access
```

#### TC-FE-SEC-005: Console API Access Prevention
```yaml
Test ID: TC-FE-SEC-005
Description: Browser console cannot bypass tenant restrictions
Priority: HIGH
Component: apiClient, TenantContext

Steps:
  1. Login as tenant admin
  2. Open browser console
  3. Attempt direct API calls:

Console Attack Vectors:
  // Attempt 1: Direct fetch
  fetch('/api/v1/players?tenantId=casino-royale', {
    headers: { 'Authorization': 'Bearer ' + localStorage.token }
  }).then(r => r.json()).then(console.log);

  // Attempt 2: Modify context
  window.__TENANT_CONTEXT__.tenantId = 'casino-royale';

  // Attempt 3: LocalStorage manipulation
  localStorage.setItem('selectedTenantId', 'casino-royale');

Expected:
  - All attempts return only own tenant data
  - Backend enforces JWT tenant
  - Context manipulation doesn't affect API calls
```

---

### Category 7: Cross-Browser Testing

#### TC-FE-BROWSER-001: Multi-Browser Tenant Isolation
```yaml
Test ID: TC-FE-BROWSER-001
Description: Tenant isolation works across browsers
Priority: MEDIUM

Test Browsers:
  - Chrome (latest)
  - Firefox (latest)
  - Safari (latest)
  - Edge (latest)

Per Browser:
  1. Navigate to tenant subdomain
  2. Login as tenant admin
  3. Verify tenant detection
  4. Check localStorage persistence
  5. Verify API calls include tenant context

Expected:
  - Consistent behavior across browsers
  - Subdomain detection works
  - localStorage persistence works
  - No browser-specific security holes
```

---

### Category 8: Error Handling

#### TC-FE-ERR-001: Network Error Handling
```yaml
Test ID: TC-FE-ERR-001
Description: Graceful handling of API failures
Priority: MEDIUM
Component: apiClient, error boundaries

Steps:
  1. Login successfully
  2. Throttle network (DevTools > Network > Slow 3G)
  3. Navigate pages
  4. Disconnect network entirely

Expected:
  - Loading states displayed
  - Error messages user-friendly
  - Retry options available
  - No tenant context loss
  - No exposure of error details with tenant info
```

#### TC-FE-ERR-002: Token Expiration Handling
```yaml
Test ID: TC-FE-ERR-002
Description: Expired token handled gracefully
Priority: HIGH
Component: AuthContext, apiClient

Steps:
  1. Login as tenant admin
  2. Wait for token expiration (or manually expire)
  3. Attempt data operation

Expected:
  - Automatic token refresh attempted
  - If refresh fails: redirect to login
  - No data displayed from stale session
  - Tenant context cleared on logout

Token Refresh Flow:
  1. 401 response received
  2. Attempt refresh token call
  3. Success: retry original request
  4. Failure: clear session, redirect login
```

---

## Test Execution Checklist

### Pre-Flight
```
□ Staging environment accessible
□ All test accounts created and verified
□ Subdomains resolving correctly
□ Backend services healthy
□ Test data seeded per tenant
```

### Execution Order
```
1. □ Category 1: Subdomain Detection (TC-FE-SUB-*)
2. □ Category 2: Authentication (TC-FE-AUTH-*)
3. □ Category 6: Security Tests (TC-FE-SEC-*)
4. □ Category 3: Super Admin Switching (TC-FE-SUPER-*)
5. □ Category 4: Data Filtering (TC-FE-DATA-*)
6. □ Category 5: UI/UX (TC-FE-UI-*)
7. □ Category 7: Cross-Browser (TC-FE-BROWSER-*)
8. □ Category 8: Error Handling (TC-FE-ERR-*)
```

### Pass/Fail Criteria
```yaml
Production Go Criteria:
  - Category 1 (Subdomain): 100% PASS
  - Category 2 (Auth): 100% PASS
  - Category 3 (Switching): 95% PASS
  - Category 4 (Data Filter): 100% PASS
  - Category 5 (UI/UX): 90% PASS
  - Category 6 (Security): 100% PASS (blockers)
  - Category 7 (Browser): 95% PASS
  - Category 8 (Errors): 90% PASS

Overall: All CRITICAL tests must pass
```

---

## Test Result Template

```markdown
## Admin Portal Multi-Tenant Test Results

**Date:** YYYY-MM-DD
**Tester:** [Name]
**Environment:** staging
**Build:** [version/commit]
**Browsers Tested:** [Chrome X, Firefox Y, etc.]

### Summary
| Category | Total | Pass | Fail | Blocked | Rate |
|----------|-------|------|------|---------|------|
| Subdomain | X | X | X | X | X% |
| Auth | X | X | X | X | X% |
| Switching | X | X | X | X | X% |
| Data Filter | X | X | X | X | X% |
| UI/UX | X | X | X | X | X% |
| Security | X | X | X | X | X% |
| Browser | X | X | X | X | X% |
| Error Handle | X | X | X | X | X% |

### Failed Tests
| Test ID | Description | Severity | Failure Reason | Screenshot |
|---------|-------------|----------|----------------|------------|
| TC-FE-XXX | ... | CRITICAL | ... | [link] |

### Blocked Tests
| Test ID | Block Reason |
|---------|--------------|
| TC-FE-XXX | ... |

### Recommendation
[ ] GO - All criteria met
[ ] NO-GO - Critical issues remain

### Sign-Off
- [ ] Frontend Lead
- [ ] Security Lead
- [ ] QA Lead
```

---

## Quick Reference Commands

```javascript
// Browser Console - Tenant Context Check
console.log('Tenant:', useTenantContext?.tenantId);
console.log('Is Super Admin:', useTenantContext?.isSuperAdmin);
console.log('Can Switch:', useTenantContext?.canSwitchTenants);

// LocalStorage Check
console.log('Token:', localStorage.getItem('token')?.substring(0, 50) + '...');
console.log('Selected Tenant:', localStorage.getItem('selectedTenantId'));

// JWT Decode (browser)
const token = localStorage.getItem('token');
const payload = JSON.parse(atob(token.split('.')[1]));
console.log('JWT Payload:', payload);

// Network Monitor Filter
// DevTools > Network > Filter: "tenant"
```

---

## Admin Portal Pages to Test

Each page should be verified for tenant filtering:

| Page | Route | Tenant-Filtered | Priority |
|------|-------|-----------------|----------|
| Dashboard | /dashboard | Yes | HIGH |
| Players | /players | Yes | CRITICAL |
| Bonuses | /bonuses | Yes | HIGH |
| Campaigns | /campaigns | Yes | HIGH |
| Financial | /financial | Yes | CRITICAL |
| Withdrawals | /withdrawals | Yes | CRITICAL |
| Admin Users | /admin-users | Yes | HIGH |
| Roles | /roles | Yes | MEDIUM |
| Audit Logs | /audit-logs | Yes | HIGH |
| Games | /games | Partial | MEDIUM |
| Partners | /partners | Yes | MEDIUM |
| Tenants | /tenants | Super Only | HIGH |
| Settings | /settings | Per-Tenant | MEDIUM |
| Reports | /reports | Yes | HIGH |
| Fraud Alerts | /fraud-alerts | Yes | HIGH |
| Disputes | /disputes | Yes | HIGH |

---

*Document Version: 1.0*
*Created: December 2025*
*For: NexusGames Admin Portal Pre-Production Multi-Tenant Testing*
