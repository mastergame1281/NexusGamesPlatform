# QA Tests - Quick Start Guide

## Run Tests NOW (Windows)
```bash
cd G:\nexdev\NexusGamesPlatform\scripts
run-qa-tests.bat
```

## Run Tests NOW (Linux/Mac)
```bash
cd /path/to/NexusGamesPlatform/scripts
./run-qa-tests.sh
```

## View Results
```bash
npx playwright show-report
```

---

## Test URL
https://affiliate.mmmbet.xyz/commissions

## Test Credentials
- **Email:** e2e-test@nexusgames.xyz
- **Password:** E2eTestPass123

---

## What Gets Tested
✓ Page load time (< 3s)
✓ Commissions list display
✓ Pagination
✓ Filters (status, date)
✓ Search
✓ Column sorting
✓ Export (CSV/Excel)
✓ Console errors
✓ Performance metrics

---

## Options

### Windows
```bash
run-qa-tests.bat headed    # See browser
run-qa-tests.bat debug     # Step through tests
run-qa-tests.bat report    # Auto-open report
```

### Linux/Mac
```bash
./run-qa-tests.sh --headed    # See browser
./run-qa-tests.sh --debug     # Step through tests
./run-qa-tests.sh --report    # Auto-open report
```

---

## First Time Setup
```bash
# Install dependencies
npm install --no-save @playwright/test @types/node typescript

# Install browser
npx playwright install chromium
```

---

## Files
- `qa-commissions-page.spec.ts` - Test code
- `playwright.config.ts` - Configuration
- `QA_TESTING_README.md` - Full guide
- `QA_COMMISSIONS_PAGE_TEST_RESULTS.md` - Results template

---

## Results Location
- **Console:** Real-time output
- **HTML:** `playwright-report/index.html`
- **JSON:** `test-results.json`
- **Screenshots:** `test-results/`

---

## Help
```bash
run-qa-tests.bat help        # Windows
./run-qa-tests.sh --help     # Linux/Mac
```

For detailed help, see: `QA_TESTING_README.md`
