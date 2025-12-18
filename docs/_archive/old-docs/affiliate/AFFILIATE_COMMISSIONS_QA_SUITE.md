# Affiliate Portal Commissions Page - QA Test Suite

**Status:** ✅ Ready for Execution
**Created:** 2025-12-16
**Location:** `G:\nexdev\NexusGamesPlatform\scripts\`
**Test URL:** https://affiliate.mmmbet.xyz/commissions

---

## Overview

A comprehensive QA test suite has been created for testing the Affiliate Portal commissions page. The suite includes both automated E2E tests using Playwright and detailed manual testing checklists.

---

## What Has Been Created

### 1. Automated Test Suite (Playwright)

#### Main Test Specification
**File:** `scripts/qa-commissions-page.spec.ts`
- Complete E2E test suite with 9 test cases
- Automated login and authentication
- Page load performance measurement
- Data validation and display testing
- Interactive feature testing (pagination, filters, sorting, search)
- Export functionality testing
- Console error detection
- Performance metrics collection
- Detailed test result reporting

#### Test Configuration
**File:** `scripts/playwright.config.ts`
- Configured for Chromium browser
- 60-second timeout per test
- HTML, JSON, and list reporters
- Screenshot on failure
- Video recording on failure
- Trace collection on retry

#### Dependencies
**File:** `scripts/package-qa.json`
- @playwright/test (latest)
- TypeScript support
- NPM scripts for easy execution

---

### 2. Test Execution Scripts

#### Windows Batch Script
**File:** `scripts/run-qa-tests.bat`
- Automated pre-flight checks (Node.js, npm)
- Dependency installation
- Browser installation
- Network connectivity verification
- Test execution with options
- Results reporting
- Color-coded output

**Usage:**
```bash
run-qa-tests.bat              # Run tests
run-qa-tests.bat headed       # Run with browser visible
run-qa-tests.bat debug        # Run in debug mode
run-qa-tests.bat report       # Show report after tests
```

#### Linux/Mac Shell Script
**File:** `scripts/run-qa-tests.sh`
- Same features as Windows script
- Bash-compatible
- Executable permissions set

**Usage:**
```bash
./run-qa-tests.sh              # Run tests
./run-qa-tests.sh --headed     # Run with browser visible
./run-qa-tests.sh --debug      # Run in debug mode
./run-qa-tests.sh --report     # Show report after tests
```

---

### 3. Documentation

#### Complete Testing Guide
**File:** `scripts/QA_TESTING_README.md`
- Quick start instructions
- Detailed test coverage documentation
- Multiple execution methods
- Troubleshooting guide
- CI/CD integration examples
- Best practices
- FAQ section
- Performance benchmarks

#### Test Results Template
**File:** `QA_COMMISSIONS_PAGE_TEST_RESULTS.md`
- Comprehensive manual testing checklist
- 12 detailed test cases
- Expected vs actual results tracking
- Screenshot placeholders
- Performance metrics section
- Browser compatibility matrix
- Known issues tracker
- Sign-off section

---

## Test Coverage

### ✓ Automated Tests (Playwright)

1. **Authentication & Navigation**
   - Login with test credentials
   - Navigate to commissions page
   - Verify successful authentication

2. **Page Load Performance**
   - Measure total page load time (target: < 3s)
   - Verify meets performance targets
   - Collect performance metrics

3. **Commissions List Display**
   - Verify table/list renders
   - Check all columns present
   - Validate data rows visible
   - Count commission records

4. **Data Validation**
   - Check for undefined/null values
   - Verify data formatting
   - Validate currency symbols
   - Check date formatting

5. **Pagination Controls**
   - Detect if pagination needed
   - Test Next button
   - Test Previous button
   - Verify page number updates
   - Confirm data refreshes

6. **Filter Functionality**
   - Test status filter
   - Test date range filter
   - Verify filtered results
   - Test clear filters

7. **Search Functionality**
   - Test search input
   - Enter search terms
   - Verify results filter
   - Test clear search

8. **Column Sorting**
   - Click sortable headers
   - Verify data sorts
   - Check sort indicators
   - Test ascending/descending

9. **Export Functionality**
   - Locate export button
   - Test CSV download
   - Verify file validity
   - Check data accuracy

10. **Console Errors**
    - Monitor browser console
    - Capture JavaScript errors
    - Log network failures
    - Report authentication errors

11. **Performance Metrics**
    - DOM Content Loaded
    - Window Load time
    - First Paint
    - DOM Interactive
    - Resource Load Time

### ✓ Manual Test Cases

12. **Responsive Design**
    - Mobile viewport (320px)
    - Tablet viewport (768px)
    - Desktop viewport (1920px)

13. **Accessibility**
    - Keyboard navigation
    - Screen reader compatibility
    - ARIA labels
    - Color contrast

14. **Browser Compatibility**
    - Chrome (latest)
    - Firefox (latest)
    - Safari (latest)
    - Edge (latest)
    - Mobile browsers

15. **Edge Cases**
    - Empty state (no data)
    - Single record
    - Large dataset (1000+ records)
    - Network errors
    - Session timeout

---

## How to Execute Tests

### Option 1: Quick Run (Recommended for Windows)

```bash
cd G:\nexdev\NexusGamesPlatform\scripts
run-qa-tests.bat
```

### Option 2: Quick Run (Linux/Mac)

```bash
cd /path/to/NexusGamesPlatform/scripts
./run-qa-tests.sh
```

### Option 3: Manual Playwright Execution

```bash
cd G:\nexdev\NexusGamesPlatform\scripts

