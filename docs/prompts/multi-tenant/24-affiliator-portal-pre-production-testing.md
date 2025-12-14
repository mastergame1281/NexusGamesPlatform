# 24. Affiliator Portal Pre-Production Testing Prompt

## Context

You are testing the NexusGames Affiliator Portal frontend before production deployment. The portal is a React/TypeScript SPA integrated with Partner Matrix backend API. Multi-tenant isolation has been implemented with tenant context from JWT.

**Related Backend Tests:** Prompt 23 (Multi-Tenant Pre-Production Testing)
**Application:** nexus-affiliator-portal
**Test Environment:** https://affiliate.staging.nexusgames.xyz

---

## Pre-Requisites

```yaml
Environment Setup:
  - [ ] Backend services deployed and passing prompt 23 tests
  - [ ] Affiliator portal deployed to staging
  - [ ] Kong routes configured for /partner/* endpoints
  - [ ] SSL certificates valid
  - [ ] At least 2 test tenants configured

Test Accounts Required:
  Affiliate (Tenant A):
    email: affiliate1@sports-bet.com
    tenantId: sports-bet-365
    type: AFFILIATE
    status: ACTIVE

  Affiliate (Tenant B):
    email: affiliate1@casino-royale.com
    tenantId: casino-royale
    type: AFFILIATE
    status: ACTIVE

  Master Agent (Tenant A):
    email: masteragent@sports-bet.com
    tenantId: sports-bet-365
    type: MASTER_AGENT
    status: ACTIVE

  Pending Affiliate (Tenant A):
    email: pending@sports-bet.com
    tenantId: sports-bet-365
    status: PENDING
    kycStatus: NOT_SUBMITTED

Browser Test Matrix:
  - [ ] Chrome (latest)
  - [ ] Firefox (latest)
  - [ ] Safari (latest)
  - [ ] Edge (latest)
  - [ ] Mobile Chrome (responsive)
  - [ ] Mobile Safari (responsive)
```

---

## Test Categories

### Category 1: Authentication & Session Management

#### TC-AP-AUTH-001: Affiliate Login Flow
```yaml
Test ID: TC-AP-AUTH-001
Description: Verify affiliate login with correct credentials
Priority: CRITICAL
Page: /login

Steps:
  1. Navigate to https://affiliate.staging.nexusgames.xyz/login
  2. Enter valid credentials (affiliate1@sports-bet.com)
  3. Click "Login" button

Expected Results:
  - HTTP 200 from /partner/auth/login
  - JWT stored in localStorage
  - Redirect to /dashboard
  - User profile loaded in AuthContext
  - Navigation shows affiliate's company name

Network Verification:
  - Request: POST /partner/auth/login
  - Response contains: accessToken, refreshToken, affiliate object
  - JWT payload includes: sub, email, tenantId, type

Console Check:
  - No authentication errors
  - No CORS errors
```

#### TC-AP-AUTH-002: Invalid Credentials Handling
```yaml
Test ID: TC-AP-AUTH-002
Description: Proper error display for invalid login
Priority: HIGH
Page: /login

Steps:
  1. Enter invalid email/password combination
  2. Submit login form

Expected Results:
  - HTTP 401 Unauthorized
  - Error toast displayed: "Invalid credentials"
  - No redirect occurs
  - Form remains interactive
  - No sensitive info in error message

Security Check:
  - Error message must NOT reveal if email exists
  - Rate limiting after 5 failed attempts
```

#### TC-AP-AUTH-003: Token Refresh Flow
```yaml
Test ID: TC-AP-AUTH-003
Description: Automatic token refresh before expiry
Priority: HIGH
Page: Any authenticated page

Steps:
  1. Login and note accessToken expiry time
  2. Wait until token near expiry (or manually expire)
  3. Perform any API action

Expected Results:
  - Automatic POST /partner/auth/refresh
  - New tokens stored in localStorage
  - Original request succeeds
  - No logout/redirect

Failure Scenario:
  - If refresh fails: Redirect to /login
  - Clear all tokens from localStorage
  - Display "Session expired" message
```

