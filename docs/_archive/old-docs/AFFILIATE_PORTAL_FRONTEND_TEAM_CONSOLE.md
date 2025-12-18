# AFFILIATE PORTAL FRONTEND TEAM TESTING CONSOLE
**Team:** Affiliate Portal Frontend Engineers (1-2 engineers)
**Duration:** Weeks 1-2 (Tasks 10.1-10.2)
**Portal URL:** https://affiliate.staging.nexusgames.xyz
**Testing Tools:** Chrome DevTools MCP, Playwright, TypeScript
**Reference Documents:**
- `COMPREHENSIVE_PLATFORM_OVERVIEW.md` (Section 2.15-2.19: Affiliate Portal)
- `MASTER_TESTING_PLAN.md` (Tasks 10.1-10.2)

---

## YOUR MISSION

Test the **Affiliate Portal** to ensure:
- ✅ Real-time dashboard metrics (earnings, conversions, commissions)
- ✅ Accurate commission calculations and payment tracking
- ✅ Downline tree visualization and player attribution
- ✅ Marketing material library and performance tracking
- ✅ Report generation and data export (CSV/PDF)
- ✅ Mobile responsiveness and performance
- ✅ Real-time data synchronization with backend

---

## TESTING STACK

**Tools:**
- **Chrome DevTools MCP** - Browser automation, network monitoring, performance metrics
- **Playwright** - E2E test framework for multi-browser/device testing
- **TypeScript** - Test code language
- **Chart.js/D3.js Testing** - Verify chart rendering and data accuracy

**Advantages:**
- Real browser environment for accurate UI testing
- Full network request/response inspection
- Performance metrics (Core Web Vitals, page load times)
- Mobile device emulation (iOS, Android)
- LocalStorage inspection for user preferences
- Real-time data update verification
- PDF/CSV export validation
- Chart data validation

---

## TASK 10.1: Affiliate Portal - Dashboard & Metrics

**Subagent Dispatch Prompt:**
```
You are implementing E2E tests for Task 10.1: Affiliate Portal Dashboard & Metrics

CONTEXT:
- Portal: https://affiliate.staging.nexusgames.xyz
- Reference: MASTER_TESTING_PLAN.md (Task 10.1) + COMPREHENSIVE_PLATFORM_OVERVIEW.md (Section 2.15-2.17)
- Test Framework: Playwright + TypeScript
- Test Browser: Chrome via Chrome DevTools MCP

YOUR TASKS:
1. Create test file: tests/e2e/affiliate-portal-dashboard.test.ts
2. Implement 12 test cases for affiliate dashboard:
   a) Load affiliate dashboard (<3 seconds)
   b) Display total lifetime earnings (verify against backend)
   c) Display pending commissions (awaiting processing)
   d) Display paid commissions (completed payments)
   e) Display conversion metrics (clicks, registrations, deposits)
   f) Display affiliate unique code (with copy button functionality)
   g) Generate tracking link (with copy button and preview)
   h) Real-time metric updates (verify updates within 10 seconds)
   i) Chart rendering - earnings trend (daily/weekly/monthly)
   j) Time period selection (today, last 7 days, last 30 days, custom)
   k) Export dashboard data (CSV format with complete data)
   l) Mobile responsiveness verification (layout, touch interactions)

3. Verify success criteria:
   - All 12 test cases pass
   - Dashboard load time <3 seconds (confirmed via Chrome DevTools)
   - Metrics accuracy 100% (cross-verify with backend API)
   - Real-time updates within 10 seconds (monitored via network tab)
   - Export generates valid CSV file
   - Mobile layout responsive and usable on iPhone/Android
   - No console errors or deprecation warnings
   - Performance: First Contentful Paint <1.5s, Largest Contentful Paint <3s

4. Test data requirements:
   - Multiple test affiliates with varying commission levels
   - Test players under different affiliate codes
   - Real deposit transactions to track conversion metrics
   - Historical data for trend chart verification

5. Dashboard accuracy specifics:
   - Cross-verify metrics against Partner Matrix API
   - Check commission calculation (verify percentage rules)
   - Monitor real-time updates via WebSocket/polling
   - Validate export data completeness
   - Test chart rendering accuracy

6. Browser automation specifics:
   - Use Chrome DevTools MCP for performance monitoring
   - Verify network requests (API calls) for metrics
   - Monitor chart rendering and data accuracy
   - Test PDF export generation (if available)
   - Capture Core Web Vitals metrics
   - Test mobile viewport rendering

CODE STRUCTURE:
- Implement page object models for dashboard components
- Create helper functions for metric verification against API
- Use data-testid attributes for dashboard elements
- Implement wait logic for real-time updates (max 10 attempts, 1s between)
- Create helper for mobile device emulation (iPhone 12, Pixel 5)

VERIFICATION:
- Run tests in headless and headed mode
- Test on desktop (1920x1080) and mobile (375x667)
- Verify no console errors/warnings
- Capture Core Web Vitals (LCP, FID, CLS)
- Generate dashboard performance report
- Take screenshots on test failures

DELIVERABLE:
- Complete test file with all 12 test cases passing
- Dashboard load time report with Core Web Vitals
- Metrics accuracy verification report
- Mobile responsiveness confirmation
- Code review ready (clean, documented code)
```

