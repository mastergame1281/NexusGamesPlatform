# Admin Portal E2E Tests Documentation

This document provides details about the E2E tests for the Admin Portal, specifically for Theme & Branding (Task 8.3) and API Keys & Webhooks (Task 8.4).

## Test Files

### 1. admin-portal-theme.test.ts
Tests for theme customization and branding management.

### 2. admin-portal-api-keys.test.ts
Tests for API key management and webhook configuration.

---

## Task 8.3: Theme & Branding Tests

**File:** `tests/e2e/admin-portal-theme.test.ts`

**Total Tests:** 13 test cases covering 11 core requirements

### Test Cases

| Test ID | Test Name | Description |
|---------|-----------|-------------|
| TC-THEME-01 | Load theme editor interface | Verifies theme editor loads with all required controls |
| TC-THEME-02 | Change primary color | Tests primary color picker functionality |
| TC-THEME-03 | Change secondary color | Tests secondary color picker functionality |
| TC-THEME-04 | Upload logo image | Tests logo upload and preview functionality |
| TC-THEME-05 | Upload favicon | Tests favicon upload and preview functionality |
| TC-THEME-06 | Update typography settings | Tests font family and typography controls |
| TC-THEME-07 | Add custom CSS | Tests custom CSS editor functionality |
| TC-THEME-08 | Preview theme changes | Tests theme preview before saving |
| TC-THEME-09 | Save theme configuration | Tests theme save operation and confirmation |
| TC-THEME-10 | Rollback to default theme | Tests theme reset/rollback functionality |
| TC-THEME-11 | Theme application across portal | Verifies theme persists across different pages |
| TC-THEME-12 | No console errors | Validates no errors during theme operations |
| TC-THEME-13 | No network failures | Validates all API calls succeed |

### Configuration

```typescript
const TEST_CONFIG = {
  baseUrl: 'https://admin.mmmbet.xyz',
  testAccount: {
    email: 'admin-test@nexusgames.xyz',
    password: 'AdminTest123!'
  },
  themeSettings: {
    primaryColor: '#1E40AF',
    secondaryColor: '#DB2777',
    customFont: 'Inter',
    customCSS: '.custom-class { color: red; }'
  }
};
```

### Environment Variables

- `ADMIN_PORTAL_URL` - Override default admin portal URL
- `ADMIN_EMAIL` - Admin account email
- `ADMIN_PASSWORD` - Admin account password

### Screenshots Generated

- `theme-editor-initial.png` - Initial theme editor state
- `theme-logo-uploaded.png` - After logo upload
- `theme-preview.png` - Theme preview modal
- `theme-saved.png` - Success state after save
- `theme-reset.png` - After theme reset
- `theme-applied-*.png` - Theme applied on various pages

### Performance Metrics Tracked

- **Page Load Time:** Time to load theme editor
- **Theme Change Time:** Time to save theme changes
- **Upload Time:** Time to upload images

---

## Task 8.4: API Keys & Webhooks Tests

**File:** `tests/e2e/admin-portal-api-keys.test.ts`

**Total Tests:** 17 test cases covering 12 core requirements

### Test Cases

| Test ID | Test Name | Description |
|---------|-----------|-------------|
| TC-API-01 | Navigate to API Keys page | Verifies API keys management page loads |
| TC-API-02 | Generate new API key | Tests API key generation with permissions |
| TC-API-03 | Show/hide API key toggle | Tests visibility toggle for API keys |
| TC-API-04 | Copy API key to clipboard | Tests copy-to-clipboard functionality |
| TC-API-05 | Close modal and view list | Returns to API keys list view |
| TC-API-06 | List API keys with statistics | Verifies table displays with usage stats |
| TC-API-07 | Update API key permissions | Tests permission modification |
| TC-API-08 | Rotate API key | Tests key rotation functionality |
| TC-API-09 | Track API key usage | Verifies usage statistics tracking |
| TC-API-10 | Delete API key | Tests API key deletion |
| TC-WEBHOOK-01 | Navigate to webhooks | Verifies webhooks page loads |
| TC-WEBHOOK-02 | Configure new webhook | Tests webhook creation with events |
| TC-WEBHOOK-03 | Test webhook endpoint | Tests webhook delivery |
| TC-WEBHOOK-04 | View webhook logs | Verifies delivery logs display |
| TC-WEBHOOK-05 | Delete webhook | Tests webhook deletion |
| TC-WEBHOOK-06 | No console errors | Validates error-free operation |
| TC-WEBHOOK-07 | No network failures | Validates all requests succeed |