#### TC-AP-AUTH-004: Logout Flow
```yaml
Test ID: TC-AP-AUTH-004
Description: Clean logout clears all session data
Priority: HIGH
Page: Any authenticated page

Steps:
  1. Click logout button/link
  2. Verify localStorage cleared
  3. Attempt to access protected route

Expected Results:
  - Tokens removed from localStorage
  - Redirect to /login
  - AuthContext user set to null
  - Protected routes redirect to login
  - No cached user data visible
```

#### TC-AP-AUTH-005: Registration Flow
```yaml
Test ID: TC-AP-AUTH-005
Description: New affiliate registration
Priority: HIGH
Page: /signup

Steps:
  1. Navigate to /signup
  2. Fill registration form:
     - Email: newaffiliate@test.com
     - Password: ValidP@ss123
     - Company Name: Test Company
     - Website: https://test.com (optional)
     - Referral Code: EXISTING_CODE (optional)
  3. Submit form

Expected Results:
  - HTTP 201 Created from /partner/auth/register
  - Success message displayed
  - Redirect to /login
  - New affiliate status: PENDING

Validation Tests:
  - Email format validation
  - Password strength requirements
  - Company name required
  - Duplicate email rejection
```

---

### Category 2: Multi-Tenant Isolation

#### TC-AP-MT-001: Dashboard Tenant Scope
```yaml
Test ID: TC-AP-MT-001
Description: Dashboard shows only tenant-scoped data
Priority: CRITICAL
Page: /dashboard

Steps:
  1. Login as affiliate1@sports-bet.com (Tenant A)
  2. View dashboard metrics
  3. Check network tab for API calls

Expected Results:
  - GET /partner/reports/dashboard/{affiliateId}
  - Stats reflect only sports-bet-365 data:
    - clicks30Days
    - totalPlayers
    - pendingCommissions
    - paidCommissions
  - No data from other tenants visible

Verification:
  - Compare displayed values with backend database
  - Ensure affiliateId in JWT matches requests
```

#### TC-AP-MT-002: Cross-Tenant Data Isolation
```yaml
Test ID: TC-AP-MT-002
Description: Affiliate cannot access other tenant data
Priority: CRITICAL
Page: All pages

Steps:
  1. Login as Tenant A affiliate
  2. Note affiliate ID from profile
  3. Manually construct URL with Tenant B affiliate ID
  4. Attempt API call via browser console:
     fetch('/partner/reports/dashboard/{tenantB-affiliate-id}')

Expected Results:
  - HTTP 403 Forbidden OR HTTP 404 Not Found
  - No data returned
  - Error message: "Access denied" or "Not found"

Security Verification:
  - Response must NOT leak that resource exists
  - All cross-tenant attempts logged server-side
```

#### TC-AP-MT-003: JWT Tenant Enforcement
```yaml
Test ID: TC-AP-MT-003
Description: Backend ignores client-side tenant manipulation
Priority: CRITICAL
Page: Any data page

Steps:
  1. Login as Tenant A affiliate
  2. Using browser dev tools, attempt:
     - Modify request headers with X-Tenant-ID: casino-royale
     - Add tenantId=casino-royale to query params
  3. Observe response

Expected Results:
  - Server uses tenantId from JWT, not request
  - Data returned is still Tenant A only
  - No error (silently ignores manipulation)

Anti-Pattern (MUST NOT HAPPEN):
  - Returns Tenant B data
  - Server error exposing tenant info
```

---

### Category 3: Dashboard & Analytics

#### TC-AP-DASH-001: Dashboard Load
```yaml
Test ID: TC-AP-DASH-001
Description: Dashboard loads all widgets correctly
Priority: HIGH
Page: /dashboard

Steps:
  1. Login and navigate to /dashboard
  2. Wait for all components to load

Expected Results:
  - Stats cards display:
    - Clicks (30 days)
    - Total Players
    - Pending Commissions (currency formatted)
    - Paid Commissions (currency formatted)
  - Loading states shown during fetch
  - Error handling for failed requests
  - Responsive layout on mobile

Performance Check:
  - Initial load < 2 seconds
  - No layout shift after data loads
```

