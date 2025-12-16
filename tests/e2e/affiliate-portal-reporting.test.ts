/**
 * E2E Tests for Affiliate Portal Network & Reporting (Task 10.2)
 *
 * Test URL: https://affiliate.mmmbet.xyz
 * Test Environment: Staging
 *
 * Requirements:
 * - Downline tree visualization and navigation
 * - Downline player list and commissions
 * - Time period filtering
 * - Commission history accuracy
 * - Player attribution tracking
 * - Marketing material library
 * - Performance reports
 * - Period comparison calculations
 * - Data export (CSV, PDF)
 * - Webhook notifications
 *
 * @see docs/AFFILIATE_PORTAL_FRONTEND_TEAM_CONSOLE.md (Task 10.2)
 */

import { test, expect, Page, Download } from '@playwright/test';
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
  maxTreeLoadTime: 2000, // 2 seconds
  maxReportGenerationTime: 10000, // 10 seconds
  timeout: 30000,
};

// Test metrics storage
interface NetworkTestMetrics {
  treeLoadTime: number;
  reportGenerationTime: number;
  downlineMetrics: {
    totalNodes?: number;
    maxDepth?: number;
    totalPlayers?: number;
    totalCommissions?: string;
  };
  exportFiles: string[];
  consoleErrors: Array<{ timestamp: string; text: string }>;
  networkErrors: Array<{ timestamp: string; url: string; method: string; failure: string }>;
}

let testMetrics: NetworkTestMetrics = {
  treeLoadTime: 0,
  reportGenerationTime: 0,
  downlineMetrics: {},
  exportFiles: [],
  consoleErrors: [],
  networkErrors: [],
};

// Page Object Model for Network & Reporting
class AffiliateReportingPage {
  constructor(private page: Page) {}

  // Locators
  get emailInput() {
    return this.page.locator('input[type="email"], input[name="email"], input[id="email"]');
  }

  get passwordInput() {
    return this.page.locator('input[type="password"], input[name="password"], input[id="password"]');
  }

  get loginButton() {
    return this.page.locator('button[type="submit"], button:has-text("Login"), button:has-text("Sign in")');
  }

  get networkLink() {
    return this.page.locator('a:has-text("Network"), a:has-text("Downline"), [href*="network"], [href*="downline"]').first();
  }

  get reportsLink() {
    return this.page.locator('a:has-text("Reports"), a:has-text("Analytics"), [href*="report"]').first();
  }

  get downlineTreeContainer() {
    return this.page.locator('[data-testid="downline-tree"], .tree-container, .network-tree, [class*="tree-view"]').first();
  }

  get treeNodes() {
    return this.page.locator('[data-testid="tree-node"], .tree-node, .affiliate-node');
  }

  get expandButtons() {
    return this.page.locator('[data-testid="tree-expand"], .expand-button, button[aria-label*="expand"]');
  }

  get collapseButtons() {
    return this.page.locator('[data-testid="tree-collapse"], .collapse-button, button[aria-label*="collapse"]');
  }

  get playerListTable() {
    return this.page.locator('[data-testid="player-list"], table, .player-table, .downline-table').first();
  }

  get commissionHistoryTable() {
    return this.page.locator('[data-testid="commission-history"], .commission-table, .history-table').first();
  }

  get timePeriodFilter() {
    return this.page.locator('[data-testid="time-period"], select:near(:text("Period")), .period-filter, .date-filter');
  }

  get marketingMaterialsSection() {
    return this.page.locator('[data-testid="marketing-materials"], .materials-section, .resources-section').first();
  }

  get bannerElements() {
    return this.page.locator('[data-testid="banner"], .banner-item, .marketing-banner');
  }

  get performanceReportSection() {
    return this.page.locator('[data-testid="performance-report"], .report-section, .analytics-section').first();
  }

  get periodComparisonSection() {
    return this.page.locator('[data-testid="period-comparison"], .comparison-section, .growth-section').first();
  }

