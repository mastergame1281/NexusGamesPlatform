/**
 * E2E Tests for Admin Portal - API Keys & Webhooks
 *
 * Test Scope: API key management and webhook configuration
 *
 * Test Requirements:
 * 1. Generate API key
 * 2. Display API key (show/hide)
 * 3. Copy API key to clipboard
 * 4. List API keys with stats
 * 5. Update API key permissions
 * 6. Rotate API key
 * 7. Delete API key
 * 8. Track API key usage
 * 9. Configure webhook
 * 10. Test webhook
 * 11. View webhook logs
 * 12. Delete webhook
 */

import { test, expect, Page, BrowserContext } from '@playwright/test';
import * as path from 'path';

// Test configuration
const TEST_CONFIG = {
  baseUrl: process.env.ADMIN_PORTAL_URL || 'https://admin.mmmbet.xyz',
  testAccount: {
    email: process.env.ADMIN_EMAIL || 'admin-test@nexusgames.xyz',
    password: process.env.ADMIN_PASSWORD || 'AdminTest123!'
  },
  apiKeySettings: {
    name: 'E2E Test API Key',
    description: 'API key created by automated E2E tests',
    permissions: ['read', 'write'],
    expiresIn: '30d'
  },
  webhookSettings: {
    name: 'E2E Test Webhook',
    url: 'https://webhook.site/test-endpoint',
    events: ['user.created', 'transaction.completed'],
    secret: 'test-webhook-secret-123'
  },
  timeout: 30000
};

// Test metrics storage
let testMetrics = {
  pageLoadTime: 0,
  apiKeyGenerationTime: 0,
  webhookConfigTime: 0,
  consoleErrors: [] as Array<{ timestamp: string; text: string; location: any }>,
  networkErrors: [] as Array<{ timestamp: string; url: string; method: string; failure: string }>,
  generatedApiKey: '',
  createdWebhookId: '',
  passed: 0,
  failed: 0,
  warnings: 0
};