#### TC-AP-DASH-002: Real-time Updates (WebSocket)
```yaml
Test ID: TC-AP-DASH-002
Description: Live stats via WebSocket connection
Priority: MEDIUM
Page: /dashboard

Steps:
  1. Connect to dashboard
  2. Verify WebSocket connection established
  3. Trigger event (e.g., click tracking) from another session

Expected Results:
  - WebSocket connects to wss://api.staging.nexusgames.xyz/ws
  - Dashboard updates without refresh
  - Connection auto-reconnects on drop

Network Verification:
  - WebSocket frame contains tenant-scoped data
  - No cross-tenant data in WebSocket messages
```

---

### Category 4: Commissions & Deals

#### TC-AP-COMM-001: Commission List
```yaml
Test ID: TC-AP-COMM-001
Description: View commission history with filters
Priority: HIGH
Page: /commissions

Steps:
  1. Navigate to /commissions
  2. Apply filters:
     - Status: PENDING
     - Date range: Last 30 days
  3. Verify results

Expected Results:
  - GET /partner/commissions?affiliateId=...&status=PENDING&startDate=...&endDate=...
  - Table displays:
    - Period
    - Commission Type
    - Gross Revenue
    - Net Revenue
    - Commission Amount
    - Status (badge)
  - Pagination working
  - Currency formatting correct

Data Verification:
  - Only logged-in affiliate's commissions shown
  - No other affiliates' data visible
```

#### TC-AP-COMM-002: Commission Details Modal
```yaml
Test ID: TC-AP-COMM-002
Description: View detailed commission breakdown
Priority: MEDIUM
Page: /commissions

Steps:
  1. Click on commission row
  2. View modal/detail panel

Expected Results:
  - Shows calculation breakdown
  - Player ID (masked for privacy)
  - Deductions itemized
  - Payment reference if paid
```

#### TC-AP-DEAL-001: Active Deal Display
```yaml
Test ID: TC-AP-DEAL-001
Description: View current commission deal terms
Priority: HIGH
Page: /deals

Steps:
  1. Navigate to /deals
  2. View active deal

Expected Results:
  - GET /partner/commissions/deals/{affiliateId}/active
  - Display shows:
    - Deal Type (REVENUE_SHARE, CPA, HYBRID, etc.)
    - Revenue Share Percentage
    - CPA Amount (if applicable)
    - Tiered Rates table (if applicable)
    - Product-specific rates
    - Deduction terms
    - Valid From/To dates
```

#### TC-AP-DEAL-002: Deal History
```yaml
Test ID: TC-AP-DEAL-002
Description: View historical commission deals
Priority: MEDIUM
Page: /deals

Steps:
  1. View deal history tab

Expected Results:
  - GET /partner/commissions/deals/{affiliateId}
  - List of all deals (active and expired)
  - Sortable by date
  - Expired deals clearly marked
```

---

### Category 5: Network & Hierarchy

#### TC-AP-NET-001: Network Stats
```yaml
Test ID: TC-AP-NET-001
Description: View affiliate network statistics
Priority: HIGH
Page: /network

Steps:
  1. Navigate to /network
  2. View network stats

Expected Results:
  - GET /partner/affiliates/{id}/network-stats
  - Display:
    - Total Downline count
    - Direct Children count
    - Active Downline count
    - Total Players across network

Tenant Isolation:
  - Network stats scoped to current tenant
  - No cross-tenant affiliates in network
```

#### TC-AP-NET-002: Downline Tree View
```yaml
Test ID: TC-AP-NET-002
Description: View hierarchical affiliate structure
Priority: HIGH
Page: /network

Steps:
  1. View downline tree
  2. Expand nodes to view children
  3. Test depth parameter (1-5 levels)

Expected Results:
  - GET /partner/affiliates/{id}/downline?depth=3
  - Tree visualization renders correctly
  - Expandable/collapsible nodes
  - Shows affiliate code, company name, tier level

Performance Check:
  - Large networks (100+ nodes) render within 3s
  - Lazy loading for deep hierarchies
```

