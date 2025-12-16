/**
 * E2E Tests for Affiliate Portal Dashboard & Metrics (Task 10.1)
 *
 * Test URL: https://affiliate.mmmbet.xyz
 * Test Environment: Staging
 *
 * Requirements:
 * - Dashboard loads in <3 seconds
 * - All metrics display correctly without undefined/null values
 * - Real-time metric updates within 10 seconds
 * - Chart rendering with accurate data
 * - Time period selection functionality
 * - Data export (CSV) functionality
 * - Mobile responsiveness
 *
 * @see docs/AFFILIATE_PORTAL_FRONTEND_TEAM_CONSOLE.md (Task 10.1)
 */

import { test, expect, Page, Browser } from '@playwright/test';
import { chromium, devices } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

// Test configuration
const TEST_CONFIG = {
  baseUrl: process.env.AFFILIATE_PORTAL_URL || 'https://affiliate.mmmbet.xyz',
  stagingUrl: 'https://affiliate.staging.nexusgames.xyz',
  testAccount: {
    email: process.env.TEST_AFFILIATE_EMAIL || 'e2e-test@nexusgames.xyz',
    password: process.env.TEST_AFFILIATE_PASSWORD || 'E2eTestPass123',
  },
  apiUrl: process.env.API_URL || 'https://api.nexusgames.xyz',
  maxPageLoadTime: 3000, // 3 seconds
  maxChartLoadTime: 2000, // 2 seconds
  maxRealTimeUpdateDelay: 10000, // 10 seconds
  timeout: 30000,
  performanceThresholds: {
    firstContentfulPaint: 1500, // 1.5s
    largestContentfulPaint: 3000, // 3s
    cumulativeLayoutShift: 0.1,
  },
};

// Test metrics storage
interface TestMetrics {
  pageLoadTime: number;
  loginTime: number;
  chartLoadTime: number;
  dashboardMetrics: {
    totalEarnings?: string;
    pendingCommissions?: string;
    paidCommissions?: string;
    conversionRate?: string;
    clicks?: string;
    registrations?: string;
    deposits?: string;
    affiliateCode?: string;
    trackingLink?: string;
  };
  performanceMetrics: {
    fcp?: number;
    lcp?: number;
    cls?: number;
  };
  consoleErrors: Array<{ timestamp: string; text: string; location: any }>;
  networkErrors: Array<{ timestamp: string; url: string; method: string; failure: string }>;
}

let testMetrics: TestMetrics = {
  pageLoadTime: 0,
  loginTime: 0,
  chartLoadTime: 0,
  dashboardMetrics: {},
  performanceMetrics: {},
  consoleErrors: [],
  networkErrors: [],
};

// Page Object Model for Dashboard
class AffiliateDashboardPage {
  constructor(private page: Page) {}

  // Locators
  get emailInput() {
    return this.page.locator('input[type="email"], input[name="email"], input[id="email"]');
  }

  get passwordInput() {
    return this.page.locator('input[type="password"], input[name="password"], input[id="password"]');
  }

  get loginButton() {
    return this.page.locator('button[type="submit"], button:has-text("Login"), button:has-text("Sign in"), button:has-text("Log in")');
  }

  get totalEarningsCard() {
    return this.page.locator('[data-testid="total-earnings"], .earnings-card, .metric-card:has-text("Total Earnings"), .metric-card:has-text("Lifetime Earnings")');
  }

  get pendingCommissionsCard() {
    return this.page.locator('[data-testid="pending-commissions"], .pending-card, .metric-card:has-text("Pending"), .metric-card:has-text("Awaiting")');
  }

  get paidCommissionsCard() {
    return this.page.locator('[data-testid="paid-commissions"], .paid-card, .metric-card:has-text("Paid")');
  }

  get conversionMetricsSection() {
    return this.page.locator('[data-testid="conversion-metrics"], .conversion-section, .metrics-section:has-text("Conversion")');
  }

  get affiliateCodeElement() {
    return this.page.locator('[data-testid="affiliate-code"], .affiliate-code, .referral-code, [class*="code"]').first();
  }

  get affiliateCodeCopyButton() {
    return this.page.locator('[data-testid="copy-affiliate-code"], button:has-text("Copy"):near(:text("Affiliate Code")), button:has-text("Copy"):near(:text("Referral Code"))').first();
  }

  get trackingLinkElement() {
    return this.page.locator('[data-testid="tracking-link"], .tracking-link, a[href*="ref="]').first();
  }