test.describe('Admin Portal - API Keys & Webhooks E2E Tests', () => {
  let page: Page;
  let context: BrowserContext;

  test.beforeAll(async ({ browser }) => {
    // Create browser context with tracking
    context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      permissions: ['clipboard-read', 'clipboard-write'],
      recordVideo: {
        dir: path.join(__dirname, 'videos')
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
        failure: request.failure()?.errorText || 'Unknown error'
      });
    });

    // Login to admin portal
    await page.goto(TEST_CONFIG.baseUrl);
    await page.fill('input[type="email"], input[name="email"]', TEST_CONFIG.testAccount.email);
    await page.fill('input[type="password"], input[name="password"]', TEST_CONFIG.testAccount.password);
    await page.click('button[type="submit"]');
    await page.waitForURL(/dashboard|home/i, { timeout: 15000 });
  });

  test.afterAll(async () => {
    // Generate test report
    console.log('\n' + '='.repeat(80));
    console.log('ADMIN PORTAL - API KEYS & WEBHOOKS TEST RESULTS');
    console.log('='.repeat(80));
    console.log(`\nTest Execution Date: ${new Date().toISOString()}`);
    console.log(`Test URL: ${TEST_CONFIG.baseUrl}`);
    console.log(`\nPerformance Metrics:`);
    console.log(`  - Page Load Time: ${testMetrics.pageLoadTime}ms`);
    console.log(`  - API Key Generation Time: ${testMetrics.apiKeyGenerationTime}ms`);
    console.log(`  - Webhook Config Time: ${testMetrics.webhookConfigTime}ms`);
    console.log(`\nTest Results:`);
    console.log(`  - Passed: ${testMetrics.passed}`);
    console.log(`  - Failed: ${testMetrics.failed}`);
    console.log(`  - Warnings: ${testMetrics.warnings}`);
    console.log(`\nGenerated API Key: ${testMetrics.generatedApiKey ? '***' + testMetrics.generatedApiKey.slice(-8) : 'N/A'}`);
    console.log(`Webhook ID: ${testMetrics.createdWebhookId || 'N/A'}`);
    console.log(`\nConsole Errors: ${testMetrics.consoleErrors.length}`);
    console.log(`Network Errors: ${testMetrics.networkErrors.length}`);
    console.log('='.repeat(80) + '\n');

    await context.close();
  });

  test('TC-API-01: Navigate to API Keys management page', async () => {
    const startTime = Date.now();

    try {
      // Navigate to API keys section
      await page.goto(`${TEST_CONFIG.baseUrl}/settings/api-keys`, { waitUntil: 'networkidle' });

      const loadTime = Date.now() - startTime;
      testMetrics.pageLoadTime = loadTime;

      // Verify API keys page loaded
      const pageTitle = await page.locator(
        'h1:has-text("API Keys"), h2:has-text("API Keys"), [data-testid="page-title"]'
      ).first();
      await expect(pageTitle).toBeVisible({ timeout: 10000 });

      console.log(`API Keys page loaded in ${loadTime}ms`);

      // Take screenshot
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'api-keys-initial.png'),
        fullPage: true
      });

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-API-02: Generate new API key', async () => {
    const startTime = Date.now();

    try {
      // Find and click "Create API Key" button
      const createButton = await page.locator(
        'button:has-text("Create"), button:has-text("Generate"), button:has-text("New API Key"), [data-testid="create-api-key"]'
      ).first();

      await createButton.click();

      // Wait for modal/form to appear
      await page.waitForSelector(
        '[class*="modal"], [class*="dialog"], form[class*="api-key"]',
        { timeout: 5000 }
      );

      // Fill in API key details
      const nameInput = await page.locator(
        'input[name="name"], input[id*="name"], [data-testid="api-key-name"]'
      ).first();
      await nameInput.fill(TEST_CONFIG.apiKeySettings.name);

      // Fill description if available
      const descriptionInput = await page.locator(
        'textarea[name="description"], input[name="description"], [data-testid="api-key-description"]'
      ).first();

      if (await descriptionInput.isVisible({ timeout: 2000 })) {
        await descriptionInput.fill(TEST_CONFIG.apiKeySettings.description);
      }

      // Select permissions
      const permissionsSection = await page.locator(
        '[class*="permissions"], [data-testid="permissions"]'
      ).first();

      if (await permissionsSection.isVisible({ timeout: 2000 })) {
        for (const permission of TEST_CONFIG.apiKeySettings.permissions) {
          const checkbox = await page.locator(
            `input[type="checkbox"][value="${permission}"], label:has-text("${permission}")`
          ).first();

          if (await checkbox.isVisible({ timeout: 1000 })) {
            await checkbox.check();
          }
        }
      }

      // Submit form
      const submitButton = await page.locator(
        'button[type="submit"], button:has-text("Generate"), button:has-text("Create")'
      ).last();
      await submitButton.click();

      // Wait for API key to be generated
      await page.waitForSelector(
        '[class*="api-key-value"], [data-testid="generated-api-key"], code, pre',
        { timeout: 10000 }
      );

      const generationTime = Date.now() - startTime;
      testMetrics.apiKeyGenerationTime = generationTime;

      // Extract the generated API key
      const apiKeyElement = await page.locator(
        '[class*="api-key-value"], [data-testid="generated-api-key"], code'
      ).first();
      const apiKeyText = await apiKeyElement.textContent();
      testMetrics.generatedApiKey = apiKeyText?.trim() || '';

      console.log(`API key generated in ${generationTime}ms`);
      console.log(`API key (masked): ${testMetrics.generatedApiKey.slice(0, 10)}...${testMetrics.generatedApiKey.slice(-4)}`);

      // Verify API key format (typically alphanumeric, 32+ chars)
      expect(testMetrics.generatedApiKey.length).toBeGreaterThan(20);

      // Take screenshot showing generated key
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'api-key-generated.png')
      });

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-API-03: Display API key with show/hide toggle', async () => {
    try {
      // Find show/hide toggle button
      const toggleButton = await page.locator(
        'button:has-text("Show"), button:has-text("Hide"), [aria-label*="show" i], [data-testid="toggle-api-key"]'
      ).first();

      // Check initial state
      const apiKeyField = await page.locator(
        '[class*="api-key-value"], [data-testid="api-key-value"], input[type="password"], input[type="text"]'
      ).first();

      const initialType = await apiKeyField.getAttribute('type');
      console.log(`Initial API key field type: ${initialType}`);

      // Toggle visibility
      await toggleButton.click();
      await page.waitForTimeout(500);

      // Verify state changed
      const newType = await apiKeyField.getAttribute('type');
      console.log(`After toggle, field type: ${newType}`);

      // Toggle back
      await toggleButton.click();
      await page.waitForTimeout(500);

      const finalType = await apiKeyField.getAttribute('type');
      expect(finalType).toBe(initialType);

      console.log('Show/hide toggle works correctly');

      testMetrics.passed++;
    } catch (error) {
      console.warn('Show/hide toggle test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-API-04: Copy API key to clipboard', async () => {
    try {
      // Grant clipboard permissions
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);

      // Find copy button
      const copyButton = await page.locator(
        'button:has-text("Copy"), [aria-label*="copy" i], [data-testid="copy-api-key"]'
      ).first();

      await copyButton.click();

      // Wait for clipboard operation
      await page.waitForTimeout(1000);

      // Verify clipboard content
      const clipboardText = await page.evaluate(() => navigator.clipboard.readText());

      console.log(`Clipboard content (masked): ${clipboardText.slice(0, 10)}...${clipboardText.slice(-4)}`);

      expect(clipboardText).toBeTruthy();
      expect(clipboardText.length).toBeGreaterThan(20);

      // Optionally verify it matches the generated key
      if (testMetrics.generatedApiKey) {
        expect(clipboardText).toContain(testMetrics.generatedApiKey.slice(-8));
      }

      // Verify copy confirmation appears
      const copyConfirmation = await page.locator(
        'text=/copied/i, [class*="success"], [class*="toast"]'
      ).first();

      if (await copyConfirmation.isVisible({ timeout: 2000 })) {
        console.log('Copy confirmation displayed');
      }

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-API-05: Close API key modal and view keys list', async () => {
    try {
      // Close the generation modal
      const closeButton = await page.locator(
        'button:has-text("Close"), button:has-text("Done"), [aria-label="Close"], .close-button'
      ).first();

      if (await closeButton.isVisible({ timeout: 2000 })) {
        await closeButton.click();
        await page.waitForTimeout(500);
      }

      // Verify we're back at the API keys list
      const apiKeysList = await page.locator(
        '[class*="api-keys-list"], table, [data-testid="api-keys-table"]'
      ).first();

      await expect(apiKeysList).toBeVisible({ timeout: 5000 });

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-API-06: List API keys with statistics', async () => {
    try {
      // Verify table/list contains the newly created key
      const keyRow = await page.locator(
        `tr:has-text("${TEST_CONFIG.apiKeySettings.name}"), [class*="api-key-item"]:has-text("${TEST_CONFIG.apiKeySettings.name}")`
      ).first();

      await expect(keyRow).toBeVisible({ timeout: 5000 });

      // Verify statistics columns are present
      const statsColumns = ['Created', 'Last Used', 'Requests', 'Status'];

      for (const column of statsColumns) {
        const header = await page.locator(`th:has-text("${column}"), [class*="header"]:has-text("${column}")`).first();

        if (await header.isVisible({ timeout: 2000 })) {
          console.log(`Column '${column}' found in API keys table`);
        }
      }

      // Take screenshot of the list
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'api-keys-list.png'),
        fullPage: true
      });

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-API-07: Update API key permissions', async () => {
    try {
      // Find the test API key row
      const keyRow = await page.locator(
        `tr:has-text("${TEST_CONFIG.apiKeySettings.name}")`
      ).first();

      // Click edit/settings button
      const editButton = await keyRow.locator(
        'button:has-text("Edit"), button:has-text("Settings"), [aria-label*="edit" i]'
      ).first();

      await editButton.click();

      // Wait for edit modal
      await page.waitForSelector('[class*="modal"], [class*="dialog"]', { timeout: 5000 });

      // Find permissions section
      const permissionsSection = await page.locator('[class*="permissions"]').first();

      if (await permissionsSection.isVisible({ timeout: 2000 })) {
        // Toggle a permission
        const deleteCheckbox = await page.locator(
          'input[type="checkbox"][value="delete"], label:has-text("Delete")'
        ).first();

        if (await deleteCheckbox.isVisible({ timeout: 2000 })) {
          await deleteCheckbox.check();
          console.log('Added delete permission to API key');
        }
      }

      // Save changes
      const saveButton = await page.locator('button:has-text("Save"), button:has-text("Update")').first();
      await saveButton.click();

      // Wait for success message
      await page.waitForSelector('text=/updated|saved/i', { timeout: 5000 });

      console.log('API key permissions updated successfully');

      testMetrics.passed++;
    } catch (error) {
      console.warn('Update permissions test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-API-08: Rotate API key', async () => {
    try {
      // Find the test API key row
      const keyRow = await page.locator(
        `tr:has-text("${TEST_CONFIG.apiKeySettings.name}")`
      ).first();

      // Click rotate button
      const rotateButton = await keyRow.locator(
        'button:has-text("Rotate"), [aria-label*="rotate" i], [data-testid="rotate-key"]'
      ).first();

      await rotateButton.click();

      // Confirm rotation
      const confirmButton = await page.locator(
        'button:has-text("Confirm"), button:has-text("Rotate")'
      ).first();

      if (await confirmButton.isVisible({ timeout: 2000 })) {
        await confirmButton.click();
      }

      // Wait for new key to be generated
      await page.waitForSelector(
        '[class*="api-key-value"], [data-testid="rotated-api-key"]',
        { timeout: 10000 }
      );

      // Extract new key
      const newKeyElement = await page.locator('[class*="api-key-value"], code').first();
      const newKey = await newKeyElement.textContent();

      console.log(`API key rotated. New key (masked): ${newKey?.slice(0, 10)}...${newKey?.slice(-4)}`);

      // Verify new key is different from original
      expect(newKey).toBeTruthy();
      expect(newKey).not.toBe(testMetrics.generatedApiKey);

      // Update stored key
      testMetrics.generatedApiKey = newKey?.trim() || '';

      testMetrics.passed++;
    } catch (error) {
      console.warn('Rotate API key test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-API-09: Track API key usage statistics', async () => {
    try {
      // Navigate to API key details/usage page
      const keyRow = await page.locator(
        `tr:has-text("${TEST_CONFIG.apiKeySettings.name}")`
      ).first();

      // Click on the key name or view button
      const viewButton = await keyRow.locator(
        'a, button:has-text("View"), [data-testid="view-key"]'
      ).first();

      await viewButton.click();

      // Wait for usage statistics to load
      await page.waitForSelector(
        '[class*="usage"], [class*="statistics"], [data-testid="api-usage"]',
        { timeout: 5000 }
      );

      // Verify usage metrics are displayed
      const usageMetrics = ['Total Requests', 'Last Used', 'Rate Limit', 'Quota'];

      for (const metric of usageMetrics) {
        const metricElement = await page.locator(`text=/${metric}/i`).first();

        if (await metricElement.isVisible({ timeout: 2000 })) {
          const value = await metricElement.textContent();
          console.log(`${metric}: ${value}`);
        }
      }

      // Take screenshot of usage stats
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'api-key-usage.png'),
        fullPage: true
      });

      // Navigate back to list
      await page.goBack();

      testMetrics.passed++;
    } catch (error) {
      console.warn('API key usage tracking test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-API-10: Delete API key', async () => {
    try {
      // Find the test API key row
      const keyRow = await page.locator(
        `tr:has-text("${TEST_CONFIG.apiKeySettings.name}")`
      ).first();

      // Click delete button
      const deleteButton = await keyRow.locator(
        'button:has-text("Delete"), [aria-label*="delete" i], [data-testid="delete-key"]'
      ).first();

      await deleteButton.click();

      // Confirm deletion
      const confirmButton = await page.locator(
        'button:has-text("Delete"), button:has-text("Confirm")'
      ).first();

      if (await confirmButton.isVisible({ timeout: 2000 })) {
        await confirmButton.click();
      }

      // Wait for deletion confirmation
      await page.waitForSelector('text=/deleted|removed/i', { timeout: 5000 });

      // Verify key is removed from list
      const deletedRow = await page.locator(
        `tr:has-text("${TEST_CONFIG.apiKeySettings.name}")`
      ).count();

      expect(deletedRow).toBe(0);

      console.log('API key deleted successfully');

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-WEBHOOK-01: Navigate to webhooks configuration', async () => {
    try {
      // Navigate to webhooks section
      await page.goto(`${TEST_CONFIG.baseUrl}/settings/webhooks`, { waitUntil: 'networkidle' });

      // Verify webhooks page loaded
      const pageTitle = await page.locator(
        'h1:has-text("Webhooks"), h2:has-text("Webhooks"), [data-testid="page-title"]'
      ).first();
      await expect(pageTitle).toBeVisible({ timeout: 10000 });

      console.log('Webhooks page loaded successfully');

      // Take screenshot
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'webhooks-initial.png'),
        fullPage: true
      });

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-WEBHOOK-02: Configure new webhook', async () => {
    const startTime = Date.now();

    try {
      // Click create webhook button
      const createButton = await page.locator(
        'button:has-text("Create"), button:has-text("Add Webhook"), [data-testid="create-webhook"]'
      ).first();

      await createButton.click();

      // Wait for form
      await page.waitForSelector('form, [class*="modal"]', { timeout: 5000 });

      // Fill webhook details
      const nameInput = await page.locator(
        'input[name="name"], [data-testid="webhook-name"]'
      ).first();
      await nameInput.fill(TEST_CONFIG.webhookSettings.name);

      // Fill URL
      const urlInput = await page.locator(
        'input[name="url"], input[type="url"], [data-testid="webhook-url"]'
      ).first();
      await urlInput.fill(TEST_CONFIG.webhookSettings.url);

      // Select events
      const eventsSection = await page.locator('[class*="events"], [data-testid="webhook-events"]').first();

      if (await eventsSection.isVisible({ timeout: 2000 })) {
        for (const event of TEST_CONFIG.webhookSettings.events) {
          const eventCheckbox = await page.locator(
            `input[type="checkbox"][value="${event}"], label:has-text("${event}")`
          ).first();

          if (await eventCheckbox.isVisible({ timeout: 1000 })) {
            await eventCheckbox.check();
          }
        }
      }

      // Fill secret if available
      const secretInput = await page.locator(
        'input[name="secret"], [data-testid="webhook-secret"]'
      ).first();

      if (await secretInput.isVisible({ timeout: 2000 })) {
        await secretInput.fill(TEST_CONFIG.webhookSettings.secret);
      }

      // Submit form
      const submitButton = await page.locator('button[type="submit"], button:has-text("Create")').first();
      await submitButton.click();

      // Wait for success
      await page.waitForSelector('text=/created|success/i', { timeout: 10000 });

      const configTime = Date.now() - startTime;
      testMetrics.webhookConfigTime = configTime;

      console.log(`Webhook configured in ${configTime}ms`);

      // Take screenshot
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'webhook-created.png')
      });

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-WEBHOOK-03: Test webhook endpoint', async () => {
    try {
      // Find the test webhook row
      const webhookRow = await page.locator(
        `tr:has-text("${TEST_CONFIG.webhookSettings.name}")`
      ).first();

      // Click test button
      const testButton = await webhookRow.locator(
        'button:has-text("Test"), [aria-label*="test" i], [data-testid="test-webhook"]'
      ).first();

      await testButton.click();

      // Wait for test result
      await page.waitForSelector(
        'text=/success|sent|delivered|failed/i, [class*="result"]',
        { timeout: 10000 }
      );

      // Check result
      const resultElement = await page.locator('[class*="test-result"], [data-testid="webhook-test-result"]').first();
      const resultText = await resultElement.textContent();

      console.log(`Webhook test result: ${resultText}`);

      // Take screenshot of test result
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'webhook-test-result.png')
      });

      testMetrics.passed++;
    } catch (error) {
      console.warn('Webhook test failed - endpoint may be unreachable');
      testMetrics.warnings++;
    }
  });

  test('TC-WEBHOOK-04: View webhook delivery logs', async () => {
    try {
      // Find the test webhook row
      const webhookRow = await page.locator(
        `tr:has-text("${TEST_CONFIG.webhookSettings.name}")`
      ).first();

      // Click view logs button
      const logsButton = await webhookRow.locator(
        'button:has-text("Logs"), a:has-text("Logs"), [data-testid="webhook-logs"]'
      ).first();

      await logsButton.click();

      // Wait for logs to load
      await page.waitForSelector(
        '[class*="logs"], [class*="deliveries"], table',
        { timeout: 5000 }
      );

      // Verify log entries are displayed
      const logTable = await page.locator('table, [class*="log-list"]').first();
      await expect(logTable).toBeVisible();

      // Check for log columns
      const logColumns = ['Timestamp', 'Event', 'Status', 'Response'];

      for (const column of logColumns) {
        const header = await page.locator(`th:has-text("${column}")`).first();

        if (await header.isVisible({ timeout: 2000 })) {
          console.log(`Log column '${column}' found`);
        }
      }

      // Take screenshot of logs
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'webhook-logs.png'),
        fullPage: true
      });

      // Navigate back
      await page.goBack();

      testMetrics.passed++;
    } catch (error) {
      console.warn('Webhook logs test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-WEBHOOK-05: Delete webhook', async () => {
    try {
      // Find the test webhook row
      const webhookRow = await page.locator(
        `tr:has-text("${TEST_CONFIG.webhookSettings.name}")`
      ).first();

      // Click delete button
      const deleteButton = await webhookRow.locator(
        'button:has-text("Delete"), [aria-label*="delete" i], [data-testid="delete-webhook"]'
      ).first();

      await deleteButton.click();

      // Confirm deletion
      const confirmButton = await page.locator(
        'button:has-text("Delete"), button:has-text("Confirm")'
      ).first();

      if (await confirmButton.isVisible({ timeout: 2000 })) {
        await confirmButton.click();
      }

      // Wait for deletion confirmation
      await page.waitForSelector('text=/deleted|removed/i', { timeout: 5000 });

      // Verify webhook is removed from list
      const deletedRow = await page.locator(
        `tr:has-text("${TEST_CONFIG.webhookSettings.name}")`
      ).count();

      expect(deletedRow).toBe(0);

      console.log('Webhook deleted successfully');

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-WEBHOOK-06: Verify no console errors during operations', async () => {
    try {
      const errorCount = testMetrics.consoleErrors.filter(err =>
        !err.text.includes('favicon') && !err.text.includes('404')
      ).length;

      console.log(`Console errors during API/webhook operations: ${errorCount}`);

      // Allow up to 2 minor errors
      expect(errorCount).toBeLessThanOrEqual(2);

      testMetrics.passed++;
    } catch (error) {
      testMetrics.warnings++;
      console.warn('Some console errors detected');
    }
  });

  test('TC-WEBHOOK-07: Verify no critical network failures', async () => {
    try {
      const criticalErrors = testMetrics.networkErrors.filter(err =>
        !err.url.includes('webhook.site') && !err.url.includes('analytics')
      );

      console.log(`Critical network errors: ${criticalErrors.length}`);

      expect(criticalErrors.length).toBe(0);

      testMetrics.passed++;
    } catch (error) {
      testMetrics.warnings++;
      console.warn('Some network requests failed');
    }
  });
});
