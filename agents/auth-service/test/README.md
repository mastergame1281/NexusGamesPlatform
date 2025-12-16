# Auth Service E2E Tests

Comprehensive end-to-end tests for the NexusGames Auth Service covering authentication, authorization, and session management.

## Test Coverage

This test suite covers **11 comprehensive test scenarios**:

1. **Player Login** - Registration, login, and credential validation for player accounts
2. **Affiliate Login** - Registration and login for affiliate accounts with metadata
3. **Admin Login** - Registration and dedicated admin login endpoint validation
4. **JWT Validation** - Token validation, introspection, and protected endpoint access
5. **Token Refresh** - Refresh token validation and access token renewal
6. **MFA (Multi-Factor Authentication)** - MFA enrollment, verification, and recovery codes
7. **Cross-Tenant Prevention** - Tenant isolation and cross-tenant login prevention
8. **Session Management** - Session creation, validation, logout, and termination
9. **Failed Login Attempts** - Account lockout after multiple failed login attempts
10. **Password Change** - Password update with validation and re-authentication
11. **Admin Profile** - Admin profile retrieval with role and permission validation

## Prerequisites

1. **Node.js** and **npm** installed
2. **Auth Service** running (local or staging environment)
3. **Database** and **Redis** accessible
4. Required dependencies installed

## Installation

Install the required dependencies:

```bash
cd agents/auth-service
npm install
```

Additional test dependencies (if not already installed):

```bash
npm install --save-dev supertest @types/supertest
```

## Configuration

### Environment Variables

Copy the `.env.test` file and update with your staging environment details:

```bash
cp test/.env.test test/.env.staging
```

Edit `test/.env.staging`:

```env
# Update these values for your staging environment
AUTH_SERVICE_URL=https://auth-staging.nexusgames.com
TENANT_ID=your-tenant-id
```

### Running Against Different Environments

#### Local Environment
```bash
export AUTH_SERVICE_URL=http://localhost:3000
export TENANT_ID=default
npm run test:e2e
```

#### Staging Environment
```bash
export AUTH_SERVICE_URL=https://auth-staging.nexusgames.com
export TENANT_ID=staging-tenant
npm run test:e2e
```

## Running Tests

### Run All E2E Tests
```bash
npm run test:e2e
```

### Run with Coverage
```bash
npm run test:e2e -- --coverage
```

### Run Specific Test Suite
```bash
npm run test:e2e -- --testNamePattern="Player Login"
```

### Run in Watch Mode
```bash
npm run test:e2e -- --watch
```

### Run with Verbose Output
```bash
npm run test:e2e -- --verbose
```

## Test Structure

```
test/
├── auth.e2e-spec.ts       # Main E2E test file
├── jest-e2e.json          # Jest E2E configuration
├── .env.test              # Test environment template
└── README.md              # This file
```

## Test Flow

### 1. Player Login Tests
- Registers a new player with unique credentials
- Validates successful login
- Tests invalid credential rejection

### 2. Affiliate Login Tests
- Registers affiliate with company metadata
- Validates affiliate-specific login
- Verifies affiliate type assignment

### 3. Admin Login Tests
- Registers admin user
- Tests dedicated admin login endpoint
- Validates admin role and permissions
- Rejects non-admin users from admin endpoints

### 4. JWT Validation Tests
- Validates access to protected endpoints
- Tests token introspection
- Rejects invalid/missing tokens

### 5. Token Refresh Tests
- Refreshes access token using refresh token
- Validates new token functionality
- Rejects invalid refresh tokens

### 6. MFA Tests
- Enrolls user in MFA
- Generates QR code and recovery codes
- Verifies TOTP codes (with mock support)
- Tests MFA disable functionality

### 7. Cross-Tenant Prevention Tests
- Creates user in alternate tenant
- Validates tenant isolation
- Prevents cross-tenant access
- Allows login with correct tenant

### 8. Session Management Tests
- Creates session on login
- Validates active sessions
- Tests logout and session termination
- Validates session recreation

### 9. Account Lockout Tests
- Creates user for lockout testing
- Triggers multiple failed login attempts
- Validates account lockout after threshold
- Confirms lockout with correct password

### 10. Password Change Tests
- Changes password with valid credentials
- Validates login with new password
- Rejects login with old password
- Rejects change with incorrect current password

### 11. Admin Profile Tests
- Retrieves admin profile with roles and permissions
- Validates permission arrays
- Tests admin logout
- Validates role-based access control

## Expected Results

### Success Criteria
- All tests pass (green)
- No authentication bypasses
- Tenant isolation enforced
- Session management working correctly
- Account lockout functioning
- Token refresh operational
- MFA enrollment available

### Known Limitations
- MFA verification requires real TOTP codes (may need mocking)
- Account lockout may persist between test runs
- Session termination behavior depends on implementation (JWT vs session-based)

## Troubleshooting

### Tests Failing with 401/403
- Verify `AUTH_SERVICE_URL` is correct
- Check if staging requires API keys or additional headers
- Ensure services (DB, Redis) are accessible

### Tests Failing with Network Errors
- Verify network connectivity to staging environment
- Check firewall/VPN requirements
- Validate service is running and healthy

### Account Lockout Persisting
- Tests create unique users each run (UUID-based)
- If needed, clear test data from database
- Adjust lockout threshold in staging config

### Rate Limiting Issues
- Tests include delays between requests (1000ms)
- Adjust `TEST_DELAY_MS` in environment if needed
- Check staging rate limit configuration

### Database Connection Issues
- Verify database credentials in staging
- Check database migrations are applied
- Ensure test database is accessible

## Cleanup

Tests create unique test users on each run. To clean up test data:

```sql
-- PostgreSQL cleanup query
DELETE FROM users
WHERE email LIKE '%-test-%@test.nexusgames.com';
```

Or use the cleanup script (if available):

```bash
npm run test:cleanup
```

## CI/CD Integration

### GitHub Actions Example

```yaml
name: Auth E2E Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'

      - name: Install Dependencies
        run: |
          cd agents/auth-service
          npm install

      - name: Run E2E Tests
        env:
          AUTH_SERVICE_URL: ${{ secrets.STAGING_AUTH_URL }}
          TENANT_ID: ${{ secrets.STAGING_TENANT_ID }}
        run: |
          cd agents/auth-service
          npm run test:e2e

      - name: Upload Test Results
        if: always()
        uses: actions/upload-artifact@v3
        with:
          name: test-results
          path: agents/auth-service/coverage-e2e/
```

## Support

For issues or questions:
- Check the main Auth Service README
- Review API documentation in Swagger (http://localhost:3000/api)
- Contact the platform team

## License

MIT - NexusGames Platform
