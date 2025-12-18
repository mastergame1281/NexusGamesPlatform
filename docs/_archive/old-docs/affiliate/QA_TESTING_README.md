# Affiliate Portal - Commissions Page QA Testing Guide

## Overview

This directory contains comprehensive QA test suites for testing the Affiliate Portal commissions page at `https://affiliate.mmmbet.xyz/commissions`.

The test suite includes both **automated tests** (using Playwright) and **manual test checklists** to ensure complete coverage of all features.

---

## Quick Start

### Prerequisites
- Node.js 18+ installed
- npm or yarn
- Internet connection
- Valid test credentials (see below)

### Run Tests (Windows)
```bash
cd G:\nexdev\NexusGamesPlatform\scripts
run-qa-tests.bat
```

### Run Tests (Linux/Mac)
```bash
cd /path/to/NexusGamesPlatform/scripts
chmod +x run-qa-tests.sh
./run-qa-tests.sh
```

---

## Test Files

### Automated Test Suite
| File | Description |
|------|-------------|
| `qa-commissions-page.spec.ts` | Playwright test specification with all test cases |
| `playwright.config.ts` | Playwright configuration (browsers, timeouts, reports) |
| `package-qa.json` | NPM dependencies for test execution |
| `run-qa-tests.sh` | Bash script for automated test execution (Linux/Mac) |
| `run-qa-tests.bat` | Batch script for automated test execution (Windows) |

### Documentation & Results
| File | Description |
|------|-------------|
| `QA_COMMISSIONS_PAGE_TEST_RESULTS.md` | Detailed test results and manual testing checklist |
| `QA_TESTING_README.md` | This file - complete testing guide |

---

## Test Credentials

The tests use the following test account (created in partner-matrix database):

```
Email:     e2e-test@nexusgames.xyz
Password:  E2eTestPass123
Tenant:    sports-bet-365
Affiliate: E2E49-BI6
```

**Note:** This account must exist in the database before running tests. See `TEST_AFFILIATE_ACCOUNT_SETUP.md` for account setup details.

---

## Test Coverage

### 1. Page Load Performance ⚡
- Measure page load time (target: < 3 seconds)
- First Contentful Paint (FCP)
- Largest Contentful Paint (LCP)
- Time to Interactive (TTI)
- DOM Content Loaded
- Resource loading metrics

### 2. Commissions List Display 📊
- Table/list renders correctly
- All columns visible and labeled
- Data rows present
- No undefined/null values
- Proper data alignment

### 3. Data Validation ✓
- No "undefined" or "null" text
- Valid date formats
- Proper currency formatting
- Status badges visible
- Masked player IDs

### 4. Pagination Controls ⏮️⏭️
- Pagination visible when needed (data > 10 items)
- Next/Previous buttons work
- Page numbers update correctly
- Data refreshes on page change
- No errors during navigation

### 5. Filter Functionality 🔍
- Status filter (Pending, Approved, Paid, etc.)
- Date range filter
- Commission type filter
- Multiple filters can be combined
- Clear filters button works
- Filter results accurate

### 6. Search Functionality 🔎
- Search input visible
- Search by player ID
- Search by amount
- Search by status
- Results update correctly
- Clear search works

### 7. Column Sorting ⬆️⬇️
- Sortable columns identified
- Click to sort ascending
- Click again to sort descending
- Sort indicators visible
- Data sorts correctly

### 8. Export Functionality 📥
- Export button present
- CSV export works
- Excel export works
- Downloaded file is valid
- File contains correct data

### 9. Console Errors 🐛
- No JavaScript errors
- No network errors
- No 404/500 errors
- No CORS errors
- No authentication errors

### 10. Performance Metrics 📈
- Collect all performance data
- Network request count
- Resource sizes
- Rendering times

---

## Running Tests

### Method 1: Automated Script (Recommended)

#### Windows
```bash
# Basic run
run-qa-tests.bat

# With browser visible
run-qa-tests.bat headed

# Debug mode
run-qa-tests.bat debug

# Show report after tests
run-qa-tests.bat report
```

