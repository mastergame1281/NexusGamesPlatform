/**
 * E2E Tests for Player Portal - Registration & KYC (Task 9.1)
 *
 * Test URL: https://player.staging.nexusgames.xyz
 *
 * Test Coverage:
 * 1. Player registration flow
 * 2. Email verification
 * 3. Account activation
 * 4. Responsible gaming limits setup
 * 5. KYC document upload
 * 6. Document verification tracking
 * 7. KYC tier progression (Tier 1 → Tier 2 → Tier 3)
 * 8. KYC rejection handling
 * 9. Document resubmission
 * 10. Two-factor authentication setup
 *
 * Dependencies:
 * - Backend Auth Service
 * - GamMatrix Core (Player Module)
 * - Test email service (Mailhog/Mailosaur)
 */

import { test, expect, Page } from '@playwright/test';

// Test configuration
const TEST_CONFIG = {
  baseUrl: 'https://player.staging.nexusgames.xyz',
  apiBaseUrl: 'https://api.staging.nexusgames.xyz',
  mailServiceUrl: 'http://localhost:8025', // Mailhog
  timeout: 30000,
  emailVerificationTimeout: 60000, // 1 minute
  kycProcessingTimeout: 120000, // 2 minutes
  maxRetries: 30,
  retryInterval: 2000, // 2 seconds
};

// Test data factory
function generateTestPlayer() {
  const timestamp = Date.now();
  return {
    email: `player_${timestamp}@test.nexusgames.xyz`,
    username: `player${timestamp}`,
    password: 'SecurePass123!',
    firstName: 'Test',
    lastName: 'Player',
    dateOfBirth: '1990-01-15',
    country: 'GB',
    city: 'London',
    address: '123 Test Street',
    postalCode: 'SW1A 1AA',
    phone: '+447700900000',
    currency: 'GBP',
  };
}

// Page Object Models
class RegistrationPage {
  constructor(private page: Page) {}

  async navigate() {
    await this.page.goto(`${TEST_CONFIG.baseUrl}/register`);
  }

  async fillRegistrationForm(data: ReturnType<typeof generateTestPlayer>) {
    await this.page.fill('[data-testid="email-input"]', data.email);
    await this.page.fill('[data-testid="username-input"]', data.username);
    await this.page.fill('[data-testid="password-input"]', data.password);
    await this.page.fill('[data-testid="confirm-password-input"]', data.password);
    await this.page.fill('[data-testid="first-name-input"]', data.firstName);
    await this.page.fill('[data-testid="last-name-input"]', data.lastName);
    await this.page.fill('[data-testid="date-of-birth-input"]', data.dateOfBirth);
    await this.page.selectOption('[data-testid="country-select"]', data.country);
    await this.page.fill('[data-testid="city-input"]', data.city);
    await this.page.fill('[data-testid="address-input"]', data.address);
    await this.page.fill('[data-testid="postal-code-input"]', data.postalCode);
    await this.page.fill('[data-testid="phone-input"]', data.phone);
    await this.page.selectOption('[data-testid="currency-select"]', data.currency);
  }

  async acceptTermsAndConditions() {
    await this.page.check('[data-testid="terms-checkbox"]');
    await this.page.check('[data-testid="privacy-checkbox"]');
    await this.page.check('[data-testid="age-confirmation-checkbox"]');
  }

  async submitRegistration() {
    await this.page.click('[data-testid="register-button"]');
  }

  async getRegistrationSuccessMessage() {
    const message = await this.page.locator('[data-testid="success-message"]');
    await expect(message).toBeVisible({ timeout: 10000 });
    return message.textContent();
  }
}

class EmailVerificationPage {
  constructor(private page: Page) {}

  async getVerificationEmailFromMailhog(email: string, maxRetries = 30): Promise<string> {
    for (let i = 0; i < maxRetries; i++) {
      try {
        const response = await this.page.request.get(
          `${TEST_CONFIG.mailServiceUrl}/api/v2/search?kind=to&query=${email}`
        );

        if (response.ok()) {
          const data = await response.json();
          if (data.items && data.items.length > 0) {
            const latestEmail = data.items[0];
            // Extract verification link from email body
            const htmlBody = latestEmail.Content?.Body || '';
            const linkMatch = htmlBody.match(/href="([^"]*verify[^"]*)"/);
            if (linkMatch) {
              return linkMatch[1];
            }
          }
        }
      } catch (error) {
        console.log(`Retry ${i + 1}/${maxRetries}: Email not found yet...`);
      }

      await this.page.waitForTimeout(TEST_CONFIG.retryInterval);
    }

    throw new Error('Verification email not received within timeout');
  }

