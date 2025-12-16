const { defineConfig, devices } = require('@playwright/test');

/**
 * Playwright Configuration for Player Portal E2E Tests
 *
 * This configuration is specifically for testing the Player Portal:
 * - Registration & KYC flows
 * - Wallet & Payment processing
 * - Multi-browser testing support
 *
 * Usage:
 *   npx playwright test --config=playwright.config.player-portal.js
 */

module.exports = defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/player-portal-*.test.ts',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  timeout: 120000, // 2 minutes per test (some tests involve email verification)

  reporter: [
    ['html', { outputFolder: 'tests/e2e/reports/player-portal', open: 'never' }],
    ['json', { outputFile: 'tests/e2e/reports/player-portal/results.json' }],
    ['junit', { outputFile: 'tests/e2e/reports/player-portal/junit.xml' }],
    ['list']
  ],

  use: {
    baseURL: process.env.PLAYER_PORTAL_URL || 'https://player.staging.nexusgames.xyz',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10000,
    navigationTimeout: 30000,

    // Additional context options
    viewport: { width: 1920, height: 1080 },
    ignoreHTTPSErrors: true, // For staging environments

    // Permissions for clipboard access (needed for copy functionality)
    permissions: ['clipboard-read', 'clipboard-write'],
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
      },
    },
    // Uncomment for cross-browser testing
    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },
    // {
    //   name: 'webkit',
    //   use: { ...devices['Desktop Safari'] },
    // },
  ],

  outputDir: 'tests/e2e/test-results/player-portal',

  // Global setup (if needed)
  // globalSetup: require.resolve('./tests/e2e/global-setup'),

  // Web server configuration (if testing against local instance)
  // webServer: {
  //   command: 'npm run start:player-portal',
  //   port: 3001,
  //   timeout: 120000,
  //   reuseExistingServer: !process.env.CI,
  // },
});