#### Linux/Mac
```bash
# Basic run
./run-qa-tests.sh

# With browser visible
./run-qa-tests.sh --headed

# Debug mode
./run-qa-tests.sh --debug

# Show report after tests
./run-qa-tests.sh --report
```

### Method 2: Manual Playwright Commands

```bash
# Install dependencies first
npm install --no-save @playwright/test @types/node typescript

# Install browser
npx playwright install chromium

# Run tests
npx playwright test qa-commissions-page.spec.ts

# Run with UI visible
npx playwright test qa-commissions-page.spec.ts --headed

# Run in debug mode (step through tests)
npx playwright test qa-commissions-page.spec.ts --debug

# View test report
npx playwright show-report
```

---

## Test Outputs

### Console Output
The test will print results to the console in real-time:
```
========================================
COMMISSIONS PAGE - QA TEST RESULTS
========================================

Page Load Time: 1842ms
Target: < 3000ms
Status: ✓ PASS

Feature Test Results:
----------------------------------------
✓ Authentication: PASS
  Details: Successfully logged in with test credentials
✓ Page Navigation & Load Time: PASS
  Details: Loaded in 1842ms (target: < 3000ms)
✓ Commissions List Display: PASS
  Details: Found 15 commission records. Headers: Date, Player, Amount, Status
...
```

### HTML Report
- Location: `playwright-report/index.html`
- View with: `npx playwright show-report`
- Includes: Screenshots, videos, traces, timeline

### JSON Results
- Location: `test-results.json`
- Format: Machine-readable JSON
- Use for: CI/CD integration, automated reporting

### Screenshots
- Location: `test-results/`
- Captured on: Failures, important steps
- Format: PNG images

---

## Manual Testing

For features not covered by automation, use the manual checklist:

1. Open `QA_COMMISSIONS_PAGE_TEST_RESULTS.md`
2. Follow each test case step-by-step
3. Mark results as ✓ PASS or ✗ FAIL
4. Document any issues found
5. Take screenshots of failures
6. Fill in the sign-off section

### Manual Test Areas
- Responsive design (mobile, tablet, desktop)
- Accessibility (keyboard navigation, screen readers)
- Browser compatibility (Chrome, Firefox, Safari, Edge)
- Edge cases (empty state, single item, large datasets)
- Network error handling

---

## Troubleshooting

### Test Account Login Fails
**Problem:** Authentication fails with invalid credentials

**Solution:**
1. Verify test account exists in database
2. Check password hasn't been changed
3. Run account creation script:
   ```bash
   cd ../agents/partner-matrix
   node create-test-affiliate.js
   ```

### Page Not Found (404)
**Problem:** https://affiliate.mmmbet.xyz/commissions returns 404

**Solution:**
1. Check if affiliate portal frontend is deployed
2. Verify URL is correct
3. Check if frontend routes are configured
4. Contact DevOps team

### CORS Errors
**Problem:** CORS errors in browser console

**Solution:**
1. Verify Kong CORS plugin is configured
2. Check `KONG_CORS_FIX.md` for setup instructions
3. Ensure affiliate.mmmbet.xyz is in allowed origins

### Tests Timeout
**Problem:** Tests timeout waiting for elements

**Solution:**
1. Increase timeout in `playwright.config.ts`
2. Check if page is loading slowly
3. Run with `--headed` to see what's happening
4. Check network speed

### Playwright Not Found
**Problem:** `npx playwright` command not found

**Solution:**
```bash
# Reinstall Playwright
npm install -D @playwright/test
npx playwright install chromium
```

---

## CI/CD Integration

### GitHub Actions Example
```yaml
name: QA Tests - Commissions Page

on:
  push:
    branches: [dev, staging]
  pull_request:
    branches: [dev, staging]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: 18
      - name: Install dependencies
        run: |
          cd scripts
          npm install --no-save @playwright/test
          npx playwright install chromium
      - name: Run tests
        run: |
          cd scripts
          npx playwright test qa-commissions-page.spec.ts
      - name: Upload report
        if: always()
        uses: actions/upload-artifact@v3
        with:
          name: playwright-report
          path: scripts/playwright-report
```

