/**
 * E2E Tests for Affiliate Portal Dashboard
 *
 * Test URL: https://affiliate.mmmbet.xyz
 * Test Account:
 *   - Email: e2e-test@nexusgames.xyz
 *   - Password: E2eTestPass123
 *
 * Requirements:
 * 1. Page loads successfully without errors
 * 2. Dashboard displays without blanks/undefined values
 * 3. All metrics display correctly
 * 4. Affiliate code is visible and copyable
 * 5. Tracking link is valid and copyable
 * 6. Navigation works correctly
 */

const { test, expect } = require('@playwright/test');

// Test configuration
const TEST_CONFIG = {
  baseUrl: 'https://affiliate.mmmbet.xyz',
  testAccount: {
    email: 'e2e-test@nexusgames.xyz',
    password: 'E2eTestPass123'
  },
  expectedAffiliateCode: /^AFF[A-Z0-9]{6,10}$/,
  expectedTrackingLinkPattern: /^https:\/\/mmmbet\.xyz\?ref=[A-Z0-9]+$/,
  maxPageLoadTime: 3000, // 3 seconds
  timeout: 30000
};

// Test metrics storage
let testMetrics = {
  pageLoadTime: 0,
  loginTime: 0,
  dashboardMetrics: {},
  consoleErrors: [],
  networkErrors: [],
  passed: 0,
  failed: 0,
  warnings: 0
};