### Configuration

```typescript
const TEST_CONFIG = {
  baseUrl: 'https://admin.mmmbet.xyz',
  testAccount: {
    email: 'admin-test@nexusgames.xyz',
    password: 'AdminTest123!'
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
  }
};
```

### Environment Variables

- `ADMIN_PORTAL_URL` - Override default admin portal URL
- `ADMIN_EMAIL` - Admin account email
- `ADMIN_PASSWORD` - Admin account password

### Screenshots Generated

- `api-keys-initial.png` - Initial API keys page
- `api-key-generated.png` - After key generation
- `api-keys-list.png` - API keys list view
- `api-key-usage.png` - Usage statistics page
- `webhooks-initial.png` - Initial webhooks page
- `webhook-created.png` - After webhook creation
- `webhook-test-result.png` - Webhook test results
- `webhook-logs.png` - Webhook delivery logs

### Performance Metrics Tracked

- **Page Load Time:** Time to load API keys page
- **API Key Generation Time:** Time to generate new key
- **Webhook Config Time:** Time to create webhook

---

## Running the Tests

### Prerequisites

```bash
# Install dependencies
npm install

# Ensure Playwright browsers are installed
npx playwright install
```

### Run All Admin Portal Tests

```bash
# Run both theme and API keys tests
npx playwright test admin-portal-theme admin-portal-api-keys
```

### Run Individual Test Suites

```bash
# Run only theme tests
npx playwright test admin-portal-theme

# Run only API keys tests
npx playwright test admin-portal-api-keys
```

### Run with UI Mode (Interactive)

```bash
npx playwright test admin-portal-theme --ui
npx playwright test admin-portal-api-keys --ui
```

### Run in Debug Mode

```bash
npx playwright test admin-portal-theme --debug
npx playwright test admin-portal-api-keys --debug
```

### Run in Headed Mode (See Browser)

```bash
npx playwright test admin-portal-theme --headed
npx playwright test admin-portal-api-keys --headed
```

### Generate HTML Report

```bash
# Run tests and generate report
npx playwright test admin-portal-theme admin-portal-api-keys

# View report
npx playwright show-report tests/e2e/reports
```

---

## Test Configuration

Tests use the Playwright configuration from `playwright.config.js`:

```javascript
{
  testDir: './tests/e2e',
  timeout: 30000,
  retries: 2 (in CI),
  workers: 1,
  reporter: ['html', 'json', 'list'],
  use: {
    baseURL: 'https://affiliate.mmmbet.xyz',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'on-first-retry'
  }
}
```

---

## Output Artifacts

### Screenshots
All screenshots are saved to: `tests/e2e/screenshots/`

### Videos
Test execution videos (on failure): `tests/e2e/videos/`

### Reports
- HTML Report: `tests/e2e/reports/index.html`
- JSON Report: `tests/e2e/reports/results.json`

### Test Results
Test execution artifacts: `tests/e2e/test-results/`

---

## Test Metrics & Reporting

Both test suites generate comprehensive console reports including:

- **Execution Metadata:**
  - Test execution date/time
  - Test URL
  - Test account used

- **Performance Metrics:**
  - Page load times
  - Operation completion times
  - Upload times

- **Test Results:**
  - Passed count
  - Failed count
  - Warnings count

- **Error Tracking:**
  - Console errors with timestamps
  - Network errors with details
  - Request failures

### Sample Console Output