**Success Criteria:**
- ✅ All 12 test cases pass (100% pass rate)
- ✅ Dashboard loads in <3 seconds
- ✅ Metrics accuracy 100% (cross-verified with backend)
- ✅ Real-time updates within 10 seconds
- ✅ Export generates valid CSV file
- ✅ Mobile responsive and usable
- ✅ Performance: LCP <3s, no console errors

**Test File Location:** `tests/e2e/affiliate-portal-dashboard.test.ts`

---

## TASK 10.2: Affiliate Portal - Network & Reporting

**Subagent Dispatch Prompt:**
```
You are implementing E2E tests for Task 10.2: Affiliate Portal Network & Reporting

CONTEXT:
- Portal: https://affiliate.staging.nexusgames.xyz
- Reference: MASTER_TESTING_PLAN.md (Task 10.2) + COMPREHENSIVE_PLATFORM_OVERVIEW.md (Section 2.17-2.19)
- Test Framework: Playwright + TypeScript
- Data Source: Partner Matrix service for downline and commission data

YOUR TASKS:
1. Create test file: tests/e2e/affiliate-portal-reporting.test.ts
2. Implement 12 test cases for network management and reporting:
   a) View downline tree (hierarchical visualization)
   b) Expand/collapse downline tree nodes
   c) View downline player list (flat table view)
   d) View downline commissions (aggregated by level)
   e) Filter by time period (weekly/monthly/custom date range)
   f) Commission history with detailed breakdown (level 1, 2, 3)
   g) Player attribution display (which referral source)
   h) Marketing material library (banners, landing pages)
   i) Banner preview and download functionality
   j) Performance reports (daily/weekly/monthly aggregation)
   k) Compare periods (week-over-week, month-over-month growth %)
   l) Export reports (CSV, PDF formats with complete data)

3. Verify success criteria:
   - All 12 test cases pass
   - Downline tree renders correctly (<2s)
   - Commission history 100% accurate
   - Report generation <10 seconds
   - Export file contains complete, accurate data
   - Period comparison calculations correct (% growth)
   - Marketing materials accessible and preview loads <2s
   - Tree visualization handles 100+ nodes smoothly

4. Test data requirements:
   - Affiliate network with multiple levels (3+ tiers deep)
   - Players with varying commission structures (1%, 3%, 5%)
   - Historical transaction data for 3+ months
   - Multiple marketing materials in library

5. Network/commission specifics:
   - Verify commission calculation accuracy (multi-tier)
   - Check player attribution to correct referral source
   - Monitor real-time commission updates
   - Validate historical data consistency
   - Test commission payment status tracking

6. Report/export specifics:
   - Verify CSV format and data completeness
   - Check PDF generation if supported
   - Validate calculation accuracy in reports
   - Test large dataset export (1000+ rows)
   - Verify period comparison math

7. Browser automation specifics:
   - Use Chrome DevTools MCP for network monitoring
   - Verify API calls for downline data
   - Monitor tree rendering performance (virtual scrolling)
   - Capture report generation requests
   - Test file download and content verification
   - Monitor memory usage for large datasets

CODE STRUCTURE:
- Implement page object models for network and reporting pages
- Create helper functions for tree navigation (expand/collapse)
- Create helper for commission accuracy verification against API
- Use data-testid attributes for tree nodes and table rows
- Implement wait logic for tree rendering (max 5 attempts, 1s between)
- Create helper for CSV/PDF file verification

VERIFICATION:
- Run tests in headless and headed mode
- Test tree with varying depths (2-tier, 5-tier networks)
- Verify commission calculations comprehensively
- Test large dataset handling (1000+ affiliates)
- Capture export file validation
- Monitor tree navigation performance
- Generate network/reporting verification report

DELIVERABLE:
- Complete test file with all 12 test cases passing
- Network tree rendering verification report
- Commission calculation accuracy confirmation
- Report generation and export validation report
- Code review ready (clean, documented code)
```

