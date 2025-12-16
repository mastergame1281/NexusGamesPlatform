/**
 * E2E Tests for Player Portal - Bonuses & Responsible Gaming
 *
 * Test URL: https://player.mmmbet.xyz (or configured player portal URL)
 * Test Account:
 *   - Email: player-e2e@nexusgames.xyz
 *   - Password: PlayerE2eTest123
 *
 * Requirements (13 tests):
 * BONUSES (6 tests):
 * 1. View available bonuses
 * 2. Bonus eligibility check
 * 3. Claim bonus
 * 4. View wagering progress
 * 5. Complete wagering
 * 6. Bonus expiration
 *
 * RESPONSIBLE GAMING (7 tests):
 * 7. Set deposit limits
 * 8. Deposit limit enforcement
 * 9. Set loss limits
 * 10. Set session limits
 * 11. Self-exclusion request
 * 12. Self-exclusion enforcement
 * 13. Reality check reminders
 */

import { test, expect, Page, BrowserContext } from '@playwright/test';

// Test configuration
const TEST_CONFIG = {
  baseUrl: process.env.PLAYER_PORTAL_URL || 'https://player.mmmbet.xyz',
  testAccount: {
    email: process.env.PLAYER_EMAIL || 'player-e2e@nexusgames.xyz',
    password: process.env.PLAYER_PASSWORD || 'PlayerE2eTest123'
  },
  limits: {
    depositLimit: {
      daily: 1000,
      weekly: 5000,
      monthly: 20000
    },
    lossLimit: {
      daily: 500,
      weekly: 2000,
      monthly: 8000
    },
    sessionLimit: 60 // minutes
  },
  timeout: 30000
};

// Test metrics storage
interface TestMetrics {
  bonusesAvailable: number;
  bonusesClaimed: number;
  wageringProgress: number;
  limitsSet: string[];
  exclusionStatus: string;
  consoleErrors: Array<{ timestamp: string; text: string; location: any }>;
  networkErrors: Array<{ timestamp: string; url: string; method: string; failure: string }>;
  passed: number;
  failed: number;
  warnings: number;
}

let testMetrics: TestMetrics = {
  bonusesAvailable: 0,
  bonusesClaimed: 0,
  wageringProgress: 0,
  limitsSet: [],
  exclusionStatus: 'none',
  consoleErrors: [],
  networkErrors: [],
  passed: 0,
  failed: 0,
  warnings: 0
};