### Azure DevOps Example
```yaml
trigger:
  branches:
    include:
      - dev
      - staging

pool:
  vmImage: 'ubuntu-latest'

steps:
  - task: NodeTool@0
    inputs:
      versionSpec: '18.x'

  - script: |
      cd scripts
      npm install --no-save @playwright/test
      npx playwright install chromium
    displayName: 'Install dependencies'

  - script: |
      cd scripts
      npx playwright test qa-commissions-page.spec.ts
    displayName: 'Run QA tests'

  - task: PublishTestResults@2
    inputs:
      testResultsFormat: 'JUnit'
      testResultsFiles: '**/test-results.xml'
```

---

## Best Practices

### Before Running Tests
1. ✓ Ensure test environment is stable
2. ✓ Verify test account credentials are valid
3. ✓ Check that affiliate portal is accessible
4. ✓ Clear browser cache if needed
5. ✓ Close other browser instances

### During Test Execution
1. ✓ Monitor test progress in console
2. ✓ Watch for unexpected errors
3. ✓ Note any performance issues
4. ✓ Take screenshots of failures
5. ✓ Document edge cases

### After Test Completion
1. ✓ Review HTML report thoroughly
2. ✓ Check all screenshots
3. ✓ Verify performance metrics
4. ✓ Update test results document
5. ✓ Create tickets for failures
6. ✓ Share results with team

---

## Performance Benchmarks

### Target Metrics
| Metric | Target | Good | Needs Improvement |
|--------|--------|------|-------------------|
| Page Load Time | < 3s | < 2s | > 3s |
| FCP | < 1.5s | < 1s | > 2s |
| LCP | < 2.5s | < 2s | > 3s |
| TTI | < 3s | < 2s | > 4s |
| Console Errors | 0 | 0 | > 0 |

---

## Test Data

### Sample Commission Records
The test account should have sample commission data:
- Minimum 5 records for testing
- Mix of statuses: Pending, Approved, Paid
- Various commission types: CPA, Rev Share, Hybrid
- Different date ranges
- Various amounts

### Creating Test Data
If test data is missing:
```bash
# Run data seeding script
cd ../agents/partner-matrix
npm run seed:test-data
```

---

## FAQ

### Q: How long do tests take to run?
**A:** Typically 2-5 minutes depending on network speed and site performance.

### Q: Can I run tests against localhost?
**A:** Yes, update `BASE_URL` in `qa-commissions-page.spec.ts` to `http://localhost:3000` or your local URL.

### Q: Do tests modify real data?
**A:** No, tests only read data. Export and filter operations don't modify database.

### Q: Can I run specific tests only?
**A:** Yes, use `test.only()` in the spec file or run with `--grep` option:
```bash
npx playwright test --grep "pagination"
```

### Q: How do I skip a failing test?
**A:** Use `test.skip()` in the spec file:
```typescript
test.skip('Test name', async () => {
  // Test will be skipped
});
```

---

## Support

### Issues and Bugs
- Create ticket in project management system
- Include test report and screenshots
- Tag with "qa" and "affiliate-portal"

### Questions
- Contact QA team lead
- Check documentation in `/docs` folder
- Review backend API docs

### Test Updates
- Keep test suite updated with new features
- Add new test cases as requirements change
- Update expected values when UI changes

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2025-12-16 | Initial test suite creation |

---

## References

- [Playwright Documentation](https://playwright.dev/)
- [Frontend Developer Prompt](../agents/partner-matrix/FRONTEND_DEVELOPER_PROMPT.md)
- [Test Account Setup](../TEST_AFFILIATE_ACCOUNT_SETUP.md)
- [Kong CORS Configuration](../KONG_CORS_FIX.md)
- [Backend API Documentation](http://localhost:3000/api/docs)

---

**Happy Testing!** 🎯
