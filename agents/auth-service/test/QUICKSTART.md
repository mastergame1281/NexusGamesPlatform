# Quick Start Guide - Auth Service E2E Tests

This guide will help you quickly run the auth-service E2E tests against your local or staging environment.

## Prerequisites Check

Before running tests, ensure you have:

- [x] Node.js (v18+) installed
- [x] Auth service running (local or staging)
- [x] Database accessible (PostgreSQL)
- [x] Redis accessible
- [x] Dependencies installed (`npm install`)

## Quick Commands

### 1. Run Tests Against Local Service

```bash
# Terminal 1: Start the auth service
cd agents/auth-service
npm run start:dev

# Terminal 2: Run the tests
cd agents/auth-service
npm run test:e2e
```

### 2. Run Tests Against Staging

```bash
cd agents/auth-service

# Set environment variables
export AUTH_SERVICE_URL=https://auth-staging.nexusgames.com
export TENANT_ID=staging-tenant

# Run tests
npm run test:e2e
```

### 3. Run Tests with Script (Linux/Mac)

```bash
cd agents/auth-service
chmod +x test/run-tests.sh

# Local
./test/run-tests.sh

# Staging
AUTH_SERVICE_URL=https://auth-staging.nexusgames.com ./test/run-tests.sh
```

### 4. Run Tests with Script (Windows)

```cmd
cd agents\auth-service

REM Local
test\run-tests.bat

REM Staging
set AUTH_SERVICE_URL=https://auth-staging.nexusgames.com
set TENANT_ID=staging-tenant
test\run-tests.bat
```

## What the Tests Do

The test suite will:

1. Create unique test users (Player, Affiliate, Admin)
2. Test login flows for all user types
3. Validate JWT tokens and refresh tokens
4. Test MFA enrollment (QR code generation)
5. Verify tenant isolation
6. Test session management and logout
7. Verify account lockout after failed attempts
8. Test password change functionality
9. Validate admin roles and permissions

**Duration:** Approximately 1-2 minutes

## Expected Output

```
Auth Service E2E Tests (Staging)
  1. Player Login
    ✓ should register a new player (500ms)
    ✓ should login the player successfully (450ms)
    ✓ should reject login with invalid credentials (430ms)

  2. Affiliate Login
    ✓ should register a new affiliate (520ms)
    ✓ should login the affiliate successfully (440ms)

  [... more tests ...]

Test Suites: 1 passed, 1 total
Tests:       40+ passed, 40+ total
```

## Troubleshooting

### Error: "Service is not responding"

**Solution:**
```bash
# Start the auth service
cd agents/auth-service
npm run start:dev
```

### Error: "Cannot connect to database"

**Solution:**
```bash
# Check if PostgreSQL is running
docker ps | grep postgres

# Or start the database
docker-compose up -d postgres
```

### Error: "Cannot connect to Redis"

**Solution:**
```bash
# Check if Redis is running
docker ps | grep redis

# Or start Redis
docker-compose up -d redis
```

### Error: "Account locked" errors

**Cause:** Tests create unique users each run, but if tests fail midway, the user might be locked.

**Solution:** Tests use UUID-based usernames to avoid conflicts. Just re-run the tests.

### Error: "TENANT_MISMATCH" in all tests

**Solution:** Check that `TENANT_ID` matches your service configuration:
```bash
export TENANT_ID=default  # or your tenant ID
npm run test:e2e
```

## Advanced Usage

### Run Specific Test Suite

```bash
npm run test:e2e -- --testNamePattern="Player Login"
```

### Run with Coverage

```bash
npm run test:e2e -- --coverage
```

### Debug Mode

```bash
npm run test:e2e -- --verbose --detectOpenHandles
```

### Run in CI/CD

```yaml
# .github/workflows/test.yml
- name: Run E2E Tests
  env:
    AUTH_SERVICE_URL: ${{ secrets.STAGING_AUTH_URL }}
    TENANT_ID: ${{ secrets.TENANT_ID }}
  run: |
    cd agents/auth-service
    npm install
    npm run test:e2e
```

## Next Steps

After successful test run:

1. Check test output for any warnings
2. Review failed tests (if any) in detail
3. Check coverage report in `coverage-e2e/`
4. Review test logs for security issues
5. Update staging environment as needed

## Support

- **Tests Documentation:** `test/README.md`
- **Auth Service Docs:** `agents/auth-service/README.md`
- **API Documentation:** http://localhost:3000/api (Swagger UI)

## Test Data Cleanup

Test users are created with unique IDs on each run. To clean up:

```sql
-- Connect to your database
DELETE FROM users
WHERE email LIKE '%-test-%@test.nexusgames.com';
```

---

**Ready to run?** Execute: `npm run test:e2e`
