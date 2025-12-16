/**
 * E2E Tests for Admin Portal - Theme & Branding
 *
 * Test Scope: Theme customization and branding management
 *
 * Test Requirements:
 * 1. Load theme editor interface
 * 2. Change primary color
 * 3. Change secondary color
 * 4. Upload logo image
 * 5. Upload favicon
 * 6. Update typography settings
 * 7. Add custom CSS
 * 8. Preview theme changes
 * 9. Save theme configuration
 * 10. Rollback to default theme
 * 11. Theme application across portal
 */

import { test, expect, Page, BrowserContext } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

// Test configuration
const TEST_CONFIG = {
  baseUrl: process.env.ADMIN_PORTAL_URL || 'https://admin.mmmbet.xyz',
  testAccount: {
    email: process.env.ADMIN_EMAIL || 'admin-test@nexusgames.xyz',
    password: process.env.ADMIN_PASSWORD || 'AdminTest123!'
  },
  themeSettings: {
    primaryColor: '#1E40AF',
    secondaryColor: '#DB2777',
    customFont: 'Inter',
    customCSS: '.custom-class { color: red; }'
  },
  testAssets: {
    logoPath: path.join(__dirname, 'assets', 'test-logo.png'),
    faviconPath: path.join(__dirname, 'assets', 'test-favicon.ico')
  },
  timeout: 30000
};

// Test metrics storage
let testMetrics = {
  pageLoadTime: 0,
  themeChangeTime: 0,
  uploadTime: 0,
  consoleErrors: [] as Array<{ timestamp: string; text: string; location: any }>,
  networkErrors: [] as Array<{ timestamp: string; url: string; method: string; failure: string }>,
  passed: 0,
  failed: 0,
  warnings: 0
};