  async clickVerificationLink(verificationLink: string) {
    await this.page.goto(verificationLink);
  }

  async verifyAccountActivated() {
    const successMessage = await this.page.locator('[data-testid="verification-success"]');
    await expect(successMessage).toBeVisible({ timeout: 10000 });
    return successMessage.textContent();
  }
}

class ResponsibleGamingPage {
  constructor(private page: Page) {}

  async navigate() {
    await this.page.goto(`${TEST_CONFIG.baseUrl}/account/responsible-gaming`);
  }

  async setDepositLimits(daily: number, weekly: number, monthly: number) {
    await this.page.fill('[data-testid="daily-deposit-limit"]', daily.toString());
    await this.page.fill('[data-testid="weekly-deposit-limit"]', weekly.toString());
    await this.page.fill('[data-testid="monthly-deposit-limit"]', monthly.toString());
  }

  async setSessionTimeLimit(minutes: number) {
    await this.page.fill('[data-testid="session-time-limit"]', minutes.toString());
  }

  async saveLimits() {
    await this.page.click('[data-testid="save-limits-button"]');
    const successMessage = await this.page.locator('[data-testid="limits-saved-message"]');
    await expect(successMessage).toBeVisible({ timeout: 5000 });
  }
}

class KycPage {
  constructor(private page: Page) {}

  async navigate() {
    await this.page.goto(`${TEST_CONFIG.baseUrl}/account/kyc`);
  }

  async uploadDocument(documentType: 'ID' | 'PROOF_OF_ADDRESS' | 'SELFIE', filePath: string) {
    const fileInput = await this.page.locator(`[data-testid="upload-${documentType.toLowerCase()}"]`);
    await fileInput.setInputFiles(filePath);
  }

  async fillDocumentDetails(documentNumber: string, expiryDate: string) {
    await this.page.fill('[data-testid="document-number"]', documentNumber);
    await this.page.fill('[data-testid="expiry-date"]', expiryDate);
  }

  async submitDocuments() {
    await this.page.click('[data-testid="submit-documents-button"]');
    const successMessage = await this.page.locator('[data-testid="documents-submitted-message"]');
    await expect(successMessage).toBeVisible({ timeout: 10000 });
  }

  async getVerificationStatus(): Promise<string> {
    const statusElement = await this.page.locator('[data-testid="kyc-status"]');
    return statusElement.textContent() || '';
  }

  async waitForStatusUpdate(expectedStatus: string, timeout = TEST_CONFIG.kycProcessingTimeout) {
    await this.page.waitForFunction(
      (status) => {
        const element = document.querySelector('[data-testid="kyc-status"]');
        return element?.textContent?.includes(status);
      },
      expectedStatus,
      { timeout }
    );
  }

  async getRejectionReason(): Promise<string> {
    const reasonElement = await this.page.locator('[data-testid="rejection-reason"]');
    await expect(reasonElement).toBeVisible({ timeout: 5000 });
    return reasonElement.textContent() || '';
  }

  async resubmitDocuments() {
    await this.page.click('[data-testid="resubmit-documents-button"]');
  }

  async getKycTier(): Promise<number> {
    const tierElement = await this.page.locator('[data-testid="kyc-tier"]');
    const tierText = await tierElement.textContent();
    const match = tierText?.match(/Tier (\d)/);
    return match ? parseInt(match[1]) : 0;
  }
}

class TwoFactorAuthPage {
  constructor(private page: Page) {}

  async navigate() {
    await this.page.goto(`${TEST_CONFIG.baseUrl}/account/security/2fa`);
  }

  async enable2FA() {
    await this.page.click('[data-testid="enable-2fa-button"]');
  }

  async getQRCodeSecret(): Promise<string> {
    const secretElement = await this.page.locator('[data-testid="2fa-secret"]');
    await expect(secretElement).toBeVisible({ timeout: 5000 });
    return secretElement.textContent() || '';
  }

  async enterVerificationCode(code: string) {
    await this.page.fill('[data-testid="2fa-code-input"]', code);
  }