# Install dependencies (first time only)
npm install --no-save @playwright/test @types/node typescript
npx playwright install chromium

# Run tests
npx playwright test qa-commissions-page.spec.ts

# View report
npx playwright show-report
```

---

## Test Results

### Where Results Are Stored

1. **Console Output**
   - Real-time test execution
   - Pass/fail status for each test
   - Performance metrics
   - Error summary

2. **HTML Report**
   - Location: `scripts/playwright-report/index.html`
   - View: `npx playwright show-report`
   - Includes: Screenshots, videos, traces

3. **JSON Results**
   - Location: `scripts/test-results.json`
   - Machine-readable format
   - For CI/CD integration

4. **Screenshots**
   - Location: `scripts/test-results/`
   - Captured on failures
   - PNG format

---

## Test Credentials

```
URL:       https://affiliate.mmmbet.xyz/commissions
Email:     e2e-test@nexusgames.xyz
Password:  E2eTestPass123
Tenant:    sports-bet-365
Code:      E2E49-BI6
```

**Important:** The test account must exist in the partner-matrix database. See `TEST_AFFILIATE_ACCOUNT_SETUP.md` for account creation.

---

## Prerequisites

### System Requirements
- ✓ Node.js 18+ installed
- ✓ npm or yarn
- ✓ Internet connection
- ✓ 500MB free disk space (for browsers)

### Test Environment Requirements
- ✓ Affiliate portal deployed at https://affiliate.mmmbet.xyz
- ✓ Test account exists in database
- ✓ Backend API accessible
- ✓ Kong CORS properly configured

---

## Expected Test Duration

| Test Type | Duration |
|-----------|----------|
| Automated Tests (headless) | 2-3 minutes |
| Automated Tests (headed) | 3-5 minutes |
| Manual Tests (complete) | 30-45 minutes |
| Total Comprehensive QA | ~1 hour |

---

## Performance Targets

| Metric | Target | Status |
|--------|--------|--------|
| Page Load Time | < 3 seconds | Will be measured |
| First Contentful Paint | < 1.5 seconds | Will be measured |
| Largest Contentful Paint | < 2.5 seconds | Will be measured |
| Time to Interactive | < 3 seconds | Will be measured |
| Console Errors | 0 | Will be verified |

---

## Success Criteria

### Test Suite Passes If:
- ✓ All automated tests pass (9/9)
- ✓ Page loads in < 3 seconds
- ✓ No undefined/null values visible
- ✓ All interactive features work correctly
- ✓ No console errors detected
- ✓ Export functionality works
- ✓ Data displays accurately

### Test Suite Fails If:
- ✗ Any test fails
- ✗ Page load > 3 seconds
- ✗ Critical errors in console
- ✗ Data display issues
- ✗ Interactive features broken

---

## Troubleshooting Common Issues

### Issue: Test account login fails
**Solution:**
```bash
cd agents/partner-matrix
node create-test-affiliate.js
```

### Issue: Playwright not installed
**Solution:**
```bash
npm install -D @playwright/test
npx playwright install chromium
```

### Issue: CORS errors
**Solution:** Check `KONG_CORS_FIX.md` and configure Kong CORS plugin

### Issue: Page not found (404)
**Solution:** Verify affiliate portal is deployed and routes are configured

---

## Next Steps After Test Execution

### 1. Review Results
- Open HTML report: `npx playwright show-report`
- Check `test-results.json` for detailed data
- Review screenshots in `test-results/` folder

### 2. Document Findings
- Update `QA_COMMISSIONS_PAGE_TEST_RESULTS.md`
- Fill in actual results for each test
- Add screenshots of failures
- Note any performance issues

### 3. Report Issues
- Create tickets for failures
- Include test report and screenshots
- Tag with "qa" and "affiliate-portal"
- Assign to development team

### 4. Sign-off
- Complete manual tests
- Fill in sign-off section
- Share report with stakeholders

---

## Files Created Summary

| File | Purpose | Size |
|------|---------|------|
| `scripts/qa-commissions-page.spec.ts` | Main test specification | ~15KB |
| `scripts/playwright.config.ts` | Test configuration | ~2KB |
| `scripts/package-qa.json` | NPM dependencies | ~1KB |
| `scripts/run-qa-tests.sh` | Linux/Mac execution script | ~8KB |
| `scripts/run-qa-tests.bat` | Windows execution script | ~7KB |
| `scripts/QA_TESTING_README.md` | Complete testing guide | ~12KB |
| `QA_COMMISSIONS_PAGE_TEST_RESULTS.md` | Test results template | ~10KB |
| `AFFILIATE_COMMISSIONS_QA_SUITE.md` | This summary document | ~7KB |

**Total:** 8 files, ~62KB

---

## CI/CD Integration Ready

The test suite is ready to be integrated into your CI/CD pipeline:

- ✓ Exit codes indicate pass/fail
- ✓ JSON output for parsing
- ✓ Screenshots for debugging
- ✓ HTML reports for review
- ✓ No manual intervention needed

See `QA_TESTING_README.md` for GitHub Actions and Azure DevOps examples.

---

## Maintenance

### When to Update Tests
- New features added to commissions page
- UI changes affect selectors
- Performance targets change
- New test scenarios identified
- Bug fixes deployed

### How to Update Tests
1. Edit `qa-commissions-page.spec.ts`
2. Update selectors if UI changed
3. Add new test cases as needed
4. Update expected values
5. Re-run tests to verify
6. Update documentation

---

## Support & Contact

### Documentation
- Testing Guide: `scripts/QA_TESTING_README.md`
- Test Results: `QA_COMMISSIONS_PAGE_TEST_RESULTS.md`
- Account Setup: `TEST_AFFILIATE_ACCOUNT_SETUP.md`
- CORS Config: `KONG_CORS_FIX.md`

### Resources
- [Playwright Docs](https://playwright.dev/)
- [Frontend Spec](agents/partner-matrix/FRONTEND_DEVELOPER_PROMPT.md)
- Backend API: `http://localhost:3000/api/docs`

---

## Summary

**✅ READY TO EXECUTE**

A complete, professional QA test suite has been created for the Affiliate Portal commissions page. The suite includes:

- Automated E2E tests covering 11 test scenarios
- Easy-to-use execution scripts for Windows and Linux/Mac
- Comprehensive documentation and testing guides
- Manual testing checklists for complete coverage
- Performance benchmarking and metrics collection
- CI/CD integration capabilities
- Troubleshooting guides and best practices

**To run the tests now:**
```bash
cd G:\nexdev\NexusGamesPlatform\scripts
run-qa-tests.bat
```

**Expected outcome:** Complete test results with pass/fail status for all features, performance metrics, and detailed HTML report.

---

*Created: 2025-12-16*
*Version: 1.0*
*Status: Production Ready*