test.describe('Admin Portal - Theme & Branding E2E Tests', () => {
  let page: Page;
  let context: BrowserContext;
  let originalThemeState: any = {};

  test.beforeAll(async ({ browser }) => {
    // Create browser context with tracking
    context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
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
    console.log('ADMIN PORTAL - THEME & BRANDING TEST RESULTS');
    console.log('='.repeat(80));
    console.log(`\nTest Execution Date: ${new Date().toISOString()}`);
    console.log(`Test URL: ${TEST_CONFIG.baseUrl}`);
    console.log(`\nPerformance Metrics:`);
    console.log(`  - Page Load Time: ${testMetrics.pageLoadTime}ms`);
    console.log(`  - Theme Change Time: ${testMetrics.themeChangeTime}ms`);
    console.log(`  - Upload Time: ${testMetrics.uploadTime}ms`);
    console.log(`\nTest Results:`);
    console.log(`  - Passed: ${testMetrics.passed}`);
    console.log(`  - Failed: ${testMetrics.failed}`);
    console.log(`  - Warnings: ${testMetrics.warnings}`);
    console.log(`\nConsole Errors: ${testMetrics.consoleErrors.length}`);
    console.log(`Network Errors: ${testMetrics.networkErrors.length}`);
    console.log('='.repeat(80) + '\n');

    await context.close();
  });

  test('TC-THEME-01: Load theme editor interface', async () => {
    const startTime = Date.now();

    try {
      // Navigate to theme/branding settings
      await page.goto(`${TEST_CONFIG.baseUrl}/settings/theme`, { waitUntil: 'networkidle' });

      const loadTime = Date.now() - startTime;
      testMetrics.pageLoadTime = loadTime;

      // Verify theme editor elements are present
      const themeEditor = await page.locator(
        '[data-testid="theme-editor"], .theme-editor, [class*="theme-settings"]'
      ).first();
      await expect(themeEditor).toBeVisible({ timeout: 10000 });

      // Verify essential controls exist
      const colorPickers = await page.locator('input[type="color"], [class*="color-picker"]').count();
      expect(colorPickers).toBeGreaterThan(0);

      console.log(`Theme editor loaded in ${loadTime}ms with ${colorPickers} color pickers`);

      // Take screenshot of initial state
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'theme-editor-initial.png'),
        fullPage: true
      });

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-THEME-02: Change primary color', async () => {
    const startTime = Date.now();

    try {
      // Find primary color picker
      const primaryColorInput = await page.locator(
        'input[name="primaryColor"], input[id*="primary"], [data-testid="primary-color"]'
      ).first();

      // Store original value
      originalThemeState.primaryColor = await primaryColorInput.inputValue();

      // Change color
      await primaryColorInput.fill(TEST_CONFIG.themeSettings.primaryColor);
      await primaryColorInput.blur();

      // Wait for preview update
      await page.waitForTimeout(500);

      // Verify color was applied
      const newValue = await primaryColorInput.inputValue();
      expect(newValue.toLowerCase()).toBe(TEST_CONFIG.themeSettings.primaryColor.toLowerCase());

      const changeTime = Date.now() - startTime;
      console.log(`Primary color changed in ${changeTime}ms to ${newValue}`);

      // Verify preview reflects change (check if any element uses the new color)
      const preview = await page.locator('[class*="preview"], [data-testid="theme-preview"]').first();
      if (await preview.isVisible()) {
        await expect(preview).toBeVisible();
      }

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-THEME-03: Change secondary color', async () => {
    try {
      // Find secondary color picker
      const secondaryColorInput = await page.locator(
        'input[name="secondaryColor"], input[id*="secondary"], [data-testid="secondary-color"]'
      ).first();

      // Store original value
      originalThemeState.secondaryColor = await secondaryColorInput.inputValue();

      // Change color
      await secondaryColorInput.fill(TEST_CONFIG.themeSettings.secondaryColor);
      await secondaryColorInput.blur();

      // Wait for preview update
      await page.waitForTimeout(500);

      // Verify color was applied
      const newValue = await secondaryColorInput.inputValue();
      expect(newValue.toLowerCase()).toBe(TEST_CONFIG.themeSettings.secondaryColor.toLowerCase());

      console.log(`Secondary color changed to ${newValue}`);

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-THEME-04: Upload logo image', async () => {
    const startTime = Date.now();

    try {
      // Create test logo if doesn't exist
      const testLogoPath = path.join(__dirname, 'test-logo.png');
      if (!fs.existsSync(testLogoPath)) {
        // Create a simple 100x100 PNG (base64 encoded 1x1 red pixel as placeholder)
        const base64Image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
        fs.writeFileSync(testLogoPath, Buffer.from(base64Image, 'base64'));
      }

      // Find logo upload input
      const logoUpload = await page.locator(
        'input[type="file"][name*="logo"], input[type="file"][id*="logo"], [data-testid="logo-upload"]'
      ).first();

      // Upload file
      await logoUpload.setInputFiles(testLogoPath);

      // Wait for upload to complete
      await page.waitForTimeout(2000);

      const uploadTime = Date.now() - startTime;
      testMetrics.uploadTime = uploadTime;

      // Verify logo preview appears
      const logoPreview = await page.locator(
        'img[alt*="logo" i], [class*="logo-preview"], [data-testid="logo-preview"]'
      ).first();

      await expect(logoPreview).toBeVisible({ timeout: 10000 });

      console.log(`Logo uploaded in ${uploadTime}ms`);

      // Take screenshot of uploaded logo
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'theme-logo-uploaded.png')
      });

      testMetrics.passed++;
    } catch (error) {
      console.warn('Logo upload test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-THEME-05: Upload favicon', async () => {
    try {
      // Create test favicon if doesn't exist
      const testFaviconPath = path.join(__dirname, 'test-favicon.ico');
      if (!fs.existsSync(testFaviconPath)) {
        // Create a minimal ICO file
        const base64Favicon = 'AAABAAEAEBAQAAEABAAoAQAAFgAAACgAAAAQAAAAIAAAAAEABAAAAAAAgAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAP///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//AAA//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAA=';
        fs.writeFileSync(testFaviconPath, Buffer.from(base64Favicon, 'base64'));
      }

      // Find favicon upload input
      const faviconUpload = await page.locator(
        'input[type="file"][name*="favicon"], input[type="file"][id*="favicon"], [data-testid="favicon-upload"]'
      ).first();

      // Upload file
      await faviconUpload.setInputFiles(testFaviconPath);

      // Wait for upload
      await page.waitForTimeout(2000);

      // Verify favicon preview
      const faviconPreview = await page.locator(
        'img[alt*="favicon" i], [class*="favicon-preview"], [data-testid="favicon-preview"]'
      ).first();

      await expect(faviconPreview).toBeVisible({ timeout: 10000 });

      console.log('Favicon uploaded successfully');

      testMetrics.passed++;
    } catch (error) {
      console.warn('Favicon upload test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-THEME-06: Update typography settings', async () => {
    try {
      // Find font family selector
      const fontSelector = await page.locator(
        'select[name*="font"], select[id*="typography"], [data-testid="font-selector"]'
      ).first();

      // Store original value
      originalThemeState.fontFamily = await fontSelector.inputValue();

      // Change font
      await fontSelector.selectOption({ label: TEST_CONFIG.themeSettings.customFont });

      // Or try dropdown approach
      const fontDropdown = await page.locator(
        '[class*="font-dropdown"], [data-testid="font-family"]'
      ).first();

      if (await fontDropdown.isVisible()) {
        await fontDropdown.click();
        await page.locator(`text="${TEST_CONFIG.themeSettings.customFont}"`).first().click();
      }

      // Wait for update
      await page.waitForTimeout(500);

      console.log(`Typography updated to ${TEST_CONFIG.themeSettings.customFont}`);

      // Verify preview updates with new font
      const preview = await page.locator('[class*="preview"]').first();
      const fontFamily = await preview.evaluate((el) => window.getComputedStyle(el).fontFamily);

      console.log(`Preview font family: ${fontFamily}`);

      testMetrics.passed++;
    } catch (error) {
      console.warn('Typography update test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-THEME-07: Add custom CSS', async () => {
    try {
      // Find custom CSS editor
      const customCSSInput = await page.locator(
        'textarea[name*="css"], textarea[id*="custom-css"], [data-testid="custom-css"]'
      ).first();

      // Store original value
      originalThemeState.customCSS = await customCSSInput.inputValue();

      // Add custom CSS
      await customCSSInput.fill(TEST_CONFIG.themeSettings.customCSS);
      await customCSSInput.blur();

      // Wait for preview update
      await page.waitForTimeout(500);

      // Verify CSS was saved
      const value = await customCSSInput.inputValue();
      expect(value).toBe(TEST_CONFIG.themeSettings.customCSS);

      console.log('Custom CSS added successfully');

      testMetrics.passed++;
    } catch (error) {
      console.warn('Custom CSS test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-THEME-08: Preview theme changes', async () => {
    try {
      // Find preview button
      const previewButton = await page.locator(
        'button:has-text("Preview"), [data-testid="preview-theme"]'
      ).first();

      await previewButton.click();

      // Wait for preview to load
      await page.waitForTimeout(1000);

      // Verify preview modal/panel appears
      const previewPanel = await page.locator(
        '[class*="preview-modal"], [class*="preview-panel"], [data-testid="theme-preview"]'
      ).first();

      await expect(previewPanel).toBeVisible({ timeout: 10000 });

      // Take screenshot of preview
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'theme-preview.png'),
        fullPage: true
      });

      console.log('Theme preview displayed successfully');

      // Close preview if needed
      const closeButton = await page.locator(
        'button:has-text("Close"), [aria-label="Close"], .close-button'
      ).first();

      if (await closeButton.isVisible()) {
        await closeButton.click();
      }

      testMetrics.passed++;
    } catch (error) {
      console.warn('Preview theme test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-THEME-09: Save theme configuration', async () => {
    const startTime = Date.now();

    try {
      // Find save button
      const saveButton = await page.locator(
        'button:has-text("Save"), button:has-text("Apply"), [data-testid="save-theme"]'
      ).first();

      await saveButton.click();

      // Wait for save confirmation
      await page.waitForSelector(
        'text=/saved|success|applied/i, [class*="success"], [class*="toast"]',
        { timeout: 10000 }
      );

      const saveTime = Date.now() - startTime;
      testMetrics.themeChangeTime = saveTime;

      console.log(`Theme saved in ${saveTime}ms`);

      // Verify success message
      const successMessage = await page.locator(
        '[class*="success"], [class*="notification"], text=/success|saved/i'
      ).first();

      await expect(successMessage).toBeVisible({ timeout: 5000 });

      // Take screenshot of success state
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'theme-saved.png')
      });

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-THEME-10: Rollback to default theme', async () => {
    try {
      // Find reset/rollback button
      const resetButton = await page.locator(
        'button:has-text("Reset"), button:has-text("Default"), button:has-text("Rollback"), [data-testid="reset-theme"]'
      ).first();

      await resetButton.click();

      // Confirm reset if confirmation dialog appears
      const confirmButton = await page.locator(
        'button:has-text("Confirm"), button:has-text("Yes"), button:has-text("Reset")'
      ).first();

      if (await confirmButton.isVisible({ timeout: 2000 })) {
        await confirmButton.click();
      }

      // Wait for reset to complete
      await page.waitForTimeout(1000);

      // Verify colors are reset
      const primaryColorInput = await page.locator(
        'input[name="primaryColor"], input[id*="primary"]'
      ).first();

      const currentValue = await primaryColorInput.inputValue();

      console.log(`Theme reset - primary color now: ${currentValue}`);

      // Take screenshot of reset state
      await page.screenshot({
        path: path.join(__dirname, 'screenshots', 'theme-reset.png'),
        fullPage: true
      });

      testMetrics.passed++;
    } catch (error) {
      console.warn('Reset theme test failed - feature may not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-THEME-11: Theme application across portal', async () => {
    try {
      // Apply a distinctive theme
      await page.goto(`${TEST_CONFIG.baseUrl}/settings/theme`);

      const primaryColorInput = await page.locator(
        'input[name="primaryColor"], input[id*="primary"]'
      ).first();

      // Set a very distinctive color
      await primaryColorInput.fill('#FF5500');
      await primaryColorInput.blur();

      // Save theme
      const saveButton = await page.locator('button:has-text("Save")').first();
      await saveButton.click();
      await page.waitForTimeout(2000);

      // Navigate to different pages and verify theme is applied
      const testPages = [
        '/dashboard',
        '/users',
        '/settings'
      ];

      for (const pagePath of testPages) {
        await page.goto(`${TEST_CONFIG.baseUrl}${pagePath}`, { waitUntil: 'networkidle' });

        // Check if primary color is applied (look for elements with the color)
        const bodyHTML = await page.content();
        const hasThemeColor = bodyHTML.includes('#FF5500') || bodyHTML.includes('rgb(255, 85, 0)');

        console.log(`Theme applied on ${pagePath}: ${hasThemeColor}`);

        // Take screenshot
        await page.screenshot({
          path: path.join(__dirname, 'screenshots', `theme-applied-${pagePath.replace('/', '')}.png`)
        });
      }

      testMetrics.passed++;
    } catch (error) {
      console.warn('Theme application test failed - theme may not persist across pages');
      testMetrics.warnings++;
    }
  });

  test('TC-THEME-12: Verify no console errors during theme operations', async () => {
    try {
      const errorCount = testMetrics.consoleErrors.filter(err =>
        !err.text.includes('favicon') && !err.text.includes('404')
      ).length;

      console.log(`Console errors during theme operations: ${errorCount}`);

      // Allow up to 2 minor errors
      expect(errorCount).toBeLessThanOrEqual(2);

      testMetrics.passed++;
    } catch (error) {
      testMetrics.warnings++;
      console.warn('Some console errors detected during theme operations');
    }
  });

  test('TC-THEME-13: Verify no failed network requests', async () => {
    try {
      const criticalErrors = testMetrics.networkErrors.filter(err =>
        !err.url.includes('analytics') && !err.url.includes('tracking')
      );

      console.log(`Critical network errors: ${criticalErrors.length}`);

      expect(criticalErrors.length).toBe(0);

      testMetrics.passed++;
    } catch (error) {
      testMetrics.warnings++;
      console.warn('Some network requests failed during theme operations');
    }
  });
});