#### TC-AP-NET-003: Upline Display
```yaml
Test ID: TC-AP-NET-003
Description: View affiliate's upline chain
Priority: MEDIUM
Page: /network or /profile

Steps:
  1. View upline section

Expected Results:
  - GET /partner/affiliates/{id}/upline
  - Shows chain to top-level affiliate
  - Displays: Code, Company Name, Type, Tier
```

---

### Category 6: Payments & Payouts

#### TC-AP-PAY-001: Payment Summary
```yaml
Test ID: TC-AP-PAY-001
Description: View payment summary totals
Priority: HIGH
Page: /payments

Steps:
  1. Navigate to /payments
  2. View summary section

Expected Results:
  - GET /partner/payments/affiliate/{id}
  - Display:
    - Pending Amount
    - Processing Amount
    - Paid Amount
    - Currency
    - Last Payment Date

Currency Formatting:
  - Proper locale-based formatting
  - Currency symbol correct
```

#### TC-AP-PAY-002: Payment History
```yaml
Test ID: TC-AP-PAY-002
Description: View historical payments
Priority: HIGH
Page: /payments

Steps:
  1. View payment history table

Expected Results:
  - GET /partner/payments/history/{id}
  - Table columns:
    - Date
    - Amount
    - Method
    - Status (badge)
    - Transaction ID
    - Period

Filters:
  - By status
  - By date range
  - By payment method
```

#### TC-AP-PAY-003: Request Payout
```yaml
Test ID: TC-AP-PAY-003
Description: Submit new payment request
Priority: HIGH
Page: /payments

Steps:
  1. Click "Request Payout"
  2. Fill form:
     - Amount (within available balance)
     - Payment Method: BANK_TRANSFER
     - Account Details
  3. Submit

Expected Results:
  - POST /partner/payments
  - Success toast displayed
  - New payment appears in history with PENDING status
  - Available balance updated

Validation:
  - Cannot request more than available
  - Required fields validated
  - Account details validated per method
```

---

### Category 7: KYC Process

#### TC-AP-KYC-001: KYC Status Display
```yaml
Test ID: TC-AP-KYC-001
Description: View current KYC status
Priority: HIGH
Page: /kyc or /profile

Steps:
  1. Navigate to KYC section
  2. View current status

Expected Results:
  - GET /partner/affiliates/{id}/kyc/status
  - Status badge: NOT_SUBMITTED, PENDING, APPROVED, REJECTED
  - If approved: Show approval date
  - If rejected: Show rejection reason
```

#### TC-AP-KYC-002: KYC Document Upload
```yaml
Test ID: TC-AP-KYC-002
Description: Upload KYC documents
Priority: HIGH
Page: /kyc

Steps:
  1. Click upload for document type (ID, Address Proof, etc.)
  2. Select file (JPG, PNG, PDF < 5MB)
  3. Upload

Expected Results:
  - POST /partner/affiliates/{id}/kyc/upload (multipart)
  - Progress indicator during upload
  - Success confirmation
  - Document preview (if image)

Validation:
  - File type validation
  - File size validation
  - Error messages for invalid files
```

#### TC-AP-KYC-003: KYC Submission
```yaml
Test ID: TC-AP-KYC-003
Description: Submit KYC for review
Priority: HIGH
Page: /kyc

Steps:
  1. Upload all required documents
  2. Fill KYC form data
  3. Submit for review

Expected Results:
  - POST /partner/affiliates/{id}/kyc/submit
  - Status changes to PENDING
  - Confirmation message
  - Edit disabled while pending
```

---

### Category 8: Marketing & Tracking

