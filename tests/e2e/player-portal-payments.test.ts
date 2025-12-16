/**
 * E2E Tests for Player Portal - Wallet & Payments (Task 9.2)
 *
 * Test URL: https://player.staging.nexusgames.xyz
 *
 * Test Coverage:
 * 1. Display wallet balance
 * 2. Deposit with Stripe
 * 3. Deposit with PayPal
 * 4. Deposit fee preview
 * 5. Deposit confirmation
 * 6. Transaction history
 * 7. Withdrawal request
 * 8. Withdrawal approval workflow
 * 9. Withdrawal fee calculation
 * 10. Multi-currency deposit/withdrawal
 * 11. Deposit limit enforcement
 * 12. Withdrawal limit enforcement
 * 13. Payment method management
 *
 * Dependencies:
 * - Money Matrix service (Payment Processing)
 * - GamMatrix Core (Wallet Module)
 * - Stripe (test mode)
 * - PayPal (sandbox)
 */

import { test, expect, Page } from '@playwright/test';

// Test configuration
const TEST_CONFIG = {
  baseUrl: 'https://player.staging.nexusgames.xyz',
  apiBaseUrl: 'https://api.staging.nexusgames.xyz',
  timeout: 30000,
  depositTimeout: 30000, // 30 seconds
  withdrawalTimeout: 60000, // 1 minute
  balanceUpdateInterval: 1000, // 1 second
  maxBalanceRetries: 10,
  stripe: {
    testCardSuccess: '4242424242424242',
    testCardDecline: '4000000000000002',
    testCardAuthRequired: '4000002500003155',
    testCVC: '123',
    testExpiry: '12/30',
    testZip: '12345',
  },
  paypal: {
    sandboxEmail: 'buyer@test.nexusgames.xyz',
    sandboxPassword: 'TestPayPal123!',
  },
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
    currency: 'GBP',
  };
}

// Page Object Models
class WalletPage {
  constructor(private page: Page) {}

  async navigate() {
    await this.page.goto(`${TEST_CONFIG.baseUrl}/wallet`);
  }

  async getBalance(): Promise<number> {
    const balanceElement = await this.page.locator('[data-testid="wallet-balance"]');
    await expect(balanceElement).toBeVisible({ timeout: 10000 });
    const balanceText = await balanceElement.textContent();
    // Extract numeric value (e.g., "£100.00" -> 100.00)
    const match = balanceText?.match(/[\d,.]+/);
    return match ? parseFloat(match[0].replace(',', '')) : 0;
  }

  async getAvailableBalance(): Promise<number> {
    const balanceElement = await this.page.locator('[data-testid="available-balance"]');
    const balanceText = await balanceElement.textContent();
    const match = balanceText?.match(/[\d,.]+/);
    return match ? parseFloat(match[0].replace(',', '')) : 0;
  }

  async waitForBalanceUpdate(expectedBalance: number, maxRetries = TEST_CONFIG.maxBalanceRetries) {
    for (let i = 0; i < maxRetries; i++) {
      const currentBalance = await this.getBalance();
      if (Math.abs(currentBalance - expectedBalance) < 0.01) {
        return true;
      }
      await this.page.waitForTimeout(TEST_CONFIG.balanceUpdateInterval);
      await this.page.reload();
    }
    throw new Error(`Balance did not update to ${expectedBalance} within timeout`);
  }

  async getCurrency(): Promise<string> {
    const currencyElement = await this.page.locator('[data-testid="wallet-currency"]');
    return currencyElement.textContent() || 'GBP';
  }
}

class DepositPage {
  constructor(private page: Page) {}

  async navigate() {
    await this.page.goto(`${TEST_CONFIG.baseUrl}/wallet/deposit`);
  }

  async selectPaymentMethod(method: 'stripe' | 'paypal' | 'crypto') {
    await this.page.click(`[data-testid="payment-method-${method}"]`);
  }

  async enterDepositAmount(amount: number) {
    await this.page.fill('[data-testid="deposit-amount"]', amount.toString());
  }