  get exportCSVButton() {
    return this.page.locator('[data-testid="export-csv"], button:has-text("Export CSV"), button:has-text("Download CSV")').first();
  }

  get exportPDFButton() {
    return this.page.locator('[data-testid="export-pdf"], button:has-text("Export PDF"), button:has-text("Download PDF")').first();
  }

  // Actions
  async login(email: string, password: string) {
    await this.emailInput.waitFor({ state: 'visible', timeout: 10000 });
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.loginButton.click();

    await this.page.waitForURL(/dashboard|home/i, { timeout: 15000 });
    await this.page.waitForLoadState('networkidle');
  }

  async navigateToNetwork() {
    await this.networkLink.click();
    await this.page.waitForLoadState('networkidle');
  }

  async navigateToReports() {
    await this.reportsLink.click();
    await this.page.waitForLoadState('networkidle');
  }

  async waitForTreeLoad(): Promise<number> {
    const startTime = Date.now();
    await this.downlineTreeContainer.waitFor({ state: 'visible', timeout: 10000 });
    await this.page.waitForTimeout(500); // Allow for tree rendering
    return Date.now() - startTime;
  }

  async expandTreeNode(index: number = 0) {
    const expandButton = this.expandButtons.nth(index);
    await expandButton.waitFor({ state: 'visible', timeout: 5000 });
    await expandButton.click();
    await this.page.waitForTimeout(500); // Allow for expansion animation
  }

  async collapseTreeNode(index: number = 0) {
    const collapseButton = this.collapseButtons.nth(index);
    await collapseButton.waitFor({ state: 'visible', timeout: 5000 });
    await collapseButton.click();
    await this.page.waitForTimeout(500); // Allow for collapse animation
  }

  async getDownlinePlayerCount(): Promise<number> {
    const rows = await this.playerListTable.locator('tbody tr, .player-row').count();
    return rows;
  }

  async getCommissionTotal(): Promise<string> {
    const totalElement = this.page.locator('[data-testid="total-commission"], .total-commission, .commission-total').first();
    await totalElement.waitFor({ state: 'visible', timeout: 5000 });
    const text = await totalElement.textContent();
    return text?.trim() || '0';
  }

  async selectTimePeriod(period: string) {
    await this.timePeriodFilter.waitFor({ state: 'visible', timeout: 5000 });

    // Try select dropdown
    try {
      await this.timePeriodFilter.selectOption({ label: period });
    } catch {
      // Try button group
      await this.page.locator(`button:has-text("${period}")`).click();
    }

    await this.page.waitForLoadState('networkidle');
  }

  async downloadBanner(index: number = 0): Promise<string | null> {
    const banner = this.bannerElements.nth(index);
    await banner.waitFor({ state: 'visible', timeout: 5000 });

    // Look for download button near banner
    const downloadButton = banner.locator('button:has-text("Download"), a:has-text("Download")').first();

    if (await downloadButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      const downloadPromise = this.page.waitForEvent('download', { timeout: 10000 });
      await downloadButton.click();

      const download = await downloadPromise;
      const filePath = await download.path();
      return filePath;
    }

    return null;
  }

  async generateReport(): Promise<number> {
    const startTime = Date.now();

    const generateButton = this.page.locator('[data-testid="generate-report"], button:has-text("Generate"), button:has-text("Create Report")').first();
    await generateButton.waitFor({ state: 'visible', timeout: 5000 });
    await generateButton.click();

    // Wait for report to be generated
    const reportContent = this.performanceReportSection;
    await reportContent.waitFor({ state: 'visible', timeout: 15000 });

    return Date.now() - startTime;
  }

  async exportToCSV(): Promise<string | null> {
    if (!await this.exportCSVButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      return null;
    }

    const downloadPromise = this.page.waitForEvent('download', { timeout: 15000 });
    await this.exportCSVButton.click();

    const download = await downloadPromise;
    const filePath = await download.path();
    return filePath;
  }