```
================================================================================
ADMIN PORTAL - THEME & BRANDING TEST RESULTS
================================================================================

Test Execution Date: 2025-12-16T15:30:45.123Z
Test URL: https://admin.mmmbet.xyz

Performance Metrics:
  - Page Load Time: 1250ms
  - Theme Change Time: 850ms
  - Upload Time: 1100ms

Test Results:
  - Passed: 11
  - Failed: 0
  - Warnings: 2

Console Errors: 0
Network Errors: 0
================================================================================
```

---

## Expected Test Data

### Theme Tests
- Test images are automatically created if not present
- Logo: 100x100 PNG (test-logo.png)
- Favicon: 16x16 ICO (test-favicon.ico)

### API Keys Tests
- API key format: Alphanumeric, 32+ characters
- Permissions: read, write, delete
- Retention: Keys are deleted after tests

### Webhook Tests
- Test endpoint: https://webhook.site/test-endpoint
- Events: user.created, transaction.completed
- Retention: Webhooks are deleted after tests

---

## Troubleshooting

### Common Issues

1. **Login Failures**
   - Verify `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables
   - Check admin portal is accessible at configured URL

2. **Screenshot/Video Directory Errors**
   - Ensure `tests/e2e/screenshots` and `tests/e2e/videos` directories exist
   - Check write permissions

3. **Clipboard Tests Failing**
   - Clipboard permissions are granted in context
   - May fail in headless mode on some systems

4. **Upload Tests Failing**
   - Test images are created automatically
   - Check file system write permissions

5. **Webhook Tests Failing**
   - Webhook endpoint must be reachable
   - Check network/firewall settings

### Debug Tips

```bash
# Run single test case
npx playwright test -g "TC-THEME-01"

# Run with verbose logging
DEBUG=pw:api npx playwright test admin-portal-theme

# Keep browser open after test
npx playwright test admin-portal-theme --headed --debug

# Slow down test execution
npx playwright test admin-portal-theme --headed --slowMo=1000
```

---

## CI/CD Integration

### GitHub Actions Example

```yaml
- name: Run Admin Portal E2E Tests
  run: |
    npx playwright test admin-portal-theme admin-portal-api-keys
  env:
    ADMIN_PORTAL_URL: ${{ secrets.ADMIN_PORTAL_URL }}
    ADMIN_EMAIL: ${{ secrets.ADMIN_EMAIL }}
    ADMIN_PASSWORD: ${{ secrets.ADMIN_PASSWORD }}

- name: Upload Test Results
  if: always()
  uses: actions/upload-artifact@v3
  with:
    name: playwright-results
    path: tests/e2e/reports/
```

---

## Maintenance

### Updating Tests

When admin portal UI changes, update selectors in test files:

1. **Theme Tests:** Update color pickers, upload inputs, preview selectors
2. **API Keys Tests:** Update table structure, modal selectors, button labels

### Test Data Cleanup

Tests automatically clean up:
- Generated API keys (deleted in TC-API-10)
- Created webhooks (deleted in TC-WEBHOOK-05)
- Test images are reused across runs

### Extending Tests

To add new test cases:

1. Add test case to appropriate describe block
2. Follow naming convention: `TC-[CATEGORY]-[NUMBER]`
3. Update test metrics counters
4. Add screenshot capture for visual verification
5. Update this documentation

---

## Test Coverage Summary

### Task 8.3: Theme & Branding
- ✅ 11/11 core requirements covered
- ✅ 13 test cases implemented
- ✅ Performance metrics tracked
- ✅ Error tracking included

### Task 8.4: API Keys & Webhooks
- ✅ 12/12 core requirements covered
- ✅ 17 test cases implemented
- ✅ Security features tested
- ✅ Usage tracking verified

---

## Support

For issues or questions:
- Check test execution logs in `tests/e2e/reports/`
- Review screenshots in `tests/e2e/screenshots/`
- Examine videos in `tests/e2e/videos/` (on failures)
- Enable debug mode for detailed output

---

**Last Updated:** 2025-12-16
**Test Framework:** Playwright
**Language:** TypeScript
**Maintainer:** NexusGames Platform Team
