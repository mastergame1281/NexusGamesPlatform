# ADMIN PORTAL FRONTEND TEAM TESTING CONSOLE
**Team:** Admin Portal Frontend Engineers (1-2 engineers)
**Duration:** Weeks 1-2 (Tasks 8.1-8.4)
**Portal URL:** https://admin.staging.nexusgames.xyz (Super Admin), https://{tenant}.admin.staging.nexusgames.xyz (Tenant Admin)
**Testing Tools:** Chrome DevTools MCP, Playwright, TypeScript
**Reference Documents:**
- `COMPREHENSIVE_PLATFORM_OVERVIEW.md` (Section 2.2-2.9: Admin Portal)
- `MASTER_TESTING_PLAN.md` (Tasks 8.1-8.4)

---

## YOUR MISSION

Test the **Admin Portal (White Label Engine)** to ensure:
- ✅ Super admin and tenant admin authentication works
- ✅ Multi-tenant context switching (super admin only)
- ✅ Tenant CRUD operations (create, read, update, delete)
- ✅ Theme customization (colors, logos, typography)
- ✅ API key management (generate, rotate, track usage)
- ✅ Webhook configuration and testing
- ✅ Feature flags and settings management
- ✅ Cross-tenant isolation and security

---

## TESTING STACK

**Tools:**
- **Chrome DevTools MCP** - Browser automation, DOM inspection, network monitoring
- **Playwright** - E2E test framework
- **TypeScript** - Test code language
- **Chrome/Chromium** - Test browser via CDP

**Advantages:**
- Full DOM inspection and manipulation during tests
- Network request/response monitoring
- Performance metrics (page load times, Core Web Vitals)
- Browser console access for debugging
- Local storage/session storage inspection
- Screenshots and video recording on failures
- Accessibility testing

---

## TASK 8.1: Admin Portal - Authentication & Multi-Tenancy

**Subagent Dispatch Prompt:**
```
You are implementing E2E tests for Task 8.1: Admin Portal Authentication & Multi-Tenancy

Portal: Admin Portal (White Label Engine)
URL: https://admin.staging.nexusgames.xyz

Reference:
- docs/COMPREHENSIVE_PLATFORM_OVERVIEW.md (Sections 2.1, 2.4, 2.8)
- docs/MASTER_TESTING_PLAN.md (Task 8.1)

TEST CASES (11 total):
1. Super admin login (admin.staging.nexusgames.xyz)
2. Tenant admin login (sports-bet.admin.staging.nexusgames.xyz)
3. Admin JWT validation and payload verification
4. Token refresh flow (when token expires)
5. Logout and token clearing from localStorage
6. Super admin tenant switching via dropdown UI
7. Tenant admin context locked to their tenant (cannot switch)
8. Subdomain-based auto-tenant-detection
9. Cross-tenant access prevention (security test)
10. Session persistence on page refresh
11. Token expiration and re-login prompt

SUCCESS CRITERIA:
- ✅ All 11 tests passing
- ✅ Zero cross-tenant access
- ✅ Super admin can switch tenants seamlessly
- ✅ Tenant admin cannot switch contexts
- ✅ Session state preserved correctly

WORK REQUIRED:
1. Setup test users:
   - Super admin: superadmin@nexusgames.com / test123
   - Tenant admin (sports-bet): admin@sports-bet.com / test123
   - Tenant admin (casino-royale): admin@casino-royale.com / test123

2. Write Playwright tests with Chrome DevTools MCP:
   - Navigate to portal URLs
   - Inspect localStorage for tokens
   - Verify JWT payload
   - Check subdomain detection
   - Monitor network requests (Authorization headers)

3. Test flows:
   - Login → verify token stored → refresh → logout
   - Switch tenant context (super admin only)
   - Attempt cross-tenant access (should fail)
   - Page refresh → verify session restored

4. Performance checks:
   - Login should complete <2 seconds
   - Token refresh should be <1 second
   - Page load after login should be <3 seconds

5. Security checks:
   - No sensitive data in console
   - No token in localStorage with accessible name
   - HTTPS enforced
   - CORS headers correct

Report: Test results, any authentication issues, security findings, performance metrics
```

**Test File:** `tests/e2e/admin-portal-auth.test.ts`

---

## TASK 8.2: Admin Portal - Tenant Management