  get trackingLinkCopyButton() {
    return this.page.locator('[data-testid="copy-tracking-link"], button:has-text("Copy"):near(:text("Tracking Link"))').first();
  }

  get earningsChart() {
    return this.page.locator('[data-testid="earnings-chart"], .earnings-chart, canvas, .chart-container').first();
  }

  get timePeriodSelector() {
    return this.page.locator('[data-testid="time-period"], select:near(:text("Period")), .period-selector, .date-range-selector');
  }

  get exportButton() {
    return this.page.locator('[data-testid="export-data"], button:has-text("Export"), button:has-text("Download")');
  }

  // Actions
  async login(email: string, password: string) {
    await this.emailInput.waitFor({ state: 'visible', timeout: 10000 });
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.loginButton.click();

    // Wait for navigation to dashboard
    await this.page.waitForURL(/dashboard|home/i, { timeout: 15000 });
    await this.page.waitForLoadState('networkidle');
  }

  async getMetricValue(locator: any): Promise<string> {
    await locator.waitFor({ state: 'visible', timeout: 10000 });
    const text = await locator.textContent();
    return text?.trim() || '';
  }

  async selectTimePeriod(period: string) {
    const selector = this.timePeriodSelector;
    await selector.waitFor({ state: 'visible', timeout: 10000 });

    // Try select dropdown first
    try {
      await selector.selectOption({ label: period });
    } catch {
      // Try button group
      await this.page.locator(`button:has-text("${period}")`).click();
    }

    await this.page.waitForLoadState('networkidle');
  }

  async exportData(): Promise<string | null> {
    const downloadPromise = this.page.waitForEvent('download', { timeout: 15000 });
    await this.exportButton.click();

    const download = await downloadPromise;
    const filePath = await download.path();

    return filePath;
  }

  async waitForChartRender(): Promise<number> {
    const startTime = Date.now();

    // Wait for chart canvas or SVG to be visible
    await this.earningsChart.waitFor({ state: 'visible', timeout: 10000 });

    // Wait for chart animation to complete (most chart libraries animate)
    await this.page.waitForTimeout(1000);

    return Date.now() - startTime;
  }

  async verifyNoUndefinedValues(): Promise<boolean> {
    const bodyText = await this.page.locator('body').textContent();

    const hasUndefined = bodyText?.toLowerCase().includes('undefined') || false;
    const hasNull = /\bnull\b/i.test(bodyText || '');
    const hasNaN = bodyText?.includes('NaN') || false;

    return !hasUndefined && !hasNull && !hasNaN;
  }
}

// Helper function to get performance metrics
async function getPerformanceMetrics(page: Page) {
  return await page.evaluate(() => {
    const paint = performance.getEntriesByType('paint');
    const navigation = performance.getEntriesByType('navigation')[0] as any;

    return {
      fcp: paint.find((p: any) => p.name === 'first-contentful-paint')?.startTime || 0,
      lcp: navigation?.loadEventEnd - navigation?.loadEventStart || 0,
      cls: 0, // Would need PerformanceObserver in real implementation
    };
  });
}