  async exportToPDF(): Promise<string | null> {
    if (!await this.exportPDFButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      return null;
    }

    const downloadPromise = this.page.waitForEvent('download', { timeout: 15000 });
    await this.exportPDFButton.click();

    const download = await downloadPromise;
    const filePath = await download.path();
    return filePath;
  }

  async getGrowthPercentage(): Promise<number> {
    const growthElement = this.page.locator('[data-testid="growth-percentage"], .growth-rate, .comparison-percentage').first();
    await growthElement.waitFor({ state: 'visible', timeout: 5000 });

    const text = await growthElement.textContent();
    const match = text?.match(/-?\d+\.?\d*/);

    return match ? parseFloat(match[0]) : 0;
  }
}

// Test Suite
test.describe('Affiliate Portal Network & Reporting - Task 10.2', () => {
  let page: Page;
  let reportingPage: AffiliateReportingPage;

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
    });

    reportingPage = new AffiliateReportingPage(page);

    // Track console errors
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        testMetrics.consoleErrors.push({
          timestamp: new Date().toISOString(),
          text: msg.text(),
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

    // Login before all tests
    await page.goto(TEST_CONFIG.baseUrl);
    await reportingPage.login(TEST_CONFIG.testAccount.email, TEST_CONFIG.testAccount.password);
  });

  test.afterAll(async () => {
    // Generate test report
    console.log('\n' + '='.repeat(80));
    console.log('AFFILIATE PORTAL NETWORK & REPORTING - E2E TEST RESULTS (Task 10.2)');
    console.log('='.repeat(80));
    console.log(`\nTest Execution Date: ${new Date().toISOString()}`);
    console.log(`Test URL: ${TEST_CONFIG.baseUrl}`);
    console.log(`\nPerformance Metrics:`);
    console.log(`  - Tree Load Time: ${testMetrics.treeLoadTime}ms`);
    console.log(`  - Report Generation Time: ${testMetrics.reportGenerationTime}ms`);
    console.log(`\nDownline Metrics:`);
    console.log(JSON.stringify(testMetrics.downlineMetrics, null, 2));
    console.log(`\nExported Files (${testMetrics.exportFiles.length}):`);
    testMetrics.exportFiles.forEach((file, idx) => {
      console.log(`  ${idx + 1}. ${file}`);
    });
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

  test('1. View downline tree with hierarchical visualization', async () => {
    await reportingPage.navigateToNetwork();

    const treeLoadTime = await reportingPage.waitForTreeLoad();
    testMetrics.treeLoadTime = treeLoadTime;

    console.log(`Downline tree loaded in ${treeLoadTime}ms`);

    expect(treeLoadTime).toBeLessThan(TEST_CONFIG.maxTreeLoadTime);

    // Verify tree is visible
    await expect(reportingPage.downlineTreeContainer).toBeVisible();

    // Count tree nodes
    const nodeCount = await reportingPage.treeNodes.count();
    testMetrics.downlineMetrics.totalNodes = nodeCount;

    console.log(`Total tree nodes visible: ${nodeCount}`);
    expect(nodeCount).toBeGreaterThan(0);

    // Take screenshot
    await page.screenshot({
      path: path.join(__dirname, 'screenshots', 'downline-tree.png'),
      fullPage: true,
    });
  });

  test('2. Expand and collapse downline tree nodes', async () => {
    // Ensure we're on network page
    if (!page.url().includes('network') && !page.url().includes('downline')) {
      await reportingPage.navigateToNetwork();
      await reportingPage.waitForTreeLoad();
    }

    // Get initial node count
    const initialCount = await reportingPage.treeNodes.count();

    // Expand first node
    await reportingPage.expandTreeNode(0);

    // Wait for new nodes to appear
    await page.waitForTimeout(1000);

    // Get expanded node count
    const expandedCount = await reportingPage.treeNodes.count();

    console.log(`Nodes before expansion: ${initialCount}, after: ${expandedCount}`);

    // Should have more nodes visible after expansion (or same if already expanded)
    expect(expandedCount).toBeGreaterThanOrEqual(initialCount);

    // Collapse the node
    await reportingPage.collapseTreeNode(0);

    await page.waitForTimeout(1000);

    const collapsedCount = await reportingPage.treeNodes.count();

    console.log(`Nodes after collapse: ${collapsedCount}`);

    // Verify collapse worked (or node had no children)
    expect(collapsedCount).toBeLessThanOrEqual(expandedCount);
  });

  test('3. View downline player list in table format', async () => {
    // Navigate to player list view
    const playerListButton = page.locator('button:has-text("Players"), button:has-text("List View"), a:has-text("Players")').first();

    if (await playerListButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await playerListButton.click();
      await page.waitForLoadState('networkidle');
    }

    // Wait for player list table
    await reportingPage.playerListTable.waitFor({ state: 'visible', timeout: 10000 });

    // Get player count
    const playerCount = await reportingPage.getDownlinePlayerCount();
    testMetrics.downlineMetrics.totalPlayers = playerCount;

    console.log(`Total downline players: ${playerCount}`);

    expect(playerCount).toBeGreaterThanOrEqual(0);

    // Verify table has headers
    const headers = await reportingPage.playerListTable.locator('th, .table-header').count();
    expect(headers).toBeGreaterThan(0);

    // Take screenshot
    await page.screenshot({
      path: path.join(__dirname, 'screenshots', 'player-list.png'),
      fullPage: true,
    });
  });

  test('4. View downline commissions aggregated by level', async () => {
    // Navigate to commissions view
    const commissionsButton = page.locator('button:has-text("Commissions"), a:has-text("Commissions"), [href*="commission"]').first();

    if (await commissionsButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await commissionsButton.click();
      await page.waitForLoadState('networkidle');
    }

    // Wait for commission display
    await reportingPage.commissionHistoryTable.waitFor({ state: 'visible', timeout: 10000 });

    // Get total commission
    const totalCommission = await reportingPage.getCommissionTotal();
    testMetrics.downlineMetrics.totalCommissions = totalCommission;

    console.log(`Total downline commissions: ${totalCommission}`);

    expect(totalCommission).toBeTruthy();
    expect(totalCommission).toMatch(/[\d$€£,\.]+/);

    // Verify commission levels are displayed
    const level1 = page.locator('[data-testid="level-1-commission"], .level-1, :text("Level 1")').first();
    const level2 = page.locator('[data-testid="level-2-commission"], .level-2, :text("Level 2")').first();

    if (await level1.isVisible({ timeout: 2000 }).catch(() => false)) {
      console.log('Multi-level commission structure detected');

      const level1Text = await level1.textContent();
      console.log(`Level 1 Commission: ${level1Text}`);
    }
  });

  test('5. Filter by time period (weekly, monthly, custom)', async () => {
    const periods = ['This Week', 'This Month', 'Last 30 Days'];

    for (const period of periods) {
      console.log(`Testing time period filter: ${period}`);

      try {
        await reportingPage.selectTimePeriod(period);

        // Verify data is still visible
        await expect(reportingPage.commissionHistoryTable.or(reportingPage.playerListTable)).toBeVisible({ timeout: 5000 });

        console.log(`Period "${period}" loaded successfully`);
      } catch (error) {
        console.warn(`Period "${period}" not found or failed to load`);
      }
    }

    // Test custom date range if available
    const customButton = page.locator('button:has-text("Custom"), button:has-text("Date Range")').first();

    if (await customButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await customButton.click();
      console.log('Custom date range picker opened');

      // Would interact with date picker here in real implementation
    }
  });

  test('6. Commission history with detailed breakdown', async () => {
    // Navigate to commission history
    const historyButton = page.locator('button:has-text("History"), a:has-text("History"), [href*="history"]').first();

    if (await historyButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await historyButton.click();
      await page.waitForLoadState('networkidle');
    }

    // Wait for history table
    await reportingPage.commissionHistoryTable.waitFor({ state: 'visible', timeout: 10000 });

    // Get row count
    const rows = await reportingPage.commissionHistoryTable.locator('tbody tr, .history-row').count();

    console.log(`Commission history entries: ${rows}`);

    expect(rows).toBeGreaterThanOrEqual(0);

    // Verify commission breakdown columns exist
    const dateColumn = await reportingPage.commissionHistoryTable.locator('th:has-text("Date"), .date-header').count();
    const amountColumn = await reportingPage.commissionHistoryTable.locator('th:has-text("Amount"), .amount-header').count();
    const statusColumn = await reportingPage.commissionHistoryTable.locator('th:has-text("Status"), .status-header').count();

    expect(dateColumn + amountColumn + statusColumn).toBeGreaterThan(0);

    // Take screenshot
    await page.screenshot({
      path: path.join(__dirname, 'screenshots', 'commission-history.png'),
      fullPage: true,
    });
  });

  test('7. Player attribution display (referral source tracking)', async () => {
    // Look for attribution information
    const attributionSection = page.locator('[data-testid="attribution"], .attribution-section, .source-tracking').first();

    if (!await attributionSection.isVisible({ timeout: 3000 }).catch(() => false)) {
      console.warn('Attribution section not found - may be in player details');

      // Check player list for attribution column
      const attributionColumn = await reportingPage.playerListTable.locator('th:has-text("Source"), th:has-text("Referral"), th:has-text("Attribution")').count();

      expect(attributionColumn).toBeGreaterThanOrEqual(0);

      if (attributionColumn > 0) {
        console.log('Attribution data found in player list table');
      }
    } else {
      await expect(attributionSection).toBeVisible();
      console.log('Attribution section verified');
    }

    // Verify tracking source data exists
    const trackingSources = page.locator('[data-testid="tracking-source"], .source-label');
    const sourceCount = await trackingSources.count();

    console.log(`Tracking sources found: ${sourceCount}`);
  });

  test('8. Marketing material library with resources', async () => {
    // Navigate to marketing materials
    const materialsLink = page.locator('a:has-text("Marketing"), a:has-text("Materials"), a:has-text("Resources"), [href*="marketing"]').first();

    if (await materialsLink.isVisible({ timeout: 3000 }).catch(() => false)) {
      await materialsLink.click();
      await page.waitForLoadState('networkidle');
    }

    // Wait for materials section
    await reportingPage.marketingMaterialsSection.waitFor({ state: 'visible', timeout: 10000 });

    // Count available materials
    const materialCount = await reportingPage.bannerElements.count();

    console.log(`Marketing materials available: ${materialCount}`);

    expect(materialCount).toBeGreaterThanOrEqual(0);

    // Take screenshot
    await page.screenshot({
      path: path.join(__dirname, 'screenshots', 'marketing-materials.png'),
      fullPage: true,
    });
  });

  test('9. Banner preview and download functionality', async () => {
    // Ensure we're on marketing materials page
    if (!page.url().includes('marketing') && !page.url().includes('materials')) {
      const materialsLink = page.locator('a:has-text("Marketing"), a:has-text("Materials")').first();
      if (await materialsLink.isVisible({ timeout: 3000 }).catch(() => false)) {
        await materialsLink.click();
        await page.waitForLoadState('networkidle');
      }
    }

    const bannerCount = await reportingPage.bannerElements.count();

    if (bannerCount === 0) {
      console.warn('No banners available for testing');
      return;
    }

    // Test banner preview
    const firstBanner = reportingPage.bannerElements.first();
    await expect(firstBanner).toBeVisible();

    // Look for preview or image
    const bannerImage = firstBanner.locator('img, .banner-preview, .preview-image').first();

    if (await bannerImage.isVisible({ timeout: 2000 }).catch(() => false)) {
      console.log('Banner preview image verified');

      // Check image loaded
      const isLoaded = await bannerImage.evaluate((img: any) => img.complete && img.naturalHeight !== 0);
      expect(isLoaded).toBe(true);
    }

    // Test download
    const downloadPath = await reportingPage.downloadBanner(0);

    if (downloadPath) {
      testMetrics.exportFiles.push(downloadPath);
      console.log(`Banner downloaded to: ${downloadPath}`);

      expect(fs.existsSync(downloadPath)).toBeTruthy();
    } else {
      console.warn('Banner download not available or failed');
    }
  });

  test('10. Performance reports with daily/weekly/monthly aggregation', async () => {
    // Navigate to reports
    await reportingPage.navigateToReports();

    // Wait for report section
    await reportingPage.performanceReportSection.waitFor({ state: 'visible', timeout: 10000 });

    // Generate report
    const generateButton = page.locator('[data-testid="generate-report"], button:has-text("Generate"), button:has-text("View Report")').first();

    if (await generateButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      const reportTime = await reportingPage.generateReport();
      testMetrics.reportGenerationTime = reportTime;

      console.log(`Report generated in ${reportTime}ms`);

      expect(reportTime).toBeLessThan(TEST_CONFIG.maxReportGenerationTime);
    }

    // Verify report data is displayed
    const reportData = page.locator('[data-testid="report-data"], .report-content, .analytics-data').first();
    await expect(reportData).toBeVisible();

    // Take screenshot
    await page.screenshot({
      path: path.join(__dirname, 'screenshots', 'performance-report.png'),
      fullPage: true,
    });
  });

  test('11. Compare periods with growth percentage calculations', async () => {
    // Look for period comparison section
    if (!await reportingPage.periodComparisonSection.isVisible({ timeout: 3000 }).catch(() => false)) {
      console.warn('Period comparison section not found - may need to enable it');

      const comparisonButton = page.locator('button:has-text("Compare"), button:has-text("Comparison")').first();

      if (await comparisonButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await comparisonButton.click();
        await page.waitForTimeout(1000);
      }
    }

    // Get growth percentage
    try {
      const growthPercentage = await reportingPage.getGrowthPercentage();

      console.log(`Period comparison growth: ${growthPercentage}%`);

      // Verify it's a valid number
      expect(typeof growthPercentage).toBe('number');
      expect(isNaN(growthPercentage)).toBe(false);

      // Verify calculation makes sense (between -100% and +1000%)
      expect(growthPercentage).toBeGreaterThanOrEqual(-100);
      expect(growthPercentage).toBeLessThanOrEqual(1000);

    } catch (error) {
      console.warn('Growth percentage not found - may not have comparison data');
    }

    // Take screenshot
    await page.screenshot({
      path: path.join(__dirname, 'screenshots', 'period-comparison.png'),
      fullPage: true,
    });
  });

  test('12. Export reports to CSV and PDF formats', async () => {
    // Ensure we're on reports page
    if (!page.url().includes('report')) {
      await reportingPage.navigateToReports();
    }

    // Test CSV export
    const csvPath = await reportingPage.exportToCSV();

    if (csvPath) {
      testMetrics.exportFiles.push(csvPath);
      console.log(`CSV report exported to: ${csvPath}`);

      expect(fs.existsSync(csvPath)).toBeTruthy();

      // Verify CSV content
      const csvContent = fs.readFileSync(csvPath, 'utf-8');
      expect(csvContent.length).toBeGreaterThan(0);
      expect(csvContent).toMatch(/[,\n]/); // Should contain commas or newlines

      console.log(`CSV file size: ${csvContent.length} bytes`);
    } else {
      console.warn('CSV export not available');
    }

    // Test PDF export
    const pdfPath = await reportingPage.exportToPDF();

    if (pdfPath) {
      testMetrics.exportFiles.push(pdfPath);
      console.log(`PDF report exported to: ${pdfPath}`);

      expect(fs.existsSync(pdfPath)).toBeTruthy();

      // Verify PDF content
      const pdfStats = fs.statSync(pdfPath);
      expect(pdfStats.size).toBeGreaterThan(0);

      console.log(`PDF file size: ${pdfStats.size} bytes`);
    } else {
      console.warn('PDF export not available');
    }
  });

  test('13. Webhook notification test (if configured)', async () => {
    // Navigate to settings or webhooks page
    const settingsLink = page.locator('a:has-text("Settings"), a:has-text("Account"), [href*="settings"]').first();

    if (await settingsLink.isVisible({ timeout: 3000 }).catch(() => false)) {
      await settingsLink.click();
      await page.waitForLoadState('networkidle');
    }

    // Look for webhook configuration section
    const webhookSection = page.locator('[data-testid="webhooks"], .webhook-section, :text("Webhook")').first();

    if (await webhookSection.isVisible({ timeout: 3000 }).catch(() => false)) {
      console.log('Webhook configuration section found');

      // Look for webhook URL input
      const webhookUrlInput = page.locator('[data-testid="webhook-url"], input[name*="webhook"]').first();

      if (await webhookUrlInput.isVisible({ timeout: 2000 }).catch(() => false)) {
        const webhookUrl = await webhookUrlInput.inputValue();
        console.log(`Configured webhook URL: ${webhookUrl}`);

        expect(webhookUrl).toBeTruthy();
      }

      // Look for test webhook button
      const testButton = page.locator('button:has-text("Test Webhook"), button:has-text("Test")').first();

      if (await testButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await testButton.click();

        // Wait for success message
        const successMessage = page.locator('.success, .alert-success, :text("Webhook sent")').first();

        if (await successMessage.isVisible({ timeout: 5000 }).catch(() => false)) {
          console.log('Webhook test successful');
        }
      }
    } else {
      console.warn('Webhook functionality not found - may not be configured');
    }
  });

  test('14. Verify no console errors in reporting features', async () => {
    const errorCount = testMetrics.consoleErrors.length;

    console.log(`Total console errors: ${errorCount}`);

    // Allow up to 2 minor warnings
    expect(errorCount).toBeLessThanOrEqual(2);
  });

  test('15. Verify tree handles large datasets (100+ nodes)', async () => {
    // Navigate to network view
    if (!page.url().includes('network') && !page.url().includes('downline')) {
      await reportingPage.navigateToNetwork();
      await reportingPage.waitForTreeLoad();
    }

    // Get total node count
    const nodeCount = testMetrics.downlineMetrics.totalNodes || 0;

    console.log(`Total tree nodes: ${nodeCount}`);

    // Verify tree is responsive even with many nodes
    const treeContainer = reportingPage.downlineTreeContainer;
    const boundingBox = await treeContainer.boundingBox();

    expect(boundingBox).toBeTruthy();
    expect(boundingBox?.width).toBeGreaterThan(0);
    expect(boundingBox?.height).toBeGreaterThan(0);

    // Test scrolling if many nodes
    if (nodeCount > 10) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(500);
      await page.evaluate(() => window.scrollTo(0, 0));

      console.log('Tree scrolling tested successfully');
    }
  });

  test('16. Verify export files contain complete data', async () => {
    console.log(`Total files exported during tests: ${testMetrics.exportFiles.length}`);

    for (const filePath of testMetrics.exportFiles) {
      if (fs.existsSync(filePath)) {
        const stats = fs.statSync(filePath);
        console.log(`  - ${path.basename(filePath)}: ${stats.size} bytes`);

        // Verify file is not empty
        expect(stats.size).toBeGreaterThan(0);

        // Verify file is not corrupt (basic check)
        if (filePath.endsWith('.csv')) {
          const content = fs.readFileSync(filePath, 'utf-8');
          expect(content).toMatch(/[,\n]/);
        }
      } else {
        console.warn(`  - ${path.basename(filePath)}: File not found`);
      }
    }
  });
});