#### TC-AP-LINK-001: Generate Tracking Link
```yaml
Test ID: TC-AP-LINK-001
Description: Generate affiliate tracking URL
Priority: HIGH
Page: /links

Steps:
  1. Navigate to /links
  2. Fill link generation form:
     - Landing page URL
     - Campaign name
     - UTM parameters
  3. Generate link

Expected Results:
  - POST /partner/marketing/links/generate
  - Displays generated tracking URL
  - Copy to clipboard functionality
  - QR code generation (optional)

URL Format:
  https://play.nexusgames.xyz/ref/{affiliateCode}?utm_source=...
```

#### TC-AP-MAT-001: View Marketing Materials
```yaml
Test ID: TC-AP-MAT-001
Description: Browse available marketing assets
Priority: MEDIUM
Page: /materials

Steps:
  1. Navigate to /materials
  2. Filter by type (Banner, Landing Page, Email)

Expected Results:
  - GET /partner/marketing/materials/{affiliateId}
  - Grid/list of materials
  - Preview images
  - Download links
  - Click/conversion stats per material

Filters:
  - By type
  - By language
  - By dimensions (banners)
```

---

### Category 9: Reports

#### TC-AP-REP-001: Performance Report
```yaml
Test ID: TC-AP-REP-001
Description: View performance metrics report
Priority: HIGH
Page: /performance or /reports

Steps:
  1. Navigate to performance report
  2. Select period (day/week/month/custom)
  3. View report

Expected Results:
  - GET /partner/reports/performance/{affiliateId}/{period}
  - Metrics displayed:
    - Clicks
    - Registrations
    - FTDs
    - Deposits
    - Revenue
    - Conversion Rates
  - Charts/graphs render correctly

Export:
  - Export to CSV/Excel functionality
```

#### TC-AP-REP-002: Player Report
```yaml
Test ID: TC-AP-REP-002
Description: View referred players performance
Priority: HIGH
Page: /players

Steps:
  1. Navigate to /players
  2. Select date range
  3. View player list

Expected Results:
  - GET /partner/reports/players/{affiliateId}?startDate=...&endDate=...
  - Table shows:
    - Player ID (masked)
    - Registration Date
    - First Deposit Date/Amount
    - Total Bets
    - GGR
    - Status

Privacy:
  - Player emails NOT displayed
  - Only partial player ID shown
```

#### TC-AP-REP-003: Commission Report
```yaml
Test ID: TC-AP-REP-003
Description: Detailed commission breakdown report
Priority: HIGH
Page: /commission-report

Steps:
  1. Navigate to commission report
  2. Select period

Expected Results:
  - GET /partner/reports/commissions/{affiliateId}/{period}
  - Breakdown by:
    - Commission type
    - Product
    - Player segment
  - Total calculations correct
```

---

### Category 10: UI/UX & Accessibility

#### TC-AP-UI-001: Responsive Layout
```yaml
Test ID: TC-AP-UI-001
Description: Application responsive across devices
Priority: HIGH
Page: All pages

Test Matrix:
  | Device | Viewport | Expected |
  |--------|----------|----------|
  | Desktop | 1920x1080 | Full layout, sidebar visible |
  | Laptop | 1366x768 | Full layout, may collapse sidebar |
  | Tablet | 768x1024 | Collapsed sidebar, hamburger menu |
  | Mobile | 375x667 | Single column, bottom nav or hamburger |

Verification:
  - No horizontal scroll on any device
  - Touch targets >= 44px on mobile
  - Text readable without zoom
```

#### TC-AP-UI-002: Loading States
```yaml
Test ID: TC-AP-UI-002
Description: Proper loading indicators
Priority: MEDIUM
Page: All pages

Steps:
  1. Navigate between pages
  2. Observe loading states

Expected Results:
  - Skeleton loaders OR spinners during data fetch
  - No blank white screens
  - Loading state < 3 seconds on fast network
  - Graceful degradation on slow network
```