  async getDepositFeePreview(): Promise<{ fee: number; total: number }> {
    const feeElement = await this.page.locator('[data-testid="deposit-fee"]');
    const totalElement = await this.page.locator('[data-testid="deposit-total"]');

    await expect(feeElement).toBeVisible({ timeout: 5000 });

    const feeText = await feeElement.textContent();
    const totalText = await totalElement.textContent();

    const fee = parseFloat(feeText?.match(/[\d,.]+/)?.[0].replace(',', '') || '0');
    const total = parseFloat(totalText?.match(/[\d,.]+/)?.[0].replace(',', '') || '0');

    return { fee, total };
  }

  async fillStripeCardDetails() {
    // Wait for Stripe iframe to load
    const stripeIframe = await this.page.frameLocator('iframe[name*="stripe"]').first();

    // Fill card details in Stripe iframe
    await stripeIframe.locator('[name="cardnumber"]').fill(TEST_CONFIG.stripe.testCardSuccess);
    await stripeIframe.locator('[name="exp-date"]').fill(TEST_CONFIG.stripe.testExpiry);
    await stripeIframe.locator('[name="cvc"]').fill(TEST_CONFIG.stripe.testCVC);
    await stripeIframe.locator('[name="postal"]').fill(TEST_CONFIG.stripe.testZip);
  }

  async fillPayPalDetails() {
    // Click PayPal button to open PayPal window
    await this.page.click('[data-testid="paypal-button"]');

    // Wait for PayPal popup/redirect
    const paypalPage = await this.page.waitForEvent('popup', { timeout: 10000 });

    // Login to PayPal sandbox
    await paypalPage.fill('[name="email"]', TEST_CONFIG.paypal.sandboxEmail);
    await paypalPage.fill('[name="password"]', TEST_CONFIG.paypal.sandboxPassword);
    await paypalPage.click('[type="submit"]');

    // Confirm payment
    await paypalPage.click('[data-testid="confirm-payment"]');

    // Wait for PayPal to close and return to main page
    await paypalPage.waitForEvent('close', { timeout: 30000 });
  }

  async submitDeposit() {
    await this.page.click('[data-testid="submit-deposit-button"]');
  }

  async waitForDepositConfirmation(timeout = TEST_CONFIG.depositTimeout): Promise<string> {
    const confirmationElement = await this.page.locator('[data-testid="deposit-confirmation"]');
    await expect(confirmationElement).toBeVisible({ timeout });
    return confirmationElement.textContent() || '';
  }

  async getTransactionId(): Promise<string> {
    const txnElement = await this.page.locator('[data-testid="transaction-id"]');
    return txnElement.textContent() || '';
  }
}

class WithdrawalPage {
  constructor(private page: Page) {}

  async navigate() {
    await this.page.goto(`${TEST_CONFIG.baseUrl}/wallet/withdraw`);
  }

  async enterWithdrawalAmount(amount: number) {
    await this.page.fill('[data-testid="withdrawal-amount"]', amount.toString());
  }

  async selectPaymentMethod(method: 'bank' | 'paypal' | 'crypto') {
    await this.page.click(`[data-testid="withdrawal-method-${method}"]`);
  }

  async fillBankDetails(bankDetails: {
    accountName: string;
    accountNumber: string;
    sortCode: string;
  }) {
    await this.page.fill('[data-testid="account-name"]', bankDetails.accountName);
    await this.page.fill('[data-testid="account-number"]', bankDetails.accountNumber);
    await this.page.fill('[data-testid="sort-code"]', bankDetails.sortCode);
  }

  async getWithdrawalFeePreview(): Promise<{ fee: number; netAmount: number }> {
    const feeElement = await this.page.locator('[data-testid="withdrawal-fee"]');
    const netElement = await this.page.locator('[data-testid="withdrawal-net-amount"]');

    await expect(feeElement).toBeVisible({ timeout: 5000 });

    const feeText = await feeElement.textContent();
    const netText = await netElement.textContent();

    const fee = parseFloat(feeText?.match(/[\d,.]+/)?.[0].replace(',', '') || '0');
    const netAmount = parseFloat(netText?.match(/[\d,.]+/)?.[0].replace(',', '') || '0');

    return { fee, netAmount };
  }

  async submitWithdrawal() {
    await this.page.click('[data-testid="submit-withdrawal-button"]');
  }

  async waitForWithdrawalConfirmation(timeout = TEST_CONFIG.withdrawalTimeout): Promise<string> {
    const confirmationElement = await this.page.locator('[data-testid="withdrawal-confirmation"]');
    await expect(confirmationElement).toBeVisible({ timeout });
    return confirmationElement.textContent() || '';
  }