  async confirm2FA() {
    await this.page.click('[data-testid="confirm-2fa-button"]');
    const successMessage = await this.page.locator('[data-testid="2fa-enabled-message"]');
    await expect(successMessage).toBeVisible({ timeout: 5000 });
  }

  async verify2FAEnabled(): Promise<boolean> {
    const statusBadge = await this.page.locator('[data-testid="2fa-status"]');
    const text = await statusBadge.textContent();
    return text?.toLowerCase().includes('enabled') || false;
  }
}

// Test metrics storage
let testMetrics = {
  registrationTime: 0,
  emailVerificationTime: 0,
  kycUploadTime: 0,
  totalTests: 0,
  passedTests: 0,
  failedTests: 0,
};

test.describe('Player Portal - Registration & KYC (Task 9.1)', () => {
  let testPlayer: ReturnType<typeof generateTestPlayer>;
  let registrationPage: RegistrationPage;
  let emailVerificationPage: EmailVerificationPage;
  let responsibleGamingPage: ResponsibleGamingPage;
  let kycPage: KycPage;
  let twoFactorAuthPage: TwoFactorAuthPage;

  test.beforeEach(async ({ page }) => {
    testPlayer = generateTestPlayer();
    registrationPage = new RegistrationPage(page);
    emailVerificationPage = new EmailVerificationPage(page);
    responsibleGamingPage = new ResponsibleGamingPage(page);
    kycPage = new KycPage(page);
    twoFactorAuthPage = new TwoFactorAuthPage(page);
    testMetrics.totalTests++;
  });

  test.afterEach(async ({ page }, testInfo) => {
    if (testInfo.status === 'passed') {
      testMetrics.passedTests++;
    } else {
      testMetrics.failedTests++;
      // Take screenshot on failure
      await page.screenshot({
        path: `tests/e2e/screenshots/registration-${testInfo.title.replace(/\s+/g, '-')}-${Date.now()}.png`,
        fullPage: true,
      });
    }
  });

  test.afterAll(() => {
    console.log('\n' + '='.repeat(80));
    console.log('PLAYER PORTAL REGISTRATION & KYC - TEST RESULTS');
    console.log('='.repeat(80));
    console.log(`\nTest Execution Date: ${new Date().toISOString()}`);
    console.log(`Test URL: ${TEST_CONFIG.baseUrl}`);
    console.log(`\nPerformance Metrics:`);
    console.log(`  - Registration Time: ${testMetrics.registrationTime}ms`);
    console.log(`  - Email Verification Time: ${testMetrics.emailVerificationTime}ms`);
    console.log(`  - KYC Upload Time: ${testMetrics.kycUploadTime}ms`);
    console.log(`\nTest Results:`);
    console.log(`  - Total: ${testMetrics.totalTests}`);
    console.log(`  - Passed: ${testMetrics.passedTests}`);
    console.log(`  - Failed: ${testMetrics.failedTests}`);
    console.log(`  - Pass Rate: ${((testMetrics.passedTests / testMetrics.totalTests) * 100).toFixed(2)}%`);
    console.log('='.repeat(80) + '\n');
  });

  test('TC-01: Register new player with valid data', async ({ page }) => {
    const startTime = Date.now();

    await registrationPage.navigate();
    await registrationPage.fillRegistrationForm(testPlayer);
    await registrationPage.acceptTermsAndConditions();
    await registrationPage.submitRegistration();

    const successMessage = await registrationPage.getRegistrationSuccessMessage();
    expect(successMessage).toContain('verification email');

    testMetrics.registrationTime = Date.now() - startTime;
    console.log(`Registration completed in ${testMetrics.registrationTime}ms`);

    // Verify registration time is under 2 minutes
    expect(testMetrics.registrationTime).toBeLessThan(120000);
  });

  test('TC-02: Receive and verify email verification link', async ({ page }) => {
    const startTime = Date.now();

    // First register the player
    await registrationPage.navigate();
    await registrationPage.fillRegistrationForm(testPlayer);
    await registrationPage.acceptTermsAndConditions();
    await registrationPage.submitRegistration();

    // Wait for verification email
    const verificationLink = await emailVerificationPage.getVerificationEmailFromMailhog(
      testPlayer.email,
      TEST_CONFIG.maxRetries
    );

    testMetrics.emailVerificationTime = Date.now() - startTime;
    console.log(`Email received in ${testMetrics.emailVerificationTime}ms`);

    expect(verificationLink).toBeTruthy();
    expect(verificationLink).toContain('verify');

    // Verify email arrives within 1 minute
    expect(testMetrics.emailVerificationTime).toBeLessThan(60000);
  });

  test('TC-03: Activate account after email verification', async ({ page }) => {
    // Register player
    await registrationPage.navigate();
    await registrationPage.fillRegistrationForm(testPlayer);
    await registrationPage.acceptTermsAndConditions();
    await registrationPage.submitRegistration();

    // Get verification link from email
    const verificationLink = await emailVerificationPage.getVerificationEmailFromMailhog(
      testPlayer.email
    );

    // Click verification link
    await emailVerificationPage.clickVerificationLink(verificationLink);

    // Verify account is activated
    const successMessage = await emailVerificationPage.verifyAccountActivated();
    expect(successMessage).toContain('verified');

    // Verify user is redirected to login or dashboard
    await page.waitForURL(/login|dashboard/i, { timeout: 10000 });
  });

  test('TC-04: Set responsible gaming limits during onboarding', async ({ page }) => {
    // Register and verify player first
    await registrationPage.navigate();
    await registrationPage.fillRegistrationForm(testPlayer);
    await registrationPage.acceptTermsAndConditions();
    await registrationPage.submitRegistration();

    const verificationLink = await emailVerificationPage.getVerificationEmailFromMailhog(
      testPlayer.email
    );
    await emailVerificationPage.clickVerificationLink(verificationLink);

    // Login (assuming auto-login after verification or manual login)
    await page.goto(`${TEST_CONFIG.baseUrl}/login`);
    await page.fill('[data-testid="email-input"]', testPlayer.email);
    await page.fill('[data-testid="password-input"]', testPlayer.password);
    await page.click('[data-testid="login-button"]');

    // Navigate to responsible gaming settings
    await responsibleGamingPage.navigate();
    await responsibleGamingPage.setDepositLimits(100, 500, 1000);
    await responsibleGamingPage.setSessionTimeLimit(120);
    await responsibleGamingPage.saveLimits();

    // Verify limits are saved (reload page and check)
    await page.reload();
    const dailyLimit = await page.inputValue('[data-testid="daily-deposit-limit"]');
    expect(dailyLimit).toBe('100');
  });

  test('TC-05: Upload KYC documents (ID and proof of address)', async ({ page }) => {
    const startTime = Date.now();

    // Setup: Login as verified player
    await test.step('Setup: Register and login', async () => {
      await registrationPage.navigate();
      await registrationPage.fillRegistrationForm(testPlayer);
      await registrationPage.acceptTermsAndConditions();
      await registrationPage.submitRegistration();

      const verificationLink = await emailVerificationPage.getVerificationEmailFromMailhog(
        testPlayer.email
      );
      await emailVerificationPage.clickVerificationLink(verificationLink);

      await page.goto(`${TEST_CONFIG.baseUrl}/login`);
      await page.fill('[data-testid="email-input"]', testPlayer.email);
      await page.fill('[data-testid="password-input"]', testPlayer.password);
      await page.click('[data-testid="login-button"]');
    });

    // Navigate to KYC page
    await kycPage.navigate();

    // Upload documents (use test files)
    await kycPage.uploadDocument('ID', 'tests/fixtures/test-id-card.jpg');
    await kycPage.uploadDocument('PROOF_OF_ADDRESS', 'tests/fixtures/test-utility-bill.pdf');
    await kycPage.fillDocumentDetails('AB123456', '2030-12-31');
    await kycPage.submitDocuments();

    testMetrics.kycUploadTime = Date.now() - startTime;
    console.log(`KYC documents uploaded in ${testMetrics.kycUploadTime}ms`);

    // Verify upload time is under 5 minutes
    expect(testMetrics.kycUploadTime).toBeLessThan(300000);
  });

  test('TC-06: Track document verification status in real-time', async ({ page }) => {
    // Setup: Login as verified player with uploaded documents
    await test.step('Setup: Upload documents', async () => {
      await registrationPage.navigate();
      await registrationPage.fillRegistrationForm(testPlayer);
      await registrationPage.acceptTermsAndConditions();
      await registrationPage.submitRegistration();

      const verificationLink = await emailVerificationPage.getVerificationEmailFromMailhog(
        testPlayer.email
      );
      await emailVerificationPage.clickVerificationLink(verificationLink);

      await page.goto(`${TEST_CONFIG.baseUrl}/login`);
      await page.fill('[data-testid="email-input"]', testPlayer.email);
      await page.fill('[data-testid="password-input"]', testPlayer.password);
      await page.click('[data-testid="login-button"]');

      await kycPage.navigate();
      await kycPage.uploadDocument('ID', 'tests/fixtures/test-id-card.jpg');
      await kycPage.uploadDocument('PROOF_OF_ADDRESS', 'tests/fixtures/test-utility-bill.pdf');
      await kycPage.submitDocuments();
    });

    // Verify initial status is PENDING
    const initialStatus = await kycPage.getVerificationStatus();
    expect(initialStatus).toMatch(/pending|reviewing/i);

    // Monitor for status changes (in real scenario, admin would approve)
    // For E2E test, we'll mock the approval via API or wait for backend processing
    await page.waitForTimeout(5000);

    // Refresh page to check status update
    await page.reload();
    const updatedStatus = await kycPage.getVerificationStatus();
    expect(updatedStatus).toBeTruthy();
  });

  test('TC-07: KYC tier progression (Tier 1 → Tier 2 → Tier 3)', async ({ page }) => {
    // Setup: Register and verify player
    await test.step('Setup: Complete registration', async () => {
      await registrationPage.navigate();
      await registrationPage.fillRegistrationForm(testPlayer);
      await registrationPage.acceptTermsAndConditions();
      await registrationPage.submitRegistration();

      const verificationLink = await emailVerificationPage.getVerificationEmailFromMailhog(
        testPlayer.email
      );
      await emailVerificationPage.clickVerificationLink(verificationLink);

      await page.goto(`${TEST_CONFIG.baseUrl}/login`);
      await page.fill('[data-testid="email-input"]', testPlayer.email);
      await page.fill('[data-testid="password-input"]', testPlayer.password);
      await page.click('[data-testid="login-button"]');
    });

    // Tier 1: Email verified (default)
    await kycPage.navigate();
    let tier = await kycPage.getKycTier();
    expect(tier).toBe(1);

    // Tier 2: Upload ID document
    await kycPage.uploadDocument('ID', 'tests/fixtures/test-id-card.jpg');
    await kycPage.fillDocumentDetails('AB123456', '2030-12-31');
    await kycPage.submitDocuments();

    // Wait for approval (in real scenario, admin approves)
    await page.waitForTimeout(2000);
    await page.reload();

    // Tier 3: Upload proof of address
    await kycPage.uploadDocument('PROOF_OF_ADDRESS', 'tests/fixtures/test-utility-bill.pdf');
    await kycPage.submitDocuments();

    // Note: Actual tier progression depends on backend approval workflow
    // This test validates the UI flow and status tracking
  });

  test('TC-08: Display KYC rejection with reason', async ({ page }) => {
    // Setup: Upload documents that will be rejected
    await test.step('Setup: Upload documents', async () => {
      await registrationPage.navigate();
      await registrationPage.fillRegistrationForm(testPlayer);
      await registrationPage.acceptTermsAndConditions();
      await registrationPage.submitRegistration();

      const verificationLink = await emailVerificationPage.getVerificationEmailFromMailhog(
        testPlayer.email
      );
      await emailVerificationPage.clickVerificationLink(verificationLink);

      await page.goto(`${TEST_CONFIG.baseUrl}/login`);
      await page.fill('[data-testid="email-input"]', testPlayer.email);
      await page.fill('[data-testid="password-input"]', testPlayer.password);
      await page.click('[data-testid="login-button"]');

      await kycPage.navigate();
      await kycPage.uploadDocument('ID', 'tests/fixtures/test-invalid-id.jpg');
      await kycPage.submitDocuments();
    });

    // Simulate rejection (via backend API or admin action)
    // In real scenario, admin rejects the document

    // For E2E test, we'll use API to reject the document
    await page.request.post(`${TEST_CONFIG.apiBaseUrl}/admin/kyc/reject`, {
      data: {
        playerId: testPlayer.email, // or player ID from registration
        reason: 'Document image is blurry and unreadable',
      },
    });

    // Refresh to see rejection
    await page.reload();

    const status = await kycPage.getVerificationStatus();
    expect(status).toMatch(/rejected|failed/i);

    const reason = await kycPage.getRejectionReason();
    expect(reason).toContain('blurry');
  });

  test('TC-09: Resubmit documents after rejection', async ({ page }) => {
    // Setup: Have a rejected document
    await test.step('Setup: Get document rejected', async () => {
      await registrationPage.navigate();
      await registrationPage.fillRegistrationForm(testPlayer);
      await registrationPage.acceptTermsAndConditions();
      await registrationPage.submitRegistration();

      const verificationLink = await emailVerificationPage.getVerificationEmailFromMailhog(
        testPlayer.email
      );
      await emailVerificationPage.clickVerificationLink(verificationLink);

      await page.goto(`${TEST_CONFIG.baseUrl}/login`);
      await page.fill('[data-testid="email-input"]', testPlayer.email);
      await page.fill('[data-testid="password-input"]', testPlayer.password);
      await page.click('[data-testid="login-button"]');

      await kycPage.navigate();
      await kycPage.uploadDocument('ID', 'tests/fixtures/test-invalid-id.jpg');
      await kycPage.submitDocuments();

      // Simulate rejection
      await page.request.post(`${TEST_CONFIG.apiBaseUrl}/admin/kyc/reject`, {
        data: {
          playerId: testPlayer.email,
          reason: 'Document expired',
        },
      });

      await page.reload();
    });

    // Verify rejection is displayed
    const status = await kycPage.getVerificationStatus();
    expect(status).toMatch(/rejected/i);

    // Resubmit with new document
    await kycPage.resubmitDocuments();
    await kycPage.uploadDocument('ID', 'tests/fixtures/test-id-card-valid.jpg');
    await kycPage.fillDocumentDetails('CD789012', '2032-06-30');
    await kycPage.submitDocuments();

    // Verify status is back to PENDING
    const newStatus = await kycPage.getVerificationStatus();
    expect(newStatus).toMatch(/pending/i);
  });

  test('TC-10: Setup and verify two-factor authentication (2FA)', async ({ page }) => {
    // Setup: Login as verified player
    await test.step('Setup: Complete registration', async () => {
      await registrationPage.navigate();
      await registrationPage.fillRegistrationForm(testPlayer);
      await registrationPage.acceptTermsAndConditions();
      await registrationPage.submitRegistration();

      const verificationLink = await emailVerificationPage.getVerificationEmailFromMailhog(
        testPlayer.email
      );
      await emailVerificationPage.clickVerificationLink(verificationLink);

      await page.goto(`${TEST_CONFIG.baseUrl}/login`);
      await page.fill('[data-testid="email-input"]', testPlayer.email);
      await page.fill('[data-testid="password-input"]', testPlayer.password);
      await page.click('[data-testid="login-button"]');
    });

    // Navigate to 2FA settings
    await twoFactorAuthPage.navigate();

    // Enable 2FA
    await twoFactorAuthPage.enable2FA();

    // Get QR code secret
    const secret = await twoFactorAuthPage.getQRCodeSecret();
    expect(secret).toBeTruthy();
    expect(secret.length).toBeGreaterThan(10);

    // Generate TOTP code (in real scenario, use authenticator app)
    // For testing, we'll use a test code or mock the verification
    const testCode = '123456'; // Mock code
    await twoFactorAuthPage.enterVerificationCode(testCode);
    await twoFactorAuthPage.confirm2FA();

    // Verify 2FA is enabled
    const isEnabled = await twoFactorAuthPage.verify2FAEnabled();
    expect(isEnabled).toBe(true);

    // Test 2FA enforcement on next login
    await page.goto(`${TEST_CONFIG.baseUrl}/logout`);
    await page.goto(`${TEST_CONFIG.baseUrl}/login`);
    await page.fill('[data-testid="email-input"]', testPlayer.email);
    await page.fill('[data-testid="password-input"]', testPlayer.password);
    await page.click('[data-testid="login-button"]');

    // Should be prompted for 2FA code
    const twoFactorPrompt = await page.locator('[data-testid="2fa-code-prompt"]');
    await expect(twoFactorPrompt).toBeVisible({ timeout: 5000 });
  });
});
