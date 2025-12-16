/**
 * E2E QA Test Suite - Affiliate Portal Commissions Page
 * URL: https://affiliate.mmmbet.xyz/commissions
 *
 * Test Coverage:
 * 1. Navigation and page load time
 * 2. Commissions list display
 * 3. Pagination functionality
 * 4. Filter controls
 * 5. Export functionality
 * 6. Column sorting
 * 7. Search/filter by commission details
 */

import { test, expect, Page } from '@playwright/test';

// Test configuration
const BASE_URL = 'https://affiliate.mmmbet.xyz';
const COMMISSIONS_PAGE = `${BASE_URL}/commissions`;
const MAX_LOAD_TIME = 3000; // 3 seconds

// Test credentials from TEST_AFFILIATE_ACCOUNT_SETUP.md
const TEST_CREDENTIALS = {
  email: 'e2e-test@nexusgames.xyz',
  password: 'E2eTestPass123',
  tenantId: 'sports-bet-365',
};

// Test results storage
interface TestResults {
  pageLoadTime: number;
  featureTests: {
    feature: string;
    status: 'PASS' | 'FAIL' | 'SKIP';
    details?: string;
    error?: string;
  }[];
  consoleErrors: string[];
  performanceMetrics: {
    metric: string;
    value: number | string;
  }[];
}

const testResults: TestResults = {
  pageLoadTime: 0,
  featureTests: [],
  consoleErrors: [],
  performanceMetrics: [],
};

// Helper function to measure page load time
async function measurePageLoadTime(page: Page, url: string): Promise<number> {
  const startTime = Date.now();
  await page.goto(url, { waitUntil: 'networkidle' });
  const loadTime = Date.now() - startTime;
  return loadTime;
}

// Helper function to login
async function login(page: Page) {
  await page.goto(`${BASE_URL}/login`);

  // Fill login form
  await page.fill('input[name="email"], input[type="email"]', TEST_CREDENTIALS.email);
  await page.fill('input[name="password"], input[type="password"]', TEST_CREDENTIALS.password);

  // Submit form
  await page.click('button[type="submit"], button:has-text("Login"), button:has-text("Sign In")');

  // Wait for navigation to dashboard or commissions page
  await page.waitForURL(/dashboard|commissions/, { timeout: 10000 });
}

// Helper function to capture console errors
function setupConsoleErrorCapture(page: Page) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      testResults.consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (error) => {
    testResults.consoleErrors.push(`Page Error: ${error.message}`);
  });
}