**Success Criteria:**
- ✅ All 12 test cases pass (100% pass rate)
- ✅ Downline tree renders correctly (<2s)
- ✅ Commission history 100% accurate
- ✅ Report generation <10 seconds
- ✅ Export contains complete, accurate data
- ✅ Period comparison calculations correct
- ✅ Marketing materials accessible
- ✅ Handles large datasets (100+ nodes) smoothly

**Test File Location:** `tests/e2e/affiliate-portal-reporting.test.ts`

---

## EXECUTION WORKFLOW

### Phase Breakdown (Weeks 1-2)

**Week 1:**
- Days 1-2: Setup Playwright environment + Chrome DevTools MCP integration
- Days 3-5: Implement Task 10.1 (Dashboard & Metrics)
- Code review checkpoint

**Week 2:**
- Days 1-3: Implement Task 10.2 (Network & Reporting)
- Days 4-5: Integration testing + bug fixes
- Final code review and sign-off

### Parallel Testing (Week 2+)
- Once Affiliate Portal tests are complete, pair with Admin Portal and Player Portal teams for cross-portal integration testing (Task 11)
- Coordinate with Backend team on Partner Matrix API contract verification
- Participate in full-system integration testing

---

## TESTING TOOLS & RESOURCES

**Chrome DevTools MCP Setup:**
```typescript
import { chromium } from 'playwright';

const browser = await chromium.connect({
  wsEndpoint: 'ws://localhost:3000' // Chrome DevTools Protocol endpoint
});

const page = await browser.newPage();
await page.goto('https://affiliate.staging.nexusgames.xyz');

// Performance monitoring
const metrics = await page.evaluate(() => {
  const paint = performance.getEntriesByType('paint');
  const navigation = performance.getEntriesByType('navigation')[0];
  return {
    fcp: paint.find(p => p.name === 'first-contentful-paint')?.startTime,
    lcp: navigation.loadEventEnd - navigation.loadEventStart
  };
});

// Network monitoring
page.on('response', response => {
  if (response.url().includes('/api/')) {
    console.log(`${response.request().method()} ${response.url()} - ${response.status()}`);
  }
});
```

**Mobile Device Emulation:**
```typescript
// iPhone 12
const iphone = {
  viewport: { width: 390, height: 844 },
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X)...',
  deviceScaleFactor: 3
};

// Android Pixel 5
const pixel = {
  viewport: { width: 393, height: 851 },
  userAgent: 'Mozilla/5.0 (Linux; Android 12; Pixel 5)...',
  deviceScaleFactor: 2
};

const mobileContext = await browser.createContext({ ...iphone });
const page = await mobileContext.newPage();
```

**Tree Visualization Testing:**
```typescript
// Verify tree node rendering
const treeNodes = await page.$$('[data-testid="tree-node"]');
expect(treeNodes.length).toBeGreaterThan(0);

// Verify tree expansion
await page.click('[data-testid="tree-expand-level-1"]');
await page.waitForSelector('[data-testid="tree-node-level-2"]');

// Verify commission data display
const commission = await page.$eval(
  '[data-testid="commission-amount"]',
  el => parseFloat(el.textContent)
);
expect(commission).toBeGreaterThan(0);
```