**Subagent Dispatch Prompt:**
```
You are implementing E2E tests for Task 8.2: Admin Portal - Tenant Management

TEST CASES (10 total):
1. List tenants with pagination
2. Create new tenant (form validation, database verification)
3. Update tenant name
4. Update tenant slug
5. Update tenant configuration
6. Change tenant status (ACTIVE → SUSPENDED → ACTIVE)
7. Delete tenant (soft delete verification)
8. View tenant details (all properties displayed)
9. Edit resource limits
10. Bulk operations (if supported)

SUCCESS CRITERIA:
- ✅ All 10 tests passing
- ✅ Tenant creation <5 seconds
- ✅ Updates reflect in UI immediately
- ✅ Status changes reflected in real-time
- ✅ No data loss on update/delete
- ✅ Pagination works correctly (50 items per page)

WORK REQUIRED:
1. Test create tenant flow:
   - Fill form (name, slug, owner email)
   - Validate form errors (invalid slug format)
   - Submit and verify database entry
   - Check list updates automatically

2. Test update tenant:
   - Edit tenant name
   - Update resource limits
   - Change status
   - Verify changes persist on reload

3. Test delete tenant:
   - Soft delete (verify in database)
   - Cannot access deleted tenant
   - Appears grayed out in list
   - Can restore (if undo available)

4. Test pagination:
   - Load >50 tenants
   - Click next page
   - Verify correct 50 shown
   - Jump to page number

5. Performance:
   - List load <3 seconds
   - Form submission <2 seconds
   - Database update <1 second

Report: Test results, any CRUD issues, form validation problems, performance metrics
```

**Test File:** `tests/e2e/admin-portal-tenants.test.ts`

---

## TASK 8.3: Admin Portal - Theme & Branding

**Subagent Dispatch Prompt:**
```
You are implementing E2E tests for Task 8.3: Admin Portal - Theme Customization

TEST CASES (11 total):
1. Load theme editor
2. Change primary color
3. Change secondary color
4. Upload logo image
5. Upload favicon
6. Update typography (font family, sizes)
7. Add custom CSS
8. Preview theme changes (real-time)
9. Save theme configuration
10. Rollback to default theme
11. Verify theme applied across portal

SUCCESS CRITERIA:
- ✅ All 11 tests passing
- ✅ Color changes visible in preview immediately
- ✅ Logo/favicon upload succeeds
- ✅ Custom CSS properly scoped (no conflicts)
- ✅ Preview accurately reflects changes
- ✅ Theme persists after save and reload
- ✅ No CSS injection vulnerabilities

WORK REQUIRED:
1. Test color changes:
   - Click color picker
   - Select new color
   - See preview update immediately
   - Save and reload → color persists

2. Test image uploads:
   - Upload logo (test: 500x500 PNG)
   - Upload favicon (test: 32x32 ICO)
   - Verify displayed correctly
   - Check file size limits

3. Test typography:
   - Change font family dropdown
   - Adjust font sizes (header, body, button)
   - Preview updates in real-time
   - Save and verify CSS updated

4. Test custom CSS:
   - Enter custom CSS in editor
   - Preview shows styled elements
   - No CSS injection possible
   - Scoped to admin portal only

5. Test theme persistence:
   - Make changes
   - Click Save
   - Reload page
   - Verify all changes still there

6. Performance:
   - Color picker open <500ms
   - Image upload <3 seconds
   - Preview update <1 second

Report: Test results, design issues, CSS conflicts, persistence problems
```

**Test File:** `tests/e2e/admin-portal-theme.test.ts`

---

## TASK 8.4: Admin Portal - API Keys & Webhooks

**Subagent Dispatch Prompt:**
```
You are implementing E2E tests for Task 8.4: Admin Portal - API Keys & Webhooks

TEST CASES (12 total):
1. Generate API key
2. Display API key (show/hide toggle)
3. Copy API key to clipboard
4. List API keys with usage stats
5. Update API key permissions
6. Rotate API key (generate new, invalidate old)
7. Delete API key
8. Track API key usage (requests count, latency)
9. Configure webhook (URL, event types)
10. Test webhook (send test event)
11. View webhook logs (delivery attempts)
12. Delete webhook

SUCCESS CRITERIA:
- ✅ All 12 tests passing
- ✅ API key generation instant
- ✅ Usage stats accurate (updated within 1 minute)
- ✅ Webhook delivery <5 second latency
- ✅ Webhook logs retain 30 days of history
- ✅ Test webhook delivers event successfully
- ✅ Key rotation doesn't break active clients

WORK REQUIRED:
1. Test API key generation:
   - Click "Generate New Key"
   - Verify key format (alphanumeric, 32+ chars)
   - Key appears in list
   - Can copy to clipboard

2. Test API key usage:
   - Make API calls with key
   - Header: X-API-Key: {key}
   - Usage stats update within 1 minute
   - Shows: requests count, avg latency, error count
   - Usage graph renders correctly

3. Test key rotation:
   - Generate new key while old one active
   - Old key still works for 24 hours (grace period)
   - New key immediately active
   - After 24h, old key stops working
   - Clients can update to new key

4. Test webhook configuration:
   - Enter webhook URL
   - Select event types (bonus.claimed, transaction.success, etc.)
   - Save webhook
   - Webhook appears in list

5. Test webhook delivery:
   - Click "Send Test Event"
   - Event sent to webhook URL (mock server)
   - Webhook logs show delivery attempt
   - Response code captured
   - Timestamp recorded

6. Test webhook logs:
   - View delivery attempts
   - Filter by status (success, failed, timeout)
   - See request/response details
   - Logs retained for 30 days

Report: Test results, any API key issues, webhook delivery problems, usage tracking accuracy
```