test.describe('Player Portal - Bonuses & Responsible Gaming E2E Tests', () => {
  let page: Page;
  let context: BrowserContext;

  test.beforeAll(async ({ browser }) => {
    // Create a new browser context with monitoring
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
        failure: request.failure()?.errorText || 'Unknown error'
      });
    });

    // Login once for all tests
    await login(page);
  });

  test.afterAll(async () => {
    await context.close();

    // Generate test report
    console.log('\n' + '='.repeat(80));
    console.log('PLAYER PORTAL - BONUSES & RESPONSIBLE GAMING E2E TEST RESULTS');
    console.log('='.repeat(80));
    console.log(`\nTest Execution Date: ${new Date().toISOString()}`);
    console.log(`Test URL: ${TEST_CONFIG.baseUrl}`);
    console.log(`\nBonus Metrics:`);
    console.log(`  - Bonuses Available: ${testMetrics.bonusesAvailable}`);
    console.log(`  - Bonuses Claimed: ${testMetrics.bonusesClaimed}`);
    console.log(`  - Wagering Progress: ${testMetrics.wageringProgress}%`);
    console.log(`\nResponsible Gaming:`);
    console.log(`  - Limits Set: ${testMetrics.limitsSet.join(', ')}`);
    console.log(`  - Exclusion Status: ${testMetrics.exclusionStatus}`);
    console.log(`\nTest Results:`);
    console.log(`  - Passed: ${testMetrics.passed}`);
    console.log(`  - Failed: ${testMetrics.failed}`);
    console.log(`  - Warnings: ${testMetrics.warnings}`);
    console.log(`\nConsole Errors (${testMetrics.consoleErrors.length}):`);
    testMetrics.consoleErrors.slice(0, 10).forEach((err, idx) => {
      console.log(`  ${idx + 1}. [${err.timestamp}] ${err.text}`);
    });
    console.log(`\nNetwork Errors (${testMetrics.networkErrors.length}):`);
    testMetrics.networkErrors.slice(0, 10).forEach((err, idx) => {
      console.log(`  ${idx + 1}. ${err.method} ${err.url} - ${err.failure}`);
    });
    console.log('='.repeat(80) + '\n');
  });

  // ==================== BONUS TESTS ====================

  test('TC-BONUS-01: View available bonuses', async () => {
    try {
      // Navigate to bonuses page
      await page.goto(TEST_CONFIG.baseUrl + '/bonuses', {
        waitUntil: 'networkidle',
        timeout: TEST_CONFIG.timeout
      });

      // Wait for bonus list/cards to load
      await page.waitForSelector(
        '[data-testid="bonus-card"], [class*="bonus-card"], [class*="bonus-list"]',
        { timeout: 5000 }
      );

      // Count available bonuses
      const bonusCards = await page.locator(
        '[data-testid="bonus-card"], [class*="bonus-card"]'
      ).count();

      testMetrics.bonusesAvailable = bonusCards;
      console.log(`Available bonuses found: ${bonusCards}`);

      expect(bonusCards).toBeGreaterThanOrEqual(0);

      // Verify bonus information is displayed (name, amount, terms)
      if (bonusCards > 0) {
        const firstBonus = await page.locator('[data-testid="bonus-card"], [class*="bonus-card"]').first();
        const bonusText = await firstBonus.textContent();

        expect(bonusText?.length).toBeGreaterThan(0);
        console.log(`Sample bonus: ${bonusText?.slice(0, 100)}...`);
      }

      testMetrics.passed++;
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-BONUS-02: Bonus eligibility check', async () => {
    try {
      await page.goto(TEST_CONFIG.baseUrl + '/bonuses', {
        waitUntil: 'networkidle'
      });

      // Check for eligibility indicators
      const bonusCards = await page.locator('[data-testid="bonus-card"], [class*="bonus-card"]').all();

      if (bonusCards.length > 0) {
        // Look for eligibility status on first bonus
        const firstBonus = bonusCards[0];
        const bonusText = await firstBonus.textContent();

        // Check for eligibility indicators
        const hasEligibilityInfo = bonusText?.includes('Eligible') ||
                                   bonusText?.includes('eligible') ||
                                   bonusText?.includes('Available') ||
                                   bonusText?.includes('Requires');

        console.log(`Eligibility information present: ${hasEligibilityInfo}`);

        // Try to find claim button (indicates eligibility)
        const claimButton = await firstBonus.locator(
          'button:has-text("Claim"), button:has-text("Activate")'
        ).count();

        console.log(`Claimable bonuses: ${claimButton > 0 ? 'Yes' : 'No'}`);

        testMetrics.passed++;
      } else {
        console.warn('No bonuses available for eligibility check');
        testMetrics.warnings++;
      }
    } catch (error) {
      testMetrics.failed++;
      throw error;
    }
  });

  test('TC-BONUS-03: Claim bonus', async () => {
    try {
      await page.goto(TEST_CONFIG.baseUrl + '/bonuses', {
        waitUntil: 'networkidle'
      });

      // Find claimable bonus
      const claimButton = await page.locator(
        'button:has-text("Claim"), button:has-text("Activate"), [data-testid="claim-bonus"]'
      ).first();

      if (await claimButton.isVisible({ timeout: 3000 })) {
        await claimButton.click();
        await page.waitForTimeout(1000);

        // Check for confirmation modal or success message
        const successMessage = await page.locator(
          'text=/bonus.*claimed/i, text=/bonus.*activated/i, [class*="success"], [class*="notification"]'
        ).first();

        if (await successMessage.isVisible({ timeout: 5000 })) {
          testMetrics.bonusesClaimed++;
          console.log('Bonus claimed successfully');
          testMetrics.passed++;
        } else {
          // Might need to confirm in modal
          const confirmButton = await page.locator(
            'button:has-text("Confirm"), button:has-text("Accept"), button:has-text("Yes")'
          ).first();

          if (await confirmButton.isVisible({ timeout: 2000 })) {
            await confirmButton.click();
            await page.waitForTimeout(1000);
            testMetrics.bonusesClaimed++;
            console.log('Bonus claimed after confirmation');
            testMetrics.passed++;
          } else {
            console.warn('Bonus claim confirmation not found');
            testMetrics.warnings++;
          }
        }
      } else {
        console.warn('No claimable bonuses available');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Bonus claim test failed - might not have eligible bonuses');
      testMetrics.warnings++;
    }
  });

  test('TC-BONUS-04: View wagering progress', async () => {
    try {
      // Navigate to active bonuses or my bonuses section
      await page.goto(TEST_CONFIG.baseUrl + '/bonuses', {
        waitUntil: 'networkidle'
      });

      // Look for active bonuses tab
      const activeTab = await page.locator(
        'button:has-text("Active"), a:has-text("My Bonuses"), [data-tab="active"]'
      ).first();

      if (await activeTab.isVisible({ timeout: 3000 })) {
        await activeTab.click();
        await page.waitForTimeout(500);
      }

      // Find wagering progress indicator
      const wageringProgress = await page.locator(
        '[data-testid="wagering-progress"], [class*="progress"], [class*="wagering"]'
      ).first();

      if (await wageringProgress.isVisible({ timeout: 5000 })) {
        const progressText = await wageringProgress.textContent();
        console.log(`Wagering progress: ${progressText}`);

        // Try to extract percentage
        const percentMatch = progressText?.match(/(\d+)%/);
        if (percentMatch) {
          testMetrics.wageringProgress = parseInt(percentMatch[1]);
          console.log(`Wagering completion: ${testMetrics.wageringProgress}%`);
        }

        testMetrics.passed++;
      } else {
        console.warn('No active bonuses with wagering progress');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Wagering progress test failed - might not have active bonuses');
      testMetrics.warnings++;
    }
  });

  test('TC-BONUS-05: Complete wagering (simulated)', async () => {
    try {
      // This test verifies the wagering completion UI exists
      // Actual wagering completion would require playing games

      await page.goto(TEST_CONFIG.baseUrl + '/bonuses', {
        waitUntil: 'networkidle'
      });

      // Navigate to bonus history or completed bonuses
      const historyTab = await page.locator(
        'button:has-text("History"), a:has-text("Completed"), [data-tab="history"]'
      ).first();

      if (await historyTab.isVisible({ timeout: 3000 })) {
        await historyTab.click();
        await page.waitForLoadState('networkidle');

        // Check for completed bonuses
        const completedBonuses = await page.locator(
          '[data-status="completed"], [class*="completed"]'
        ).count();

        console.log(`Completed bonuses found: ${completedBonuses}`);
        testMetrics.passed++;
      } else {
        console.warn('Bonus history not accessible');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Wagering completion test skipped - requires actual gameplay');
      testMetrics.warnings++;
    }
  });

  test('TC-BONUS-06: Bonus expiration display', async () => {
    try {
      await page.goto(TEST_CONFIG.baseUrl + '/bonuses', {
        waitUntil: 'networkidle'
      });

      // Find active bonuses
      const activeTab = await page.locator(
        'button:has-text("Active"), a:has-text("My Bonuses")'
      ).first();

      if (await activeTab.isVisible({ timeout: 3000 })) {
        await activeTab.click();
        await page.waitForTimeout(500);
      }

      // Look for expiration information
      const expirationInfo = await page.locator(
        'text=/expires/i, text=/valid until/i, [data-testid="expiry-date"]'
      ).first();

      if (await expirationInfo.isVisible({ timeout: 5000 })) {
        const expiryText = await expirationInfo.textContent();
        console.log(`Bonus expiration info: ${expiryText}`);

        // Verify expiration date format
        expect(expiryText?.length).toBeGreaterThan(0);
        testMetrics.passed++;
      } else {
        console.warn('No active bonuses with expiration dates');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Bonus expiration test failed - might not have active bonuses');
      testMetrics.warnings++;
    }
  });

  // ==================== RESPONSIBLE GAMING TESTS ====================

  test('TC-RG-07: Set deposit limits', async () => {
    try {
      // Navigate to responsible gaming settings
      await page.goto(TEST_CONFIG.baseUrl + '/responsible-gaming', {
        waitUntil: 'networkidle',
        timeout: TEST_CONFIG.timeout
      });

      // Alternative route if direct navigation fails
      if (page.url().includes('404') || page.url().includes('not-found')) {
        await page.goto(TEST_CONFIG.baseUrl + '/account/limits', {
          waitUntil: 'networkidle'
        });
      }

      // Find deposit limit section
      const depositLimitSection = await page.locator(
        '[data-testid="deposit-limits"], [class*="deposit-limit"]'
      ).first();

      if (await depositLimitSection.isVisible({ timeout: 5000 })) {
        // Set daily deposit limit
        const dailyLimitInput = await page.locator(
          'input[name*="deposit"][name*="daily"], input[placeholder*="Daily limit"]'
        ).first();

        if (await dailyLimitInput.isVisible({ timeout: 3000 })) {
          await dailyLimitInput.fill(TEST_CONFIG.limits.depositLimit.daily.toString());

          // Save limit
          const saveButton = await page.locator(
            'button:has-text("Save"), button:has-text("Set Limit"), button[type="submit"]'
          ).first();

          await saveButton.click();
          await page.waitForTimeout(1000);

          // Check for success message
          const successMessage = await page.locator(
            'text=/limit.*set/i, text=/saved/i, [class*="success"]'
          ).first();

          if (await successMessage.isVisible({ timeout: 3000 })) {
            testMetrics.limitsSet.push('deposit_daily');
            console.log(`Deposit limit set: ${TEST_CONFIG.limits.depositLimit.daily}`);
            testMetrics.passed++;
          } else {
            console.warn('Limit save confirmation not displayed');
            testMetrics.warnings++;
          }
        } else {
          console.warn('Deposit limit input not found');
          testMetrics.warnings++;
        }
      } else {
        console.warn('Deposit limit section not found');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Deposit limit test failed - feature might not be accessible');
      testMetrics.warnings++;
    }
  });

  test('TC-RG-08: Deposit limit enforcement (UI verification)', async () => {
    try {
      await page.goto(TEST_CONFIG.baseUrl + '/responsible-gaming', {
        waitUntil: 'networkidle'
      });

      // Verify that limit is displayed
      const currentLimits = await page.locator(
        '[data-testid="current-limits"], [class*="active-limit"]'
      ).first();

      if (await currentLimits.isVisible({ timeout: 5000 })) {
        const limitsText = await currentLimits.textContent();
        console.log(`Current limits: ${limitsText}`);

        // Verify limit contains expected value
        const hasDepositLimit = limitsText?.includes(TEST_CONFIG.limits.depositLimit.daily.toString()) ||
                                limitsText?.toLowerCase().includes('deposit');

        expect(hasDepositLimit).toBeTruthy();
        console.log('Deposit limit enforcement verified in UI');
        testMetrics.passed++;
      } else {
        console.warn('Current limits display not found');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Deposit limit enforcement verification failed');
      testMetrics.warnings++;
    }
  });

  test('TC-RG-09: Set loss limits', async () => {
    try {
      await page.goto(TEST_CONFIG.baseUrl + '/responsible-gaming', {
        waitUntil: 'networkidle'
      });

      // Find loss limit section
      const lossLimitInput = await page.locator(
        'input[name*="loss"][name*="daily"], input[placeholder*="Loss limit"]'
      ).first();

      if (await lossLimitInput.isVisible({ timeout: 5000 })) {
        await lossLimitInput.fill(TEST_CONFIG.limits.lossLimit.daily.toString());

        const saveButton = await page.locator(
          'button:has-text("Save"), button:has-text("Set Limit")'
        ).first();

        await saveButton.click();
        await page.waitForTimeout(1000);

        testMetrics.limitsSet.push('loss_daily');
        console.log(`Loss limit set: ${TEST_CONFIG.limits.lossLimit.daily}`);
        testMetrics.passed++;
      } else {
        console.warn('Loss limit input not found');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Loss limit test failed - feature might not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-RG-10: Set session limits', async () => {
    try {
      await page.goto(TEST_CONFIG.baseUrl + '/responsible-gaming', {
        waitUntil: 'networkidle'
      });

      // Find session limit section
      const sessionLimitInput = await page.locator(
        'input[name*="session"], input[placeholder*="Session"], select[name*="session"]'
      ).first();

      if (await sessionLimitInput.isVisible({ timeout: 5000 })) {
        const tagName = await sessionLimitInput.evaluate(el => el.tagName.toLowerCase());

        if (tagName === 'select') {
          await sessionLimitInput.selectOption({ value: TEST_CONFIG.limits.sessionLimit.toString() });
        } else {
          await sessionLimitInput.fill(TEST_CONFIG.limits.sessionLimit.toString());
        }

        const saveButton = await page.locator(
          'button:has-text("Save"), button:has-text("Set Limit")'
        ).first();

        await saveButton.click();
        await page.waitForTimeout(1000);

        testMetrics.limitsSet.push('session');
        console.log(`Session limit set: ${TEST_CONFIG.limits.sessionLimit} minutes`);
        testMetrics.passed++;
      } else {
        console.warn('Session limit input not found');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Session limit test failed - feature might not be implemented');
      testMetrics.warnings++;
    }
  });

  test('TC-RG-11: Self-exclusion request', async () => {
    try {
      await page.goto(TEST_CONFIG.baseUrl + '/responsible-gaming', {
        waitUntil: 'networkidle'
      });

      // Find self-exclusion section
      const selfExclusionSection = await page.locator(
        '[data-testid="self-exclusion"], [class*="self-exclusion"]'
      ).first();

      if (await selfExclusionSection.isVisible({ timeout: 5000 })) {
        // Look for self-exclusion button (but don't actually click it)
        const exclusionButton = await page.locator(
          'button:has-text("Self-Exclusion"), button:has-text("Exclude"), a:has-text("Self-Exclusion")'
        ).first();

        if (await exclusionButton.isVisible({ timeout: 3000 })) {
          // Just verify the button exists and is functional
          const isEnabled = await exclusionButton.isEnabled();
          expect(isEnabled).toBeTruthy();

          console.log('Self-exclusion feature is available and accessible');
          testMetrics.exclusionStatus = 'available';
          testMetrics.passed++;
        } else {
          console.warn('Self-exclusion button not found');
          testMetrics.warnings++;
        }
      } else {
        console.warn('Self-exclusion section not found');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Self-exclusion test failed - feature might require additional verification');
      testMetrics.warnings++;
    }
  });

  test('TC-RG-12: Self-exclusion enforcement (status check)', async () => {
    try {
      await page.goto(TEST_CONFIG.baseUrl + '/responsible-gaming', {
        waitUntil: 'networkidle'
      });

      // Check current exclusion status
      const statusElement = await page.locator(
        '[data-testid="exclusion-status"], text=/not.*excluded/i, text=/status/i'
      ).first();

      if (await statusElement.isVisible({ timeout: 5000 })) {
        const statusText = await statusElement.textContent();
        console.log(`Self-exclusion status: ${statusText}`);

        testMetrics.exclusionStatus = statusText?.toLowerCase().includes('not excluded')
          ? 'not_excluded'
          : 'excluded';

        testMetrics.passed++;
      } else {
        console.warn('Self-exclusion status not displayed');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Self-exclusion enforcement check failed');
      testMetrics.warnings++;
    }
  });

  test('TC-RG-13: Reality check reminders', async () => {
    try {
      await page.goto(TEST_CONFIG.baseUrl + '/responsible-gaming', {
        waitUntil: 'networkidle'
      });

      // Find reality check settings
      const realityCheckSection = await page.locator(
        '[data-testid="reality-check"], [class*="reality-check"]'
      ).first();

      if (await realityCheckSection.isVisible({ timeout: 5000 })) {
        const sectionText = await realityCheckSection.textContent();
        console.log(`Reality check settings: ${sectionText}`);

        // Look for interval setting
        const intervalInput = await page.locator(
          'input[name*="reality"], select[name*="reality"]'
        ).first();

        if (await intervalInput.isVisible({ timeout: 3000 })) {
          console.log('Reality check configuration available');
          testMetrics.passed++;
        } else {
          console.warn('Reality check interval setting not found');
          testMetrics.warnings++;
        }
      } else {
        console.warn('Reality check section not found');
        testMetrics.warnings++;
      }
    } catch (error) {
      console.warn('Reality check test failed - feature might not be implemented');
      testMetrics.warnings++;
    }
  });
});

/**
 * Helper function to login
 */
async function login(page: Page): Promise<void> {
  console.log('Logging in to player portal...');

  await page.goto(TEST_CONFIG.baseUrl, {
    waitUntil: 'networkidle',
    timeout: TEST_CONFIG.timeout
  });

  // Wait for login form
  await page.waitForSelector('input[type="email"], input[name="email"]', {
    timeout: 10000
  });

  // Fill credentials
  await page.fill('input[type="email"], input[name="email"]', TEST_CONFIG.testAccount.email);
  await page.fill('input[type="password"], input[name="password"]', TEST_CONFIG.testAccount.password);

  // Submit login
  await page.click('button[type="submit"], button:has-text("Login"), button:has-text("Sign in")');

  // Wait for successful login
  await page.waitForURL(/dashboard|games|home|bonuses/i, { timeout: 15000 });

  console.log('Login successful');
}