#### TC-AP-UI-003: Error States
```yaml
Test ID: TC-AP-UI-003
Description: Proper error handling and display
Priority: MEDIUM
Page: All pages

Test Scenarios:
  1. Network error (disconnect WiFi)
  2. API 500 error (mock or trigger)
  3. 404 for invalid routes

Expected Results:
  - Error toast/message displayed
  - Retry option where applicable
  - 404 page for invalid routes
  - No unhandled promise rejections in console
```

#### TC-AP-UI-004: Accessibility
```yaml
Test ID: TC-AP-UI-004
Description: WCAG 2.1 AA compliance
Priority: MEDIUM
Page: All pages

Checks:
  - Keyboard navigation (Tab, Enter, Escape)
  - Focus indicators visible
  - Color contrast >= 4.5:1
  - Screen reader compatibility
  - Alt text for images
  - Form labels associated with inputs
  - ARIA attributes where needed

Tools:
  - axe DevTools extension
  - Lighthouse accessibility audit
```

---

### Category 11: Security Tests

#### TC-AP-SEC-001: XSS Prevention
```yaml
Test ID: TC-AP-SEC-001
Description: Input sanitization prevents XSS
Priority: CRITICAL
Page: All input forms

Steps:
  1. In any text input, enter: <script>alert('xss')</script>
  2. Submit form
  3. View the stored/displayed data

Expected Results:
  - Script tags escaped or stripped
  - No JavaScript execution
  - Data displays as plain text

Test Inputs:
  - Company name field
  - Campaign name
  - Notes/comments
  - URL fields
```

#### TC-AP-SEC-002: CSRF Protection
```yaml
Test ID: TC-AP-SEC-002
Description: Cross-site request forgery prevented
Priority: HIGH
Page: All forms

Verification:
  - JWT used (inherently CSRF-safe)
  - No cookie-based auth for mutations
  - SameSite cookie attribute if cookies used
```

#### TC-AP-SEC-003: Sensitive Data Exposure
```yaml
Test ID: TC-AP-SEC-003
Description: No sensitive data in client
Priority: CRITICAL
Page: All pages

Checks:
  - No passwords stored in localStorage/state
  - Player emails not exposed
  - Payment details masked
  - No API keys in JavaScript bundle
  - Source maps disabled in production

Console/Network Check:
  - No sensitive data logged to console
  - API responses don't contain other users' data
```

#### TC-AP-SEC-004: Protected Route Enforcement
```yaml
Test ID: TC-AP-SEC-004
Description: Unauthenticated access blocked
Priority: CRITICAL
Page: All authenticated pages

Steps:
  1. Clear localStorage (remove tokens)
  2. Navigate directly to /dashboard
  3. Observe behavior

Expected Results:
  - Redirect to /login
  - No flash of authenticated content
  - Protected API calls fail with 401
```

---

### Category 12: Performance Tests

#### TC-AP-PERF-001: Initial Load Performance
```yaml
Test ID: TC-AP-PERF-001
Description: Application loads within acceptable time
Priority: HIGH
Page: /login, /dashboard

Metrics (Lighthouse):
  - First Contentful Paint (FCP): < 1.5s
  - Largest Contentful Paint (LCP): < 2.5s
  - Time to Interactive (TTI): < 3.5s
  - Cumulative Layout Shift (CLS): < 0.1

Bundle Size:
  - Main JS bundle: < 500KB gzipped
  - CSS: < 50KB gzipped
  - Total initial load: < 1MB
```

#### TC-AP-PERF-002: API Response Handling
```yaml
Test ID: TC-AP-PERF-002
Description: Efficient API data handling
Priority: MEDIUM
Page: Data-heavy pages

Checks:
  - Pagination implemented (not loading all data)
  - Caching headers respected
  - No duplicate API calls
  - Debounced search inputs

Network Tab Verification:
  - No waterfall API calls (parallel where possible)
  - Response caching working
```

---

## Test Execution Checklist

### Pre-Flight
```
□ Staging environment accessible
□ Test accounts created and verified
□ Backend tests (Prompt 23) passed
□ Browser dev tools ready
□ Network throttling profiles set
□ Screen recording available for bug reports
```