**Test File:** `tests/e2e/admin-portal-api-keys.test.ts`

---

## TESTING WORKFLOW

**Step 1: Setup**
```bash
# Install dependencies
npm install

# Start Chrome DevTools MCP
# (runs automatically when launching Playwright)

# Open admin portal in browser (for manual testing)
https://admin.staging.nexusgames.xyz
```

**Step 2: Run Tests**
```bash
# Run all admin portal tests
npm run test:admin-portal

# Run specific test
npm run test -- admin-portal-auth.test.ts

# Run with Chrome DevTools debugging
HEADLESS=false npm run test:admin-portal
```

**Step 3: Chrome DevTools MCP Features**
```typescript
// In your Playwright tests:

// 1. Inspect network requests
const responses = await page.on('response', response => {
  console.log(response.url(), response.status());
  console.log('Headers:', response.headers());
  console.log('Body:', await response.json());
});

// 2. Check localStorage
const tokens = await page.evaluate(() => localStorage);
console.log('Stored tokens:', tokens);

// 3. Take screenshot on failure
await page.screenshot({ path: 'failure.png' });

// 4. Record video (automatic for failures)
// (configured in playwright.config.ts)

// 5. Check console messages
page.on('console', msg => console.log('Browser console:', msg.text()));

// 6. Measure performance
const metrics = await page.metrics();
console.log('Page load time:', metrics.PageLoadTime);
```

**Step 4: Generate Reports**
```bash
# Generate HTML test report
npm run test:admin-portal -- --reporter=html

# View report
open playwright-report/index.html
```

---

## CHROME DEVTOOLS MCP COMMANDS

**Debugging Tests:**
```bash
# Run with visible browser (not headless)
HEADLESS=false npm run test:admin-portal

# Run with CDP debugging
npm run test:admin-portal -- --debug

# Slow down test execution (helpful for watching)
npm run test:admin-portal -- --headed --slow-mo=1000
```

**Performance Monitoring:**
```typescript
// Measure page load time
const startTime = Date.now();
await page.goto('https://admin.staging.nexusgames.xyz');
const loadTime = Date.now() - startTime;
console.log(`Page loaded in ${loadTime}ms`);

// Measure specific action
const startTime = Date.now();
await page.click('button[name="login"]');
const actionTime = Date.now() - startTime;
console.log(`Login action took ${actionTime}ms`);
```

---

## SUCCESS CHECKLIST

- [ ] Task 8.1: Auth & Multi-Tenancy - 11 tests passing
- [ ] Task 8.2: Tenant Management - 10 tests passing
- [ ] Task 8.3: Theme Customization - 11 tests passing
- [ ] Task 8.4: API Keys & Webhooks - 12 tests passing
- [ ] All tests run successfully with Chrome DevTools MCP
- [ ] No console errors during tests
- [ ] All performance targets met (<3s page load)
- [ ] Cross-tenant access properly blocked
- [ ] Theme changes persist after reload
- [ ] API keys and webhooks function correctly

**Total:** 44 test cases passing

---

## KNOWN ISSUES TO WATCH FOR

1. **Email Verification** - Some flows may require verified email (check settings)
2. **CORS Issues** - May occur with webhook testing (check Kong configuration)
3. **Image Upload** - File size limits vary by tenant tier
4. **Custom CSS** - Sanitization may strip some CSS rules

---

## QUICK LINKS

- **Admin Portal:** https://admin.staging.nexusgames.xyz
- **Reference:** docs/COMPREHENSIVE_PLATFORM_OVERVIEW.md (Section 2)
- **Master Plan:** docs/MASTER_TESTING_PLAN.md (Tasks 8.1-8.4)
- **Staging API:** Kong gateway (https://api.staging.nexusgames.xyz)

---

**Ready to begin? Dispatch first subagent for Task 8.1 (Admin Portal Auth Testing with Chrome DevTools MCP)**