**CSV Export Validation:**
```typescript
import * as csv from 'csv-parse/sync';
import * as fs from 'fs';

// Wait for download
const downloadPath = await page.context().waitForEvent('download');
const filePath = await downloadPath.path();

// Verify CSV content
const content = fs.readFileSync(filePath, 'utf8');
const records = csv.parse(content, { columns: true });
expect(records.length).toBeGreaterThan(0);
expect(records[0]).toHaveProperty('commission');
expect(records[0]).toHaveProperty('date');
```

**Period Comparison Math:**
```typescript
function calculateGrowth(current: number, previous: number): number {
  if (previous === 0) return 100; // undefined growth if previous was 0
  return ((current - previous) / previous) * 100;
}

// Verify growth calculation
const growth = await page.$eval(
  '[data-testid="growth-percentage"]',
  el => parseFloat(el.textContent.replace('%', ''))
);
const expected = calculateGrowth(currentMetrics.earnings, previousMetrics.earnings);
expect(growth).toBeCloseTo(expected, 1);
```

---

## COMMUNICATION & SUPPORT

**Daily Standup:** 10:00 AM UTC (Slack: #affiliate-portal-testing)
**Code Review:** Pull requests to `dev` branch with `[AFFILIATE-PORTAL]` prefix
**Issues/Blockers:** Create GitHub issues with label `affiliate-portal-frontend`
**Reference Docs:** `/docs/COMPREHENSIVE_PLATFORM_OVERVIEW.md` (Section 2.15-2.19)
**Backend API Docs:** `/docs/BACKEND_TEAM_CONSOLE.md` (Partner Matrix service)

---

## SUCCESS METRICS

| Metric | Target | Verification |
|--------|--------|---------------|
| Test Pass Rate | 100% | GitHub Actions CI/CD |
| Code Coverage | >80% | Coverage report |
| Dashboard Load Time | <3s | Chrome DevTools |
| Report Generation | <10s | Test metrics |
| Data Export Accuracy | 100% | CSV/PDF validation |
| Commission Accuracy | 100% | Backend API cross-check |
| Mobile Responsiveness | 100% | Multi-device testing |
| Tree Rendering (100+ nodes) | <2s | Performance monitoring |

---

## DATA VERIFICATION CHECKLIST

Before marking tests as complete, verify:

- [ ] Dashboard metrics match backend Partner Matrix data (within 1 decimal place)
- [ ] Commission calculations verified for multi-tier structure
- [ ] Downline tree renders all nodes without data loss
- [ ] Export files contain complete data (no truncation)
- [ ] Period comparison calculations mathematically correct
- [ ] Real-time updates occur within 10-second window
- [ ] Mobile responsive on both iOS and Android
- [ ] No console errors or warnings in any browser
- [ ] Performance metrics meet targets (LCP, FID, CLS)

---

## NEXT STEPS

1. **Setup Phase (Days 1-2):**
   - Clone repository and install dependencies
   - Configure Playwright for Chrome DevTools MCP
   - Setup test affiliate accounts with varying commission structures
   - Configure Partner Matrix API test credentials

2. **Task 10.1 (Days 3-5):**
   - Dispatch subagent for dashboard & metrics tests
   - Monitor implementation
   - Code review when complete
   - Deploy tests to CI/CD

3. **Task 10.2 (Week 2):**
   - Dispatch subagent for network & reporting tests
   - Parallel verification of Task 10.1 tests

4. **Integration Testing (Week 2, Days 4-5):**
   - End-to-end affiliate workflow testing
   - Cross-portal security verification (Task 11)
   - Pair with Admin Portal and Player Portal teams

5. **Sign-Off (Week 2, End):**
   - Final code review and merge to dev
   - Test execution report
   - Performance metrics report
   - Ready for production staging deployment

---

## KEY DEPENDENCIES

**Affiliate Portal depends on:**
- Partner Matrix service (downline, commissions)
- Auth Service (affiliate authentication)
- Player Portal integration (player tracking)
- Admin Portal (affiliate management)

**Blocked by:**
- Completion of Backend Task 8 (Affiliate Service) before starting Task 10.1

---

Good luck! Your affiliate portal testing is critical for partner satisfaction and platform revenue tracking.