### Execution Order
```
1. □ Category 1: Authentication (TC-AP-AUTH-*)
2. □ Category 2: Multi-Tenant Isolation (TC-AP-MT-*)
3. □ Category 11: Security Tests (TC-AP-SEC-*)
4. □ Category 3: Dashboard (TC-AP-DASH-*)
5. □ Category 4: Commissions & Deals (TC-AP-COMM-*, TC-AP-DEAL-*)
6. □ Category 5: Network (TC-AP-NET-*)
7. □ Category 6: Payments (TC-AP-PAY-*)
8. □ Category 7: KYC (TC-AP-KYC-*)
9. □ Category 8: Marketing (TC-AP-LINK-*, TC-AP-MAT-*)
10. □ Category 9: Reports (TC-AP-REP-*)
11. □ Category 10: UI/UX (TC-AP-UI-*)
12. □ Category 12: Performance (TC-AP-PERF-*)
```

### Pass/Fail Criteria
```yaml
Production Go Criteria:
  - Category 1 (Auth): 100% PASS required
  - Category 2 (Multi-Tenant): 100% PASS required
  - Category 11 (Security): 100% PASS required
  - Category 3-9 (Functional): 95% PASS required
  - Category 10 (UI/UX): 90% PASS required
  - Category 12 (Performance): 90% PASS required

Overall: All CRITICAL tests must pass
```

---

## Test Result Template

```markdown
## Affiliator Portal Pre-Production Test Results

**Date:** YYYY-MM-DD
**Tester:** [Name]
**Environment:** staging
**Build/Commit:** [version/hash]
**Browser:** [browser/version]

### Summary
| Category | Total | Pass | Fail | Blocked | Rate |
|----------|-------|------|------|---------|------|
| Auth | X | X | X | X | X% |
| Multi-Tenant | X | X | X | X | X% |
| Security | X | X | X | X | X% |
| Dashboard | X | X | X | X | X% |
| Commissions | X | X | X | X | X% |
| Network | X | X | X | X | X% |
| Payments | X | X | X | X | X% |
| KYC | X | X | X | X | X% |
| Marketing | X | X | X | X | X% |
| Reports | X | X | X | X | X% |
| UI/UX | X | X | X | X | X% |
| Performance | X | X | X | X | X% |

### Failed Tests
| Test ID | Description | Severity | Failure Reason | Screenshot |
|---------|-------------|----------|----------------|------------|
| TC-AP-XXX | ... | CRITICAL | ... | [link] |

### Blocked Tests
| Test ID | Description | Block Reason |
|---------|-------------|--------------|
| TC-AP-XXX | ... | ... |

### Performance Metrics
| Metric | Target | Actual | Status |
|--------|--------|--------|--------|
| LCP | < 2.5s | Xs | PASS/FAIL |
| FCP | < 1.5s | Xs | PASS/FAIL |
| TTI | < 3.5s | Xs | PASS/FAIL |
| Bundle Size | < 500KB | XKB | PASS/FAIL |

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

```bash
# Clear localStorage and test protected routes
localStorage.clear(); location.reload();

# Decode JWT payload
const token = localStorage.getItem('accessToken');
console.log(JSON.parse(atob(token.split('.')[1])));

# Test API with current token
const token = localStorage.getItem('accessToken');
fetch('/partner/auth/me', {
  headers: { 'Authorization': `Bearer ${token}` }
}).then(r => r.json()).then(console.log);

# Test cross-tenant access (should fail)
fetch('/partner/reports/dashboard/OTHER_AFFILIATE_ID', {
  headers: { 'Authorization': `Bearer ${token}` }
}).then(r => console.log(r.status));

# Check for console errors
// Open DevTools Console, filter by Errors

# Network analysis
// DevTools > Network > Filter: XHR/Fetch
// Check for failed requests, response times

# Lighthouse audit
// DevTools > Lighthouse > Run on /dashboard
```

---

*Document Version: 1.0*
*Created: December 2025*
*For: NexusGames Affiliator Portal Pre-Production Testing*