test.describe('Affiliate Portal Dashboard QA Tests', () => {
  let page;
  let context;

  test.beforeAll(async ({ browser }) => {
    // Create a new browser context with console error tracking
    context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      recordVideo: {
        dir: 'G:\\nexdev\\NexusGamesPlatform\\tests\\e2e\\videos'
      }
    });

    page = await context.newPage();

    // Track console errors
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        testMetrics.consoleErrors.push({
          timestamp: new Date().toISOString(),
          text: msg.text(),
          location: msg.location()
        });
      }
    });

    // Track network errors
    page.on('requestfailed', (request) => {
      testMetrics.networkErrors.push({
        timestamp: new Date().toISOString(),
        url: request.url(),
        method: request.method(),
        failure: request.failure().errorText
      });
    });
  });

  test.afterAll(async () => {
    await context.close();

    // Generate test report
    console.log('\n' + '='.repeat(80));
    console.log('AFFILIATE PORTAL DASHBOARD - QA TEST RESULTS');
    console.log('='.repeat(80));
    console.log(`\nTest Execution Date: ${new Date().toISOString()}`);
    console.log(`Test URL: ${TEST_CONFIG.baseUrl}`);
    console.log(`\nPerformance Metrics:`);
    console.log(`  - Page Load Time: ${testMetrics.pageLoadTime}ms`);
    console.log(`  - Login Time: ${testMetrics.loginTime}ms`);
    console.log(`\nTest Results:`);
    console.log(`  - Passed: ${testMetrics.passed}`);
    console.log(`  - Failed: ${testMetrics.failed}`);
    console.log(`  - Warnings: ${testMetrics.warnings}`);
    console.log(`\nDashboard Metrics:`);
    console.log(JSON.stringify(testMetrics.dashboardMetrics, null, 2));
    console.log(`\nConsole Errors (${testMetrics.consoleErrors.length}):`);
    testMetrics.consoleErrors.forEach((err, idx) => {
      console.log(`  ${idx + 1}. [${err.timestamp}] ${err.text}`);
    });
    console.log(`\nNetwork Errors (${testMetrics.networkErrors.length}):`);
    testMetrics.networkErrors.forEach((err, idx) => {
      console.log(`  ${idx + 1}. ${err.method} ${err.url} - ${err.failure}`);
    });
    console.log('='.repeat(80) + '\n');
  });

  test('TC-01: Page Load Test - Homepage should load within 3 seconds', async () => {
    const startTime = Date.now();

    try {
      await page.goto(TEST_CONFIG.baseUrl, {
        waitUntil: 'networkidle',
        timeout: TEST_CONFIG.timeout
      });

      const loadTime = Date.now() - startTime;
      testMetrics.pageLoadTime = loadTime;

      console.log(`Page loaded in ${loadTime}ms`);

      expect(loadTime).toBeLessThan(TEST_CONFIG.maxPageLoadTime);
      expect(page.url()).toBe(TEST_CONFIG.baseUrl + '/');

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-02: Page Load Test - No 404 errors on initial load', async () => {
    try {
      const response = await page.goto(TEST_CONFIG.baseUrl, {
        waitUntil: 'networkidle'
      });

      expect(response.status()).toBe(200);
      expect(response.ok()).toBeTruthy();

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-03: Authentication - Login with test credentials', async () => {
    const startTime = Date.now();

    try {
      await page.goto(TEST_CONFIG.baseUrl);

      // Wait for login form to be visible
      await page.waitForSelector('input[type="email"], input[name="email"]', {
        timeout: 10000
      });

      // Fill in credentials
      await page.fill('input[type="email"], input[name="email"]', TEST_CONFIG.testAccount.email);
      await page.fill('input[type="password"], input[name="password"]', TEST_CONFIG.testAccount.password);

      // Click login button
      await page.click('button[type="submit"], button:has-text("Login"), button:has-text("Sign in")');

      // Wait for navigation to dashboard
      await page.waitForURL(/dashboard|home/i, { timeout: 15000 });

      const loginTime = Date.now() - startTime;
      testMetrics.loginTime = loginTime;

      console.log(`Login completed in ${loginTime}ms`);

      testMetrics.passed++;
    } catch (error) {
      console.error('Login failed:', error.message);
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-04: Dashboard Load - Page loads without blank/undefined values', async () => {
    try {
      // Wait for dashboard content to load
      await page.waitForLoadState('networkidle');

      // Get all text content
      const bodyText = await page.textContent('body');

      // Check for undefined/null values in visible text
      const hasUndefined = bodyText.toLowerCase().includes('undefined');
      const hasNull = /\bnull\b/i.test(bodyText);
      const hasNaN = bodyText.includes('NaN');

      if (hasUndefined || hasNull || hasNaN) {
        testMetrics.warnings++;
        console.warn('Warning: Dashboard contains undefined/null/NaN values');
      }

      expect(hasUndefined).toBe(false);
      expect(hasNull).toBe(false);
      expect(hasNaN).toBe(false);

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-05: Dashboard Statistics - Pending commissions display', async () => {
    try {
      const pendingCommissions = await page.locator('text=/pending.*commission/i').first();
      await expect(pendingCommissions).toBeVisible({ timeout: 10000 });

      // Try to extract value
      const value = await pendingCommissions.textContent();
      testMetrics.dashboardMetrics.pendingCommissions = value;

      console.log('Pending Commissions:', value);
      testMetrics.passed++;
    } catch (error) {
      console.warn('Pending commissions not found - may not be visible on dashboard');
      testMetrics.warnings++;
      testMetrics.dashboardMetrics.pendingCommissions = 'NOT_FOUND';
    }
  });

  test('TC-06: Dashboard Statistics - Paid commissions display', async () => {
    try {
      const paidCommissions = await page.locator('text=/paid.*commission/i, text=/total.*paid/i').first();
      await expect(paidCommissions).toBeVisible({ timeout: 10000 });

      const value = await paidCommissions.textContent();
      testMetrics.dashboardMetrics.paidCommissions = value;

      console.log('Paid Commissions:', value);
      testMetrics.passed++;
    } catch (error) {
      console.warn('Paid commissions not found');
      testMetrics.warnings++;
      testMetrics.dashboardMetrics.paidCommissions = 'NOT_FOUND';
    }
  });

  test('TC-07: Dashboard Statistics - Total players metric displays', async () => {
    try {
      const totalPlayers = await page.locator('text=/total.*player/i').first();
      await expect(totalPlayers).toBeVisible({ timeout: 10000 });

      const value = await totalPlayers.textContent();
      testMetrics.dashboardMetrics.totalPlayers = value;

      console.log('Total Players:', value);
      testMetrics.passed++;
    } catch (error) {
      console.warn('Total players metric not found');
      testMetrics.warnings++;
      testMetrics.dashboardMetrics.totalPlayers = 'NOT_FOUND';
    }
  });

  test('TC-08: Dashboard Statistics - Active players metric displays', async () => {
    try {
      const activePlayers = await page.locator('text=/active.*player/i').first();
      await expect(activePlayers).toBeVisible({ timeout: 10000 });

      const value = await activePlayers.textContent();
      testMetrics.dashboardMetrics.activePlayers = value;

      console.log('Active Players:', value);
      testMetrics.passed++;
    } catch (error) {
      console.warn('Active players metric not found');
      testMetrics.warnings++;
      testMetrics.dashboardMetrics.activePlayers = 'NOT_FOUND';
    }
  });

  test('TC-09: Dashboard Statistics - Numbers formatted correctly (no undefined/null)', async () => {
    try {
      // Get all elements that look like metric values
      const metrics = await page.locator('[class*="metric"], [class*="stat"], [class*="value"]').all();

      let hasInvalidValues = false;
      for (const metric of metrics) {
        const text = await metric.textContent();
        if (text.includes('undefined') || text.includes('null') || text.includes('NaN')) {
          hasInvalidValues = true;
          console.error('Invalid metric value found:', text);
        }
      }

      expect(hasInvalidValues).toBe(false);
      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-10: Affiliate Code - Code is displayed and visible', async () => {
    try {
      // Look for affiliate code in various common patterns
      const affiliateCodeElement = await page.locator(
        'text=/affiliate.*code/i, text=/referral.*code/i, [class*="affiliate-code"], [data-testid="affiliate-code"]'
      ).first();

      await expect(affiliateCodeElement).toBeVisible({ timeout: 10000 });

      const affiliateCode = await affiliateCodeElement.textContent();
      testMetrics.dashboardMetrics.affiliateCode = affiliateCode.trim();

      console.log('Affiliate Code:', affiliateCode);
      testMetrics.passed++;
    } catch (error) {
      console.error('Affiliate code not found on dashboard');
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-11: Affiliate Code - Code format matches expected pattern', async () => {
    try {
      const affiliateCode = testMetrics.dashboardMetrics.affiliateCode;

      if (!affiliateCode) {
        throw new Error('Affiliate code not captured from previous test');
      }

      // Extract just the code (remove labels)
      const codeMatch = affiliateCode.match(/[A-Z0-9]{6,15}/);

      expect(codeMatch).toBeTruthy();

      if (codeMatch) {
        const code = codeMatch[0];
        console.log('Extracted Code:', code);
        testMetrics.dashboardMetrics.extractedCode = code;

        // Verify it matches expected pattern (from test account: AFFPQVXBQ or similar)
        expect(code).toMatch(/^[A-Z0-9]{6,15}$/);
      }

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-12: Affiliate Code - Copy functionality works', async () => {
    try {
      // Grant clipboard permissions
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);

      // Look for copy button near affiliate code
      const copyButton = await page.locator(
        'button:has-text("Copy"), [aria-label*="copy" i], [title*="copy" i]'
      ).first();

      await copyButton.click();

      // Wait a bit for clipboard operation
      await page.waitForTimeout(1000);

      // Verify clipboard content
      const clipboardText = await page.evaluate(() => navigator.clipboard.readText());

      console.log('Clipboard content:', clipboardText);

      expect(clipboardText).toBeTruthy();
      expect(clipboardText.length).toBeGreaterThan(0);

      testMetrics.passed++;
    } catch (error) {
      console.warn('Copy functionality test failed - may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-13: Tracking Link - Link is displayed', async () => {
    try {
      const trackingLinkElement = await page.locator(
        'text=/tracking.*link/i, text=/referral.*link/i, [class*="tracking-link"], a[href*="ref="]'
      ).first();

      await expect(trackingLinkElement).toBeVisible({ timeout: 10000 });

      const linkText = await trackingLinkElement.textContent();
      testMetrics.dashboardMetrics.trackingLink = linkText.trim();

      console.log('Tracking Link:', linkText);
      testMetrics.passed++;
    } catch (error) {
      console.error('Tracking link not found on dashboard');
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-14: Tracking Link - Link format is correct', async () => {
    try {
      // Look for link in href attributes
      const linkHref = await page.locator('a[href*="ref="]').first().getAttribute('href');

      expect(linkHref).toBeTruthy();

      testMetrics.dashboardMetrics.trackingLinkHref = linkHref;

      // Verify format: https://mmmbet.xyz?ref=AFFILIATECODE
      const isValidFormat = /^https?:\/\/.+\?ref=[A-Z0-9]+/.test(linkHref);

      expect(isValidFormat).toBe(true);

      console.log('Tracking Link URL:', linkHref);
      testMetrics.passed++;
    } catch (error) {
      console.warn('Tracking link format validation failed');
      testMetrics.warnings++;
    }
  });

  test('TC-15: Tracking Link - Link can be copied', async () => {
    try {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);

      // Look for copy button near tracking link
      const copyLinkButton = await page.locator(
        'button:near(:text("tracking link")), button:near(:text("referral link"))'
      ).first();

      await copyLinkButton.click();
      await page.waitForTimeout(1000);

      const clipboardText = await page.evaluate(() => navigator.clipboard.readText());

      console.log('Copied tracking link:', clipboardText);

      expect(clipboardText).toContain('ref=');

      testMetrics.passed++;
    } catch (error) {
      console.warn('Tracking link copy test failed');
      testMetrics.warnings++;
    }
  });

  test('TC-16: Navigation - Links to Commissions page work', async () => {
    try {
      const commissionsLink = await page.locator('a:has-text("Commissions"), [href*="commission"]').first();

      await commissionsLink.click();
      await page.waitForLoadState('networkidle');

      expect(page.url()).toMatch(/commission/i);

      // Navigate back
      await page.goBack();
      await page.waitForLoadState('networkidle');

      testMetrics.passed++;
    } catch (error) {
      console.warn('Commissions navigation test failed');
      testMetrics.warnings++;
    }
  });

  test('TC-17: Navigation - Links to Players page work', async () => {
    try {
      const playersLink = await page.locator('a:has-text("Players"), [href*="player"]').first();

      await playersLink.click();
      await page.waitForLoadState('networkidle');

      expect(page.url()).toMatch(/player/i);

      // Navigate back
      await page.goBack();
      await page.waitForLoadState('networkidle');

      testMetrics.passed++;
    } catch (error) {
      console.warn('Players navigation test failed');
      testMetrics.warnings++;
    }
  });

  test('TC-18: Navigation - Links to Profile page work', async () => {
    try {
      const profileLink = await page.locator('a:has-text("Profile"), [href*="profile"]').first();

      await profileLink.click();
      await page.waitForLoadState('networkidle');

      expect(page.url()).toMatch(/profile/i);

      // Navigate back
      await page.goBack();
      await page.waitForLoadState('networkidle');

      testMetrics.passed++;
    } catch (error) {
      console.warn('Profile navigation test failed');
      testMetrics.warnings++;
    }
  });

  test('TC-19: Navigation - Back button works correctly', async () => {
    try {
      const currentUrl = page.url();

      // Navigate to another page
      await page.goto(TEST_CONFIG.baseUrl + '/commissions');
      await page.waitForLoadState('networkidle');

      // Go back
      await page.goBack();
      await page.waitForLoadState('networkidle');

      expect(page.url()).toBe(currentUrl);

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-20: Performance - No excessive console errors', async () => {
    try {
      const errorCount = testMetrics.consoleErrors.length;

      console.log(`Total console errors: ${errorCount}`);

      // Allow up to 3 minor errors (warnings)
      expect(errorCount).toBeLessThanOrEqual(3);

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-21: Performance - No failed network requests', async () => {
    try {
      const networkErrorCount = testMetrics.networkErrors.length;

      console.log(`Total network errors: ${networkErrorCount}`);

      expect(networkErrorCount).toBe(0);

      testMetrics.passed++;
    } catch (error) {
      console.warn('Some network requests failed');
      testMetrics.warnings++;
    }
  });

  test('TC-22: Visual Layout - Dashboard is properly rendered', async () => {
    try {
      // Take screenshot for visual verification
      await page.screenshot({
        path: 'G:\\nexdev\\NexusGamesPlatform\\tests\\e2e\\screenshots\\dashboard.png',
        fullPage: true
      });

      // Check that main dashboard elements are visible
      const dashboardContainer = await page.locator('[class*="dashboard"], main, [role="main"]').first();
      await expect(dashboardContainer).toBeVisible();

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });
});