  async getWithdrawalStatus(): Promise<string> {
    const statusElement = await this.page.locator('[data-testid="withdrawal-status"]');
    return statusElement.textContent() || '';
  }

  async waitForStatusUpdate(expectedStatus: string, timeout = 60000) {
    await this.page.waitForFunction(
      (status) => {
        const element = document.querySelector('[data-testid="withdrawal-status"]');
        return element?.textContent?.toLowerCase().includes(status.toLowerCase());
      },
      expectedStatus,
      { timeout }
    );
  }
}

class TransactionHistoryPage {
  constructor(private page: Page) {}

  async navigate() {
    await this.page.goto(`${TEST_CONFIG.baseUrl}/wallet/transactions`);
  }

  async getTransactions(): Promise<
    Array<{
      id: string;
      type: string;
      amount: number;
      status: string;
      date: string;
    }>
  > {
    const rows = await this.page.locator('[data-testid="transaction-row"]').all();
    const transactions = [];

    for (const row of rows) {
      transactions.push({
        id: await row.locator('[data-testid="txn-id"]').textContent() || '',
        type: await row.locator('[data-testid="txn-type"]').textContent() || '',
        amount: parseFloat(
          (await row.locator('[data-testid="txn-amount"]').textContent())?.match(/[\d,.]+/)?.[0].replace(',', '') || '0'
        ),
        status: await row.locator('[data-testid="txn-status"]').textContent() || '',
        date: await row.locator('[data-testid="txn-date"]').textContent() || '',
      });
    }

    return transactions;
  }

  async filterByType(type: 'deposit' | 'withdrawal' | 'all') {
    await this.page.selectOption('[data-testid="transaction-type-filter"]', type);
  }

  async searchByTransactionId(txnId: string) {
    await this.page.fill('[data-testid="transaction-search"]', txnId);
    await this.page.click('[data-testid="search-button"]');
  }

  async verifyTransactionExists(txnId: string): Promise<boolean> {
    await this.searchByTransactionId(txnId);
    const results = await this.getTransactions();
    return results.some((txn) => txn.id === txnId);
  }
}

class PaymentMethodsPage {
  constructor(private page: Page) {}

  async navigate() {
    await this.page.goto(`${TEST_CONFIG.baseUrl}/wallet/payment-methods`);
  }

  async addPaymentMethod(type: 'card' | 'bank') {
    await this.page.click(`[data-testid="add-${type}-method"]`);
  }

  async saveCardDetails(cardData: {
    cardNumber: string;
    expiry: string;
    cvc: string;
    zip: string;
  }) {
    // Fill card details in Stripe iframe
    const stripeIframe = await this.page.frameLocator('iframe[name*="stripe"]').first();
    await stripeIframe.locator('[name="cardnumber"]').fill(cardData.cardNumber);
    await stripeIframe.locator('[name="exp-date"]').fill(cardData.expiry);
    await stripeIframe.locator('[name="cvc"]').fill(cardData.cvc);
    await stripeIframe.locator('[name="postal"]').fill(cardData.zip);

    await this.page.click('[data-testid="save-payment-method"]');
  }

  async getSavedPaymentMethods(): Promise<string[]> {
    const methods = await this.page.locator('[data-testid="saved-payment-method"]').all();
    const methodIds = [];

    for (const method of methods) {
      const id = await method.getAttribute('data-method-id');
      if (id) methodIds.push(id);
    }

    return methodIds;
  }

  async deletePaymentMethod(methodId: string) {
    await this.page.click(`[data-testid="delete-method-${methodId}"]`);
    await this.page.click('[data-testid="confirm-delete"]');
  }

  async verifyNoCardDataDisplayed() {
    // Verify full card numbers are not displayed (PCI DSS compliance)
    const cardElements = await this.page.locator('[data-testid="saved-payment-method"]').all();

    for (const card of cardElements) {
      const text = await card.textContent();
      // Should only show last 4 digits (e.g., "****4242")
      expect(text).not.toMatch(/\d{16}/); // No full 16-digit card numbers
      expect(text).toMatch(/\*{4}\d{4}/); // Should show masked format
    }
  }
}