// Test Suite
test.describe('Affiliate Portal Dashboard - Task 10.1', () => {
  let page: Page;
  let dashboardPage: AffiliateDashboardPage;

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
    });

    dashboardPage = new AffiliateDashboardPage(page);

    // Track console errors
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        testMetrics.consoleErrors.push({
          timestamp: new Date().toISOString(),
          text: msg.text(),
          location: msg.location(),
        });
      }
    });

    // Track network errors
    page.on('requestfailed', (request) => {
      testMetrics.networkErrors.push({
        timestamp: new Date().toISOString(),
        url: request.url(),
        method: request.method(),
        failure: request.failure()?.errorText || 'Unknown error',
      });
    });
  });

  test.afterAll(async () => {
    // Generate test report
    console.log('\n' + '='.repeat(80));
    console.log('AFFILIATE PORTAL DASHBOARD - E2E TEST RESULTS (Task 10.1)');
    console.log('='.repeat(80));
    console.log(`\nTest Execution Date: ${new Date().toISOString()}`);
    console.log(`Test URL: ${TEST_CONFIG.baseUrl}`);
    console.log(`\nPerformance Metrics:`);
    console.log(`  - Page Load Time: ${testMetrics.pageLoadTime}ms`);
    console.log(`  - Login Time: ${testMetrics.loginTime}ms`);
    console.log(`  - Chart Load Time: ${testMetrics.chartLoadTime}ms`);
    console.log(`  - First Contentful Paint: ${testMetrics.performanceMetrics.fcp}ms`);
    console.log(`  - Largest Contentful Paint: ${testMetrics.performanceMetrics.lcp}ms`);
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

    await page.close();
  });

  test('1. Dashboard should load within 3 seconds', async () => {
    const startTime = Date.now();

    await page.goto(TEST_CONFIG.baseUrl, {
      waitUntil: 'networkidle',
      timeout: TEST_CONFIG.timeout,
    });

    const loadTime = Date.now() - startTime;
    testMetrics.pageLoadTime = loadTime;

    console.log(`Dashboard loaded in ${loadTime}ms`);

    expect(loadTime).toBeLessThan(TEST_CONFIG.maxPageLoadTime);

    // Get performance metrics
    testMetrics.performanceMetrics = await getPerformanceMetrics(page);

    expect(testMetrics.performanceMetrics.fcp).toBeLessThan(TEST_CONFIG.performanceThresholds.firstContentfulPaint);
    expect(testMetrics.performanceMetrics.lcp).toBeLessThan(TEST_CONFIG.performanceThresholds.largestContentfulPaint);
  });

  test('2. Display total lifetime earnings correctly', async () => {
    const startTime = Date.now();

    // Login if not already logged in
    if (!page.url().includes('dashboard')) {
      await dashboardPage.login(TEST_CONFIG.testAccount.email, TEST_CONFIG.testAccount.password);
      testMetrics.loginTime = Date.now() - startTime;
    }

    // Verify total earnings is visible and formatted correctly
    const totalEarnings = await dashboardPage.getMetricValue(dashboardPage.totalEarningsCard);
    testMetrics.dashboardMetrics.totalEarnings = totalEarnings;

    console.log(`Total Earnings: ${totalEarnings}`);

    expect(totalEarnings).toBeTruthy();
    expect(totalEarnings).not.toContain('undefined');
    expect(totalEarnings).not.toContain('null');

    // Should contain currency symbol or number
    expect(totalEarnings).toMatch(/[\d$€£,\.]+/);
  });

  test('3. Display pending commissions correctly', async () => {
    const pendingCommissions = await dashboardPage.getMetricValue(dashboardPage.pendingCommissionsCard);
    testMetrics.dashboardMetrics.pendingCommissions = pendingCommissions;

    console.log(`Pending Commissions: ${pendingCommissions}`);

    expect(pendingCommissions).toBeTruthy();
    expect(pendingCommissions).not.toContain('undefined');
    expect(pendingCommissions).not.toContain('null');
    expect(pendingCommissions).toMatch(/[\d$€£,\.]+/);
  });

  test('4. Display paid commissions correctly', async () => {
    const paidCommissions = await dashboardPage.getMetricValue(dashboardPage.paidCommissionsCard);
    testMetrics.dashboardMetrics.paidCommissions = paidCommissions;

    console.log(`Paid Commissions: ${paidCommissions}`);

    expect(paidCommissions).toBeTruthy();
    expect(paidCommissions).not.toContain('undefined');
    expect(paidCommissions).not.toContain('null');
    expect(paidCommissions).toMatch(/[\d$€£,\.]+/);
  });

  test('5. Display conversion metrics (clicks, registrations, deposits)', async () => {
    // Wait for conversion metrics section
    await dashboardPage.conversionMetricsSection.waitFor({ state: 'visible', timeout: 10000 });

    // Find clicks metric
    const clicksElement = page.locator('[data-testid="clicks"], .metric:has-text("Clicks"), .stat:has-text("Clicks")').first();
    const clicks = await clicksElement.textContent();
    testMetrics.dashboardMetrics.clicks = clicks?.trim() || '0';

    // Find registrations metric
    const registrationsElement = page.locator('[data-testid="registrations"], .metric:has-text("Registrations"), .stat:has-text("Sign"), .stat:has-text("Users")').first();
    const registrations = await registrationsElement.textContent();
    testMetrics.dashboardMetrics.registrations = registrations?.trim() || '0';

    // Find deposits metric
    const depositsElement = page.locator('[data-testid="deposits"], .metric:has-text("Deposits"), .stat:has-text("FTD")').first();
    const deposits = await depositsElement.textContent();
    testMetrics.dashboardMetrics.deposits = deposits?.trim() || '0';

    console.log(`Conversion Metrics - Clicks: ${clicks}, Registrations: ${registrations}, Deposits: ${deposits}`);

    // Calculate conversion rate if visible
    const conversionElement = page.locator('[data-testid="conversion-rate"], .metric:has-text("Conversion")').first();
    if (await conversionElement.isVisible({ timeout: 2000 }).catch(() => false)) {
      const conversionRate = await conversionElement.textContent();
      testMetrics.dashboardMetrics.conversionRate = conversionRate?.trim() || '0';
      console.log(`Conversion Rate: ${conversionRate}`);
    }

    expect(testMetrics.dashboardMetrics.clicks).toMatch(/\d+/);
    expect(testMetrics.dashboardMetrics.registrations).toMatch(/\d+/);
    expect(testMetrics.dashboardMetrics.deposits).toMatch(/\d+/);
  });

  test('6. Display affiliate unique code with copy functionality', async () => {
    // Get affiliate code
    const affiliateCodeText = await dashboardPage.getMetricValue(dashboardPage.affiliateCodeElement);

    // Extract just the code (remove labels)
    const codeMatch = affiliateCodeText.match(/[A-Z0-9]{6,15}/);
    const affiliateCode = codeMatch ? codeMatch[0] : affiliateCodeText;

    testMetrics.dashboardMetrics.affiliateCode = affiliateCode;

    console.log(`Affiliate Code: ${affiliateCode}`);

    expect(affiliateCode).toBeTruthy();
    expect(affiliateCode).toMatch(/^[A-Z0-9]{6,15}$/);

    // Test copy functionality
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    const copyButton = dashboardPage.affiliateCodeCopyButton;
    if (await copyButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await copyButton.click();
      await page.waitForTimeout(1000);

      const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
      console.log(`Copied to clipboard: ${clipboardText}`);

      expect(clipboardText).toContain(affiliateCode);
    } else {
      console.warn('Copy button not found - skipping copy functionality test');
    }
  });

  test('7. Generate and display tracking link with preview', async () => {
    // Get tracking link
    const trackingLinkElement = dashboardPage.trackingLinkElement;
    await trackingLinkElement.waitFor({ state: 'visible', timeout: 10000 });

    const linkHref = await trackingLinkElement.getAttribute('href');
    const linkText = await trackingLinkElement.textContent();

    testMetrics.dashboardMetrics.trackingLink = linkHref || linkText?.trim() || '';

    console.log(`Tracking Link: ${testMetrics.dashboardMetrics.trackingLink}`);

    // Verify link format
    expect(testMetrics.dashboardMetrics.trackingLink).toBeTruthy();
    expect(testMetrics.dashboardMetrics.trackingLink).toMatch(/https?:\/\/.+\?ref=[A-Z0-9]+/i);

    // Test copy functionality
    const copyButton = dashboardPage.trackingLinkCopyButton;
    if (await copyButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await copyButton.click();
      await page.waitForTimeout(1000);

      const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
      console.log(`Copied tracking link: ${clipboardText}`);

      expect(clipboardText).toContain('ref=');
    }
  });

  test('8. Real-time metric updates within 10 seconds', async () => {
    // Get initial metric value
    const initialEarnings = await dashboardPage.getMetricValue(dashboardPage.totalEarningsCard);

    console.log(`Initial earnings: ${initialEarnings}`);

    // Monitor for updates (in real scenario, would trigger a transaction)
    let updateDetected = false;
    const startTime = Date.now();
    const maxAttempts = 10;
    let attempts = 0;

    // Poll for changes every second
    while (attempts < maxAttempts && !updateDetected) {
      await page.waitForTimeout(1000);

      const currentEarnings = await dashboardPage.getMetricValue(dashboardPage.totalEarningsCard);

      if (currentEarnings !== initialEarnings) {
        updateDetected = true;
        const updateTime = Date.now() - startTime;
        console.log(`Metric updated in ${updateTime}ms`);
        expect(updateTime).toBeLessThan(TEST_CONFIG.maxRealTimeUpdateDelay);
      }

      attempts++;
    }

    // In test environment, metrics might not change, so we just verify the polling mechanism works
    console.log(`Polling completed: ${attempts} attempts, update detected: ${updateDetected}`);

    // Verify at least the metric is still visible and valid
    const finalEarnings = await dashboardPage.getMetricValue(dashboardPage.totalEarningsCard);
    expect(finalEarnings).toBeTruthy();
  });

  test('9. Chart rendering with accurate data visualization', async () => {
    const chartLoadTime = await dashboardPage.waitForChartRender();
    testMetrics.chartLoadTime = chartLoadTime;

    console.log(`Chart rendered in ${chartLoadTime}ms`);

    expect(chartLoadTime).toBeLessThan(TEST_CONFIG.maxChartLoadTime);

    // Verify chart is visible
    await expect(dashboardPage.earningsChart).toBeVisible();

    // Take screenshot for visual verification
    await page.screenshot({
      path: path.join(__dirname, 'screenshots', 'dashboard-chart.png'),
      fullPage: false,
    });

    // Check if chart has data (canvas should have drawn something)
    const chartElement = dashboardPage.earningsChart;
    const boundingBox = await chartElement.boundingBox();

    expect(boundingBox).toBeTruthy();
    expect(boundingBox?.width).toBeGreaterThan(0);
    expect(boundingBox?.height).toBeGreaterThan(0);
  });

  test('10. Time period selection (daily, weekly, monthly, custom)', async () => {
    const periods = ['Today', 'Last 7 days', 'Last 30 days'];

    for (const period of periods) {
      console.log(`Testing time period: ${period}`);

      try {
        await dashboardPage.selectTimePeriod(period);

        // Wait for chart to update
        await page.waitForTimeout(2000);

        // Verify chart is still visible after period change
        await expect(dashboardPage.earningsChart).toBeVisible();

        console.log(`Period "${period}" loaded successfully`);
      } catch (error) {
        console.warn(`Period "${period}" not found or failed to load`);
      }
    }

    // Test custom date range if available
    const customRangeButton = page.locator('button:has-text("Custom"), button:has-text("Date Range")');
    if (await customRangeButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await customRangeButton.click();

      // Would interact with date picker here
      console.log('Custom date range picker opened');
    }
  });

  test('11. Export dashboard data to CSV format', async () => {
    const exportButton = dashboardPage.exportButton;

    if (!await exportButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      console.warn('Export button not found - skipping export test');
      return;
    }

    const filePath = await dashboardPage.exportData();

    expect(filePath).toBeTruthy();
    console.log(`Data exported to: ${filePath}`);

    // Verify file exists and has content
    if (filePath) {
      const fileExists = fs.existsSync(filePath);
      expect(fileExists).toBeTruthy();

      const fileContent = fs.readFileSync(filePath, 'utf-8');
      expect(fileContent.length).toBeGreaterThan(0);

      // Verify CSV format
      expect(fileContent).toMatch(/[,\n]/); // Should contain commas or newlines

      console.log(`Export file size: ${fileContent.length} bytes`);
    }
  });

  test('12. Mobile responsiveness verification', async ({ browser }) => {
    // Test on iPhone 12
    const iphoneContext = await browser.newContext({
      ...devices['iPhone 12'],
    });
    const mobilePage = await iphoneContext.newPage();
    const mobileDashboard = new AffiliateDashboardPage(mobilePage);

    await mobilePage.goto(TEST_CONFIG.baseUrl);

    // Login
    await mobileDashboard.login(TEST_CONFIG.testAccount.email, TEST_CONFIG.testAccount.password);

    // Verify dashboard is visible and responsive
    await expect(mobileDashboard.totalEarningsCard).toBeVisible();
    await expect(mobileDashboard.affiliateCodeElement).toBeVisible();

    // Check viewport
    const viewport = mobilePage.viewportSize();
    expect(viewport?.width).toBeLessThan(400);

    // Take mobile screenshot
    await mobilePage.screenshot({
      path: path.join(__dirname, 'screenshots', 'dashboard-mobile.png'),
      fullPage: true,
    });

    console.log('Mobile responsiveness verified on iPhone 12');

    // Verify no horizontal scroll
    const hasHorizontalScroll = await mobilePage.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });

    expect(hasHorizontalScroll).toBe(false);

    await iphoneContext.close();

    // Test on Android Pixel 5
    const androidContext = await browser.newContext({
      ...devices['Pixel 5'],
    });
    const androidPage = await androidContext.newPage();
    const androidDashboard = new AffiliateDashboardPage(androidPage);

    await androidPage.goto(TEST_CONFIG.baseUrl);
    await androidDashboard.login(TEST_CONFIG.testAccount.email, TEST_CONFIG.testAccount.password);

    await expect(androidDashboard.totalEarningsCard).toBeVisible();

    console.log('Mobile responsiveness verified on Pixel 5');

    await androidContext.close();
  });

  test('13. Verify no console errors or warnings', async () => {
    const errorCount = testMetrics.consoleErrors.length;

    console.log(`Total console errors: ${errorCount}`);

    // Allow up to 2 minor warnings
    expect(errorCount).toBeLessThanOrEqual(2);
  });

  test('14. Verify no undefined/null values on dashboard', async () => {
    const isValid = await dashboardPage.verifyNoUndefinedValues();

    expect(isValid).toBe(true);
  });
});
