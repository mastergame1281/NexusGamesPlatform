import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:3100';

test.describe('Player Portal Authentication', () => {
  test('should display login page', async ({ page }) => {
    await page.goto(`${BASE_URL}/auth/login`);
    await expect(page.locator('h1')).toContainText('Welcome Back');
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('should login with test account', async ({ page }) => {
    await page.goto(`${BASE_URL}/auth/login`);

    // Fill login form
    await page.fill('input[type="email"]', 'testplayer@nexusgames.com');
    await page.fill('input[type="password"]', 'TestPlayer123!');

    // Submit
    await page.click('button[type="submit"]');

    // Wait for redirect to lobby
    await page.waitForURL(`${BASE_URL}/lobby`, { timeout: 10000 });

    // Verify on lobby page
    await expect(page.locator('h1')).toContainText('Game Lobby');
  });

  test('should show error for invalid credentials', async ({ page }) => {
    await page.goto(`${BASE_URL}/auth/login`);

    await page.fill('input[type="email"]', 'invalid@example.com');
    await page.fill('input[type="password"]', 'wrongpassword');
    await page.click('button[type="submit"]');

    // Should show error message
    await expect(page.locator('.bg-red-500\\/20')).toBeVisible({ timeout: 5000 });
  });

  test('should register new user', async ({ page }) => {
    const uniqueId = Date.now();

    await page.goto(`${BASE_URL}/auth/register`);

    await page.fill('input[type="email"]', `test${uniqueId}@example.com`);
    await page.fill('input[placeholder="Choose a username"]', `testuser${uniqueId}`);
    await page.fill('input[placeholder="••••••••"]', 'TestPass123!');
    await page.locator('input[type="password"]').nth(1).fill('TestPass123!');
    await page.check('#acceptTerms');

    await page.click('button[type="submit"]');

    // Should redirect to login after registration
    await page.waitForURL(/\/auth\/login/, { timeout: 10000 });
  });
});