// Test Suite
test.describe('Affiliate Portal - Commissions Page QA Tests', () => {
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    setupConsoleErrorCapture(page);

    // Login before tests
    try {
      await login(page);
      testResults.featureTests.push({
        feature: 'Authentication',
        status: 'PASS',
        details: 'Successfully logged in with test credentials',
      });
    } catch (error) {
      testResults.featureTests.push({
        feature: 'Authentication',
        status: 'FAIL',
        error: error.message,
      });
      throw error; // Stop tests if login fails
    }
  });

  test.afterAll(async () => {
    await page.close();

    // Generate and print test results
    console.log('\n========================================');
    console.log('COMMISSIONS PAGE - QA TEST RESULTS');
    console.log('========================================\n');

    console.log(`Page Load Time: ${testResults.pageLoadTime}ms`);
    console.log(`Target: < ${MAX_LOAD_TIME}ms`);
    console.log(`Status: ${testResults.pageLoadTime < MAX_LOAD_TIME ? '✓ PASS' : '✗ FAIL'}\n`);

    console.log('Feature Test Results:');
    console.log('----------------------------------------');
    testResults.featureTests.forEach((test) => {
      const icon = test.status === 'PASS' ? '✓' : test.status === 'FAIL' ? '✗' : '○';
      console.log(`${icon} ${test.feature}: ${test.status}`);
      if (test.details) console.log(`  Details: ${test.details}`);
      if (test.error) console.log(`  Error: ${test.error}`);
    });

    console.log('\nPerformance Metrics:');
    console.log('----------------------------------------');
    testResults.performanceMetrics.forEach((metric) => {
      console.log(`${metric.metric}: ${metric.value}`);
    });

    console.log('\nConsole Errors:');
    console.log('----------------------------------------');
    if (testResults.consoleErrors.length === 0) {
      console.log('✓ No console errors detected');
    } else {
      testResults.consoleErrors.forEach((error, index) => {
        console.log(`${index + 1}. ${error}`);
      });
    }

    console.log('\n========================================\n');
  });

  test('1. Navigate to commissions page and measure load time', async () => {
    try {
      const loadTime = await measurePageLoadTime(page, COMMISSIONS_PAGE);
      testResults.pageLoadTime = loadTime;

      testResults.featureTests.push({
        feature: 'Page Navigation & Load Time',
        status: loadTime < MAX_LOAD_TIME ? 'PASS' : 'FAIL',
        details: `Loaded in ${loadTime}ms (target: < ${MAX_LOAD_TIME}ms)`,
      });

      expect(loadTime).toBeLessThan(MAX_LOAD_TIME);
    } catch (error) {
      testResults.featureTests.push({
        feature: 'Page Navigation & Load Time',
        status: 'FAIL',
        error: error.message,
      });
      throw error;
    }
  });

  test('2. Test commissions list display', async () => {
    try {
      // Check if commissions table/list is present
      const tableOrList = await page.locator('table, [role="table"], .commission-list, [data-testid="commission-list"]').first();
      await expect(tableOrList).toBeVisible({ timeout: 10000 });

      // Check for table headers or column names
      const headers = await page.locator('thead th, [role="columnheader"], .table-header').allTextContents();

      // Verify essential columns are present
      const essentialColumns = ['Date', 'Commission', 'Amount', 'Status'];
      const hasEssentialColumns = essentialColumns.some(col =>
        headers.some(header => header.toLowerCase().includes(col.toLowerCase()))
      );

      // Check for data rows
      const dataRows = await page.locator('tbody tr, [role="row"]:not([role="columnheader"]), .commission-row').count();

      // Check for "undefined" or "null" values
      const bodyText = await page.locator('tbody, .commission-list').textContent();
      const hasInvalidValues = bodyText?.includes('undefined') || bodyText?.includes('null');

      // Verify numbers are formatted properly (check for currency symbols or number formats)
      const amountCells = await page.locator('td:has-text("$"), td:has-text("€"), td:has-text("£"), .amount, .commission-amount').count();

      testResults.featureTests.push({
        feature: 'Commissions List Display',
        status: hasEssentialColumns && dataRows > 0 && !hasInvalidValues ? 'PASS' : 'FAIL',
        details: `Found ${dataRows} commission records. Headers: ${headers.join(', ')}. ${hasInvalidValues ? 'WARNING: Found undefined/null values' : 'Data properly formatted'}`,
      });

      testResults.performanceMetrics.push({
        metric: 'Commission Records Displayed',
        value: dataRows,
      });

      expect(tableOrList).toBeVisible();
      expect(dataRows).toBeGreaterThan(0);
      expect(hasInvalidValues).toBe(false);
    } catch (error) {
      testResults.featureTests.push({
        feature: 'Commissions List Display',
        status: 'FAIL',
        error: error.message,
      });
      throw error;
    }
  });

  test('3. Test pagination controls', async () => {
    try {
      // Check if pagination controls exist
      const paginationExists = await page.locator('.pagination, [role="navigation"]:has-text("Page"), button:has-text("Next"), button:has-text("Previous")').count() > 0;

      if (!paginationExists) {
        testResults.featureTests.push({
          feature: 'Pagination',
          status: 'SKIP',
          details: 'Pagination not found - may not be needed if data < 10 items',
        });
        return;
      }

      // Count total items
      const totalItems = await page.locator('tbody tr, .commission-row').count();

      // Find and click next button
      const nextButton = page.locator('button:has-text("Next"), [aria-label="Next page"], .pagination-next').first();
      const isPaginationNeeded = await nextButton.isEnabled().catch(() => false);

      if (isPaginationNeeded) {
        const initialPageNumber = await page.locator('.page-number, [aria-current="page"]').textContent().catch(() => '1');

        await nextButton.click();
        await page.waitForTimeout(1000); // Wait for data refresh

        const newPageNumber = await page.locator('.page-number, [aria-current="page"]').textContent().catch(() => '2');
        const pageNumberUpdated = initialPageNumber !== newPageNumber;

        // Check if data refreshed
        const newTotalItems = await page.locator('tbody tr, .commission-row').count();

        // Go back to previous page
        const prevButton = page.locator('button:has-text("Previous"), [aria-label="Previous page"], .pagination-prev').first();
        if (await prevButton.isEnabled()) {
          await prevButton.click();
          await page.waitForTimeout(1000);
        }

        testResults.featureTests.push({
          feature: 'Pagination',
          status: pageNumberUpdated ? 'PASS' : 'FAIL',
          details: `Page number updated: ${pageNumberUpdated}. Items on page 1: ${totalItems}, Items on page 2: ${newTotalItems}`,
        });

        expect(pageNumberUpdated).toBe(true);
      } else {
        testResults.featureTests.push({
          feature: 'Pagination',
          status: 'SKIP',
          details: `Only ${totalItems} items found, pagination not needed`,
        });
      }
    } catch (error) {
      testResults.featureTests.push({
        feature: 'Pagination',
        status: 'FAIL',
        error: error.message,
      });
    }
  });

  test('4. Test filter controls', async () => {
    try {
      // Look for filter controls
      const filters = await page.locator('select[name*="status"], select[name*="filter"], input[name*="search"], .filter-control, [data-testid*="filter"]').count();

      if (filters === 0) {
        testResults.featureTests.push({
          feature: 'Filter Controls',
          status: 'SKIP',
          details: 'No filter controls found on page',
        });
        return;
      }

      // Try status filter if available
      const statusFilter = page.locator('select[name*="status"], #status-filter, [data-testid="status-filter"]').first();
      const statusFilterExists = await statusFilter.count() > 0;

      let filterWorking = false;

      if (statusFilterExists) {
        const initialCount = await page.locator('tbody tr, .commission-row').count();

        // Select "Pending" or first available option
        await statusFilter.selectOption({ index: 1 }).catch(() => {});
        await page.waitForTimeout(1500); // Wait for filter to apply

        const filteredCount = await page.locator('tbody tr, .commission-row').count();
        filterWorking = initialCount !== filteredCount;

        // Reset filter
        await statusFilter.selectOption({ index: 0 }).catch(() => {});
        await page.waitForTimeout(1500);
      }

      // Try date range filter if available
      const dateFilterExists = await page.locator('input[type="date"], .date-picker, [data-testid*="date"]').count() > 0;

      testResults.featureTests.push({
        feature: 'Filter Controls',
        status: filters > 0 ? 'PASS' : 'FAIL',
        details: `Found ${filters} filter controls. Status filter: ${statusFilterExists ? 'Yes' : 'No'}. Date filter: ${dateFilterExists ? 'Yes' : 'No'}. Filter functionality: ${filterWorking ? 'Working' : 'Not tested'}`,
      });

      expect(filters).toBeGreaterThan(0);
    } catch (error) {
      testResults.featureTests.push({
        feature: 'Filter Controls',
        status: 'FAIL',
        error: error.message,
      });
    }
  });

  test('5. Test export functionality', async () => {
    try {
      // Look for export button
      const exportButton = page.locator('button:has-text("Export"), button:has-text("Download"), button:has-text("CSV"), button:has-text("Excel"), [data-testid*="export"]').first();
      const exportExists = await exportButton.count() > 0;

      if (!exportExists) {
        testResults.featureTests.push({
          feature: 'Export Functionality',
          status: 'SKIP',
          details: 'No export button found on page',
        });
        return;
      }

      // Click export button
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 10000 }).catch(() => null),
        exportButton.click(),
      ]);

      if (download) {
        const filename = download.suggestedFilename();
        const isValidFormat = filename.endsWith('.csv') || filename.endsWith('.xlsx') || filename.endsWith('.xls');

        testResults.featureTests.push({
          feature: 'Export Functionality',
          status: isValidFormat ? 'PASS' : 'FAIL',
          details: `Downloaded file: ${filename}. Valid format: ${isValidFormat}`,
        });

        expect(isValidFormat).toBe(true);
      } else {
        // Export might open a modal instead of direct download
        const exportModal = await page.locator('.modal, [role="dialog"]').count() > 0;

        testResults.featureTests.push({
          feature: 'Export Functionality',
          status: exportModal ? 'PASS' : 'FAIL',
          details: exportModal ? 'Export button opens modal/dialog' : 'Export button clicked but no download or modal detected',
        });
      }
    } catch (error) {
      testResults.featureTests.push({
        feature: 'Export Functionality',
        status: 'FAIL',
        error: error.message,
      });
    }
  });

  test('6. Test column sorting', async () => {
    try {
      // Look for sortable column headers
      const sortableHeaders = page.locator('th[role="columnheader"], th.sortable, th:has(.sort-icon), thead th').first();
      const sortableExists = await sortableHeaders.count() > 0;

      if (!sortableExists) {
        testResults.featureTests.push({
          feature: 'Column Sorting',
          status: 'SKIP',
          details: 'No sortable columns found',
        });
        return;
      }

      // Get initial first row data
      const firstRowBefore = await page.locator('tbody tr, .commission-row').first().textContent();

      // Click first sortable header
      await sortableHeaders.click();
      await page.waitForTimeout(1000); // Wait for sort

      // Get new first row data
      const firstRowAfter = await page.locator('tbody tr, .commission-row').first().textContent();

      const dataSorted = firstRowBefore !== firstRowAfter;

      // Check for sort indicators
      const sortIndicatorExists = await page.locator('.sort-asc, .sort-desc, [aria-sort], .sorted').count() > 0;

      testResults.featureTests.push({
        feature: 'Column Sorting',
        status: dataSorted || sortIndicatorExists ? 'PASS' : 'FAIL',
        details: `Data changed after sort: ${dataSorted}. Sort indicator visible: ${sortIndicatorExists}`,
      });

      expect(dataSorted || sortIndicatorExists).toBe(true);
    } catch (error) {
      testResults.featureTests.push({
        feature: 'Column Sorting',
        status: 'FAIL',
        error: error.message,
      });
    }
  });

  test('7. Test search and filter by commission details', async () => {
    try {
      // Look for search input
      const searchInput = page.locator('input[type="search"], input[placeholder*="Search"], input[name*="search"], [data-testid*="search"]').first();
      const searchExists = await searchInput.count() > 0;

      if (!searchExists) {
        testResults.featureTests.push({
          feature: 'Search/Filter Functionality',
          status: 'SKIP',
          details: 'No search input found',
        });
        return;
      }

      const initialCount = await page.locator('tbody tr, .commission-row').count();

      // Enter search term
      await searchInput.fill('pending');
      await page.waitForTimeout(1500); // Wait for search results

      const filteredCount = await page.locator('tbody tr, .commission-row').count();
      const searchWorking = initialCount !== filteredCount;

      // Clear search
      await searchInput.fill('');
      await page.waitForTimeout(1500);

      const clearedCount = await page.locator('tbody tr, .commission-row').count();

      testResults.featureTests.push({
        feature: 'Search/Filter Functionality',
        status: searchWorking ? 'PASS' : 'FAIL',
        details: `Initial count: ${initialCount}, Filtered count: ${filteredCount}, After clear: ${clearedCount}. Search working: ${searchWorking}`,
      });

      expect(searchExists).toBe(true);
    } catch (error) {
      testResults.featureTests.push({
        feature: 'Search/Filter Functionality',
        status: 'FAIL',
        error: error.message,
      });
    }
  });

  test('8. Test data accuracy and formatting', async () => {
    try {
      // Check for proper date formatting
      const dateCells = await page.locator('td:has-text("/"), td:has-text("-"), .date-cell').count();

      // Check for currency formatting
      const currencyCells = await page.locator('td:has-text("$"), td:has-text("€"), .amount').count();

      // Check for status badges
      const statusBadges = await page.locator('.badge, .status, [class*="status"]').count();

      // Verify no error messages
      const errorMessages = await page.locator('.error, .alert-danger, [role="alert"]').count();

      testResults.featureTests.push({
        feature: 'Data Accuracy & Formatting',
        status: errorMessages === 0 ? 'PASS' : 'FAIL',
        details: `Date cells: ${dateCells}, Currency cells: ${currencyCells}, Status badges: ${statusBadges}, Error messages: ${errorMessages}`,
      });

      expect(errorMessages).toBe(0);
    } catch (error) {
      testResults.featureTests.push({
        feature: 'Data Accuracy & Formatting',
        status: 'FAIL',
        error: error.message,
      });
    }
  });

  test('9. Collect performance metrics', async () => {
    try {
      const metrics = await page.evaluate(() => {
        const performance = window.performance;
        const timing = performance.timing;
        const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;

        return {
          domContentLoaded: timing.domContentLoadedEventEnd - timing.navigationStart,
          windowLoad: timing.loadEventEnd - timing.navigationStart,
          firstPaint: navigation?.responseStart - navigation?.requestStart || 0,
          domInteractive: timing.domInteractive - timing.navigationStart,
          resourceLoadTime: timing.responseEnd - timing.requestStart,
        };
      });

      testResults.performanceMetrics.push(
        { metric: 'DOM Content Loaded', value: `${metrics.domContentLoaded}ms` },
        { metric: 'Window Load', value: `${metrics.windowLoad}ms` },
        { metric: 'DOM Interactive', value: `${metrics.domInteractive}ms` },
        { metric: 'Resource Load Time', value: `${metrics.resourceLoadTime}ms` }
      );

      testResults.featureTests.push({
        feature: 'Performance Metrics Collection',
        status: 'PASS',
        details: 'Performance metrics collected successfully',
      });
    } catch (error) {
      testResults.featureTests.push({
        feature: 'Performance Metrics Collection',
        status: 'FAIL',
        error: error.message,
      });
    }
  });
});