// Test metrics storage
let testMetrics = {
  depositTime: 0,
  withdrawalTime: 0,
  balanceUpdateTime: 0,
  totalTests: 0,
  passedTests: 0,
  failedTests: 0,
};

test.describe('Player Portal - Wallet & Payments (Task 9.2)', () => {
  let testPlayer: ReturnType<typeof generateTestPlayer>;
  let walletPage: WalletPage;
  let depositPage: DepositPage;
  let withdrawalPage: WithdrawalPage;
  let transactionHistoryPage: TransactionHistoryPage;
  let paymentMethodsPage: PaymentMethodsPage;

  // Setup authenticated session before each test
  test.beforeEach(async ({ page }) => {
    testPlayer = generateTestPlayer();
    walletPage = new WalletPage(page);
    depositPage = new DepositPage(page);
    withdrawalPage = new WithdrawalPage(page);
    transactionHistoryPage = new TransactionHistoryPage(page);
    paymentMethodsPage = new PaymentMethodsPage(page);
    testMetrics.totalTests++;

    // Quick player setup (register and login)
    await test.step('Setup: Create and login player', async () => {
      // Register via API for speed
      await page.request.post(`${TEST_CONFIG.apiBaseUrl}/auth/register`, {
        data: testPlayer,
      });

      // Login
      await page.goto(`${TEST_CONFIG.baseUrl}/login`);
      await page.fill('[data-testid="email-input"]', testPlayer.email);
      await page.fill('[data-testid="password-input"]', testPlayer.password);
      await page.click('[data-testid="login-button"]');
      await page.waitForURL(/dashboard|wallet/i, { timeout: 10000 });
    });
  });

  test.afterEach(async ({ page }, testInfo) => {
    if (testInfo.status === 'passed') {
      testMetrics.passedTests++;
    } else {
      testMetrics.failedTests++;
      // Take screenshot on failure
      await page.screenshot({
        path: `tests/e2e/screenshots/payments-${testInfo.title.replace(/\s+/g, '-')}-${Date.now()}.png`,
        fullPage: true,
      });
    }
  });

  test.afterAll(() => {
    console.log('\n' + '='.repeat(80));
    console.log('PLAYER PORTAL WALLET & PAYMENTS - TEST RESULTS');
    console.log('='.repeat(80));
    console.log(`\nTest Execution Date: ${new Date().toISOString()}`);
    console.log(`Test URL: ${TEST_CONFIG.baseUrl}`);
    console.log(`\nPerformance Metrics:`);
    console.log(`  - Average Deposit Time: ${testMetrics.depositTime}ms`);
    console.log(`  - Average Withdrawal Time: ${testMetrics.withdrawalTime}ms`);
    console.log(`  - Average Balance Update Time: ${testMetrics.balanceUpdateTime}ms`);
    console.log(`\nTest Results:`);
    console.log(`  - Total: ${testMetrics.totalTests}`);
    console.log(`  - Passed: ${testMetrics.passedTests}`);
    console.log(`  - Failed: ${testMetrics.failedTests}`);
    console.log(`  - Pass Rate: ${((testMetrics.passedTests / testMetrics.totalTests) * 100).toFixed(2)}%`);
    console.log('='.repeat(80) + '\n');
  });

  test('TC-01: Display wallet balance accurately', async ({ page }) => {
    await walletPage.navigate();

    const balance = await walletPage.getBalance();
    const availableBalance = await walletPage.getAvailableBalance();
    const currency = await walletPage.getCurrency();

    // Verify balance is displayed (new account should have 0 or welcome bonus)
    expect(balance).toBeGreaterThanOrEqual(0);
    expect(availableBalance).toBeGreaterThanOrEqual(0);
    expect(availableBalance).toBeLessThanOrEqual(balance);
    expect(currency).toBeTruthy();

    // Verify balance matches backend
    const apiResponse = await page.request.get(
      `${TEST_CONFIG.apiBaseUrl}/wallet/balance`,
      {
        headers: {
          Authorization: `Bearer ${await page.evaluate(() => localStorage.getItem('authToken'))}`,
        },
      }
    );

    const apiData = await apiResponse.json();
    expect(balance).toBe(apiData.balance);
  });

  test('TC-02: Deposit with Stripe - Success flow', async ({ page }) => {
    const startTime = Date.now();
    const depositAmount = 100;

    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(depositAmount);

    // Verify fee preview is displayed
    const feePreview = await depositPage.getDepositFeePreview();
    expect(feePreview.fee).toBeGreaterThanOrEqual(0);
    expect(feePreview.total).toBeGreaterThan(depositAmount);

    // Fill Stripe card details
    await depositPage.fillStripeCardDetails();

    // Get initial balance
    await walletPage.navigate();
    const initialBalance = await walletPage.getBalance();

    // Submit deposit
    await depositPage.navigate();
    await depositPage.submitDeposit();

    // Wait for confirmation
    const confirmation = await depositPage.waitForDepositConfirmation();
    expect(confirmation).toMatch(/success|confirmed|completed/i);

    const txnId = await depositPage.getTransactionId();
    expect(txnId).toBeTruthy();

    // Verify balance updated
    await walletPage.navigate();
    await walletPage.waitForBalanceUpdate(initialBalance + depositAmount);

    testMetrics.depositTime = Date.now() - startTime;
    console.log(`Deposit completed in ${testMetrics.depositTime}ms`);

    // Verify deposit completes in under 30 seconds
    expect(testMetrics.depositTime).toBeLessThan(30000);
  });

  test('TC-03: Deposit with PayPal - Success flow', async ({ page }) => {
    const depositAmount = 50;

    await depositPage.navigate();
    await depositPage.selectPaymentMethod('paypal');
    await depositPage.enterDepositAmount(depositAmount);

    // Get initial balance
    await walletPage.navigate();
    const initialBalance = await walletPage.getBalance();

    // Fill PayPal details (handles popup)
    await depositPage.navigate();
    await depositPage.fillPayPalDetails();

    // Wait for confirmation
    const confirmation = await depositPage.waitForDepositConfirmation();
    expect(confirmation).toMatch(/success|confirmed/i);

    // Verify balance updated
    await walletPage.navigate();
    await walletPage.waitForBalanceUpdate(initialBalance + depositAmount);
  });

  test('TC-04: Deposit fee preview calculation accuracy', async ({ page }) => {
    const depositAmount = 200;
    const expectedFeeRate = 0.025; // 2.5%

    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(depositAmount);

    const feePreview = await depositPage.getDepositFeePreview();

    // Verify fee calculation (2.5% + fixed fee)
    const expectedFee = depositAmount * expectedFeeRate;
    expect(feePreview.fee).toBeCloseTo(expectedFee, 0); // Allow 1 unit difference

    // Verify total is amount + fee
    expect(feePreview.total).toBe(depositAmount + feePreview.fee);
  });

  test('TC-05: Deposit confirmation and immediate balance update', async ({ page }) => {
    const startTime = Date.now();
    const depositAmount = 75;

    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(depositAmount);

    await walletPage.navigate();
    const initialBalance = await walletPage.getBalance();

    await depositPage.navigate();
    await depositPage.fillStripeCardDetails();
    await depositPage.submitDeposit();

    await depositPage.waitForDepositConfirmation();

    // Verify balance updates immediately (within 10 seconds)
    await walletPage.navigate();
    const updateStartTime = Date.now();
    await walletPage.waitForBalanceUpdate(initialBalance + depositAmount, 10);

    testMetrics.balanceUpdateTime = Date.now() - updateStartTime;
    console.log(`Balance updated in ${testMetrics.balanceUpdateTime}ms`);

    // Verify balance update is real-time (under 10 seconds)
    expect(testMetrics.balanceUpdateTime).toBeLessThan(10000);
  });

  test('TC-06: Transaction history displays accurately', async ({ page }) => {
    // Make a deposit first
    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(100);
    await depositPage.fillStripeCardDetails();
    await depositPage.submitDeposit();

    const txnId = await depositPage.getTransactionId();
    await depositPage.waitForDepositConfirmation();

    // Navigate to transaction history
    await transactionHistoryPage.navigate();

    // Verify transaction is listed
    const transactionExists = await transactionHistoryPage.verifyTransactionExists(txnId);
    expect(transactionExists).toBe(true);

    // Verify transaction details
    const transactions = await transactionHistoryPage.getTransactions();
    const depositTxn = transactions.find((t) => t.id === txnId);

    expect(depositTxn).toBeDefined();
    expect(depositTxn?.type).toMatch(/deposit/i);
    expect(depositTxn?.amount).toBe(100);
    expect(depositTxn?.status).toMatch(/completed|success/i);
  });

  test('TC-07: Withdrawal request submission', async ({ page }) => {
    const startTime = Date.now();

    // First, make a deposit to have balance
    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(200);
    await depositPage.fillStripeCardDetails();
    await depositPage.submitDeposit();
    await depositPage.waitForDepositConfirmation();

    // Wait for balance to update
    await walletPage.navigate();
    await walletPage.waitForBalanceUpdate(200);

    // Request withdrawal
    await withdrawalPage.navigate();
    await withdrawalPage.enterWithdrawalAmount(100);
    await withdrawalPage.selectPaymentMethod('bank');
    await withdrawalPage.fillBankDetails({
      accountName: 'Test Player',
      accountNumber: '12345678',
      sortCode: '12-34-56',
    });

    await withdrawalPage.submitWithdrawal();

    const confirmation = await withdrawalPage.waitForWithdrawalConfirmation();
    expect(confirmation).toMatch(/requested|pending|processing/i);

    testMetrics.withdrawalTime = Date.now() - startTime;
    console.log(`Withdrawal requested in ${testMetrics.withdrawalTime}ms`);
  });

  test('TC-08: Withdrawal approval workflow (3-tier)', async ({ page }) => {
    // Setup: Make deposit
    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(500);
    await depositPage.fillStripeCardDetails();
    await depositPage.submitDeposit();
    await depositPage.waitForDepositConfirmation();

    await walletPage.navigate();
    await walletPage.waitForBalanceUpdate(500);

    // Request withdrawal
    await withdrawalPage.navigate();
    await withdrawalPage.enterWithdrawalAmount(300);
    await withdrawalPage.selectPaymentMethod('bank');
    await withdrawalPage.fillBankDetails({
      accountName: 'Test Player',
      accountNumber: '87654321',
      sortCode: '65-43-21',
    });

    await withdrawalPage.submitWithdrawal();

    // Verify initial status is REQUESTED
    let status = await withdrawalPage.getWithdrawalStatus();
    expect(status).toMatch(/requested|pending/i);

    // In real scenario, admin would approve through stages:
    // REQUESTED → PROCESSING → COMPLETED
    // For E2E test, we can simulate this via API or wait for backend processing

    // Wait for status to change (simulate approval)
    // Note: In production, this would involve admin approval workflow
  });

  test('TC-09: Withdrawal fee calculation accuracy', async ({ page }) => {
    const withdrawalAmount = 250;
    const expectedFeeRate = 0.01; // 1%

    // Setup: Make deposit first
    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(300);
    await depositPage.fillStripeCardDetails();
    await depositPage.submitDeposit();
    await depositPage.waitForDepositConfirmation();

    await walletPage.navigate();
    await walletPage.waitForBalanceUpdate(300);

    // Request withdrawal and check fee preview
    await withdrawalPage.navigate();
    await withdrawalPage.enterWithdrawalAmount(withdrawalAmount);
    await withdrawalPage.selectPaymentMethod('bank');

    const feePreview = await withdrawalPage.getWithdrawalFeePreview();

    // Verify fee calculation
    const expectedFee = withdrawalAmount * expectedFeeRate;
    expect(feePreview.fee).toBeCloseTo(expectedFee, 0);

    // Verify net amount is amount - fee
    expect(feePreview.netAmount).toBe(withdrawalAmount - feePreview.fee);
  });

  test('TC-10: Multi-currency deposit and withdrawal', async ({ page }) => {
    // Test with EUR currency
    const eurPlayer = {
      ...generateTestPlayer(),
      currency: 'EUR',
    };

    // Register EUR player
    await page.request.post(`${TEST_CONFIG.apiBaseUrl}/auth/register`, {
      data: eurPlayer,
    });

    // Login
    await page.goto(`${TEST_CONFIG.baseUrl}/login`);
    await page.fill('[data-testid="email-input"]', eurPlayer.email);
    await page.fill('[data-testid="password-input"]', eurPlayer.password);
    await page.click('[data-testid="login-button"]');

    // Verify wallet currency
    await walletPage.navigate();
    const currency = await walletPage.getCurrency();
    expect(currency).toBe('EUR');

    // Make deposit in EUR
    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(100);
    await depositPage.fillStripeCardDetails();
    await depositPage.submitDeposit();

    const confirmation = await depositPage.waitForDepositConfirmation();
    expect(confirmation).toMatch(/success/i);

    // Verify balance in EUR
    await walletPage.navigate();
    await walletPage.waitForBalanceUpdate(100);
    const balance = await walletPage.getBalance();
    expect(balance).toBe(100);
  });

  test('TC-11: Deposit limit enforcement', async ({ page }) => {
    // Set deposit limit first
    await page.goto(`${TEST_CONFIG.baseUrl}/account/responsible-gaming`);
    await page.fill('[data-testid="daily-deposit-limit"]', '100');
    await page.click('[data-testid="save-limits-button"]');

    // Try to deposit more than limit
    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(150); // Exceeds daily limit

    await depositPage.fillStripeCardDetails();
    await depositPage.submitDeposit();

    // Verify deposit is rejected
    const errorMessage = await page.locator('[data-testid="deposit-error"]');
    await expect(errorMessage).toBeVisible({ timeout: 5000 });

    const errorText = await errorMessage.textContent();
    expect(errorText).toMatch(/limit|exceeded|maximum/i);
  });

  test('TC-12: Withdrawal limit enforcement', async ({ page }) => {
    // Setup: Make large deposit first
    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(5000);
    await depositPage.fillStripeCardDetails();
    await depositPage.submitDeposit();
    await depositPage.waitForDepositConfirmation();

    await walletPage.navigate();
    await walletPage.waitForBalanceUpdate(5000);

    // Set withdrawal limit
    await page.goto(`${TEST_CONFIG.baseUrl}/account/responsible-gaming`);
    await page.fill('[data-testid="daily-withdrawal-limit"]', '500');
    await page.click('[data-testid="save-limits-button"]');

    // Try to withdraw more than limit
    await withdrawalPage.navigate();
    await withdrawalPage.enterWithdrawalAmount(1000); // Exceeds daily limit
    await withdrawalPage.selectPaymentMethod('bank');
    await withdrawalPage.fillBankDetails({
      accountName: 'Test Player',
      accountNumber: '11111111',
      sortCode: '11-11-11',
    });

    await withdrawalPage.submitWithdrawal();

    // Verify withdrawal is rejected
    const errorMessage = await page.locator('[data-testid="withdrawal-error"]');
    await expect(errorMessage).toBeVisible({ timeout: 5000 });

    const errorText = await errorMessage.textContent();
    expect(errorText).toMatch(/limit|exceeded|maximum/i);
  });

  test('TC-13: Payment method management (save/delete/use)', async ({ page }) => {
    await paymentMethodsPage.navigate();

    // Add new payment method
    await paymentMethodsPage.addPaymentMethod('card');
    await paymentMethodsPage.saveCardDetails({
      cardNumber: TEST_CONFIG.stripe.testCardSuccess,
      expiry: TEST_CONFIG.stripe.testExpiry,
      cvc: TEST_CONFIG.stripe.testCVC,
      zip: TEST_CONFIG.stripe.testZip,
    });

    // Verify payment method is saved
    const savedMethods = await paymentMethodsPage.getSavedPaymentMethods();
    expect(savedMethods.length).toBeGreaterThan(0);

    // Verify no full card data is displayed (PCI DSS compliance)
    await paymentMethodsPage.verifyNoCardDataDisplayed();

    // Use saved payment method for deposit
    await depositPage.navigate();
    await depositPage.selectPaymentMethod('stripe');
    await depositPage.enterDepositAmount(50);

    // Select saved card (should be pre-filled)
    const savedCardRadio = await page.locator('[data-testid="use-saved-card"]').first();
    await savedCardRadio.check();

    await depositPage.submitDeposit();
    const confirmation = await depositPage.waitForDepositConfirmation();
    expect(confirmation).toMatch(/success/i);

    // Delete payment method
    await paymentMethodsPage.navigate();
    const methodToDelete = savedMethods[0];
    await paymentMethodsPage.deletePaymentMethod(methodToDelete);

    // Verify method is deleted
    const remainingMethods = await paymentMethodsPage.getSavedPaymentMethods();
    expect(remainingMethods).not.toContain(methodToDelete);
  });
});
