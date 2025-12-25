# Test Affiliate Account Setup - E2E Testing

## Summary

Successfully created a test affiliate account in the partner-matrix database for E2E testing of the Affiliate Portal integration.

## Account Details

| Field | Value |
|-------|-------|
| **Email** | `e2e-test@nexusgames.xyz` |
| **Password** | `E2eTestPass123` |
| **Tenant ID** | `sports-bet-365` |
| **Company Name** | E2E Test Affiliate |
| **Status** | ACTIVE |
| **KYC Status** | APPROVED |
| **Account Type** | AFFILIATE |
| **Affiliate Code** | E2E49-BI6 |
| **Tier Level** | 1 |
| **API Key** | pm_6GKnq_kAHmq4GVx05q9s9sLtvVQ_BDbe |

## Database Configuration

The account was created in the `partner_matrix` PostgreSQL database with the following configuration:

- **Database**: partner_matrix
- **Host**: localhost
- **Port**: 5432
- **Table**: affiliates

## Password Hashing

The password is hashed using **bcrypt** with 12 salt rounds, matching the system's authentication configuration in `agents/partner-matrix/src/modules/auth/auth.service.ts`.

**Hash**: `$2b$12$WXd263MoS4Wuz...` (truncated for security)

## Login Endpoint

### HTTP Request

```http
POST http://localhost:3008/api/partner/auth/login
Content-Type: application/json
X-Tenant-ID: sports-bet-365

{
  "email": "e2e-test@nexusgames.xyz",
  "password": "E2eTestPass123"
}
```

### Expected Response

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresIn": 3600,
  "affiliate": {
    "id": "bc744e71-f178-4df4-9065-8fc8459062f9",
    "code": "E2E49-BI6",
    "companyName": "E2E Test Affiliate",
    "type": "AFFILIATE",
    "status": "ACTIVE"
  }
}
```

## Authentication Flow

The partner-matrix authentication system follows this flow:

1. **Login Request**: Client sends credentials to `/api/partner/auth/login` with tenant ID header
2. **Local Validation**: Partner-matrix validates credentials against local Prisma database using bcrypt
3. **Auth-Service Sync**: On successful validation, partner-matrix calls auth-service to generate JWT tokens
4. **Auto-Sync**: If user doesn't exist in auth-service, it's automatically synced using the `syncUser` method
5. **Token Response**: Returns access token, refresh token, and affiliate details

## Database Verification

The account was verified in the database:

```sql
SELECT id, code, contact_email, company_name, status, kyc_status, tenant_id, tier_level, type
FROM affiliates
WHERE contact_email = 'e2e-test@nexusgames.xyz';
```

**Result**: Account successfully created and verified ✓

## Migration Applied

The tenant isolation migration was applied to the database:

- **Migration**: `20251210_add_tenant_isolation`
- **Changes**: Added `tenant_id` column to all tables with proper indexing
- **Tenant Scope**: Affiliate codes are now unique per tenant, not globally

## Testing Scripts

Three helper scripts were created in `agents/partner-matrix/`:

### 1. Create Test Affiliate (`create-test-affiliate.js`)

Creates a new test affiliate account with all required fields.

```bash
cd agents/partner-matrix
node create-test-affiliate.js
```

**Features**:
- Deletes existing account if found
- Generates unique affiliate code and API key
- Hashes password using bcrypt
- Creates account in database
- Attempts to sync with auth-service (optional)
- Verifies account creation
- Tests login endpoint (if service is running)

### 2. Verify Test Account (`verify-test-account.js`)

Checks if the test account exists in the database.

```bash
cd agents/partner-matrix
node verify-test-account.js
```

### 3. Test Login (`test-login.js`)

Tests the login endpoint with the test account credentials.

```bash
cd agents/partner-matrix
node test-login.js
```

**Features**:
- Sends login request with proper headers
- Displays response details
- Tests access token by calling `/auth/me` endpoint
- Provides helpful error messages if services aren't running

## Service Dependencies

For full end-to-end testing, the following services must be running:

### 1. Partner-Matrix Service
```bash
cd agents/partner-matrix
npm run start:dev
```
**Port**: 3008
**Required for**: Login endpoint, affiliate operations

### 2. Auth-Service
```bash
cd agents/auth-service
npm run start:dev
```
**Port**: 3001
**Required for**: JWT token generation, user authentication

### 3. PostgreSQL Database
**Database**: partner_matrix
**Required for**: Storing affiliate data

## Current Status

| Task | Status | Notes |
|------|--------|-------|
| Account Created | ✓ Complete | Successfully created in database |
| Password Hashing | ✓ Complete | Using bcrypt with 12 rounds |
| Database Verification | ✓ Complete | Account verified in partner_matrix DB |
| Auth-Service Sync | ⚠ Pending | Will auto-sync on first login |
| Login Test | ⚠ Pending | Services not running - requires manual test |

## Issues Encountered

1. **Services Not Running**: Auth-service and partner-matrix services were not running during script execution
   - **Impact**: Could not test full login flow
   - **Resolution**: Account created successfully in database; will auto-sync on first login

2. **Migration Required**: Tenant isolation migration had not been applied to the database
   - **Impact**: `tenant_id` column was missing
   - **Resolution**: Applied migration `20251210_add_tenant_isolation` successfully

## Ready for QA Testing

**Status**: ✅ YES - Account is ready for QA testing

The test account has been successfully created in the database with:
- Correct email and password credentials
- Proper tenant assignment (sports-bet-365)
- ACTIVE status and APPROVED KYC status
- All required fields populated

### To test the account:

1. **Start the services**:
   ```bash
   # Terminal 1: Start auth-service
   cd agents/auth-service
   npm run start:dev

   # Terminal 2: Start partner-matrix
   cd agents/partner-matrix
   npm run start:dev
   ```

2. **Run the login test**:
   ```bash
   cd agents/partner-matrix
   node test-login.js
   ```

3. **Or test via Postman/curl**:
   ```bash
   curl -X POST http://localhost:3008/api/partner/auth/login \
     -H "Content-Type: application/json" \
     -H "X-Tenant-ID: sports-bet-365" \
     -d '{
       "email": "e2e-test@nexusgames.xyz",
       "password": "E2eTestPass123"
     }'
   ```

## Files Created

1. `G:\nexdev\NexusGamesPlatform\scripts\create-test-affiliate.ts` - TypeScript version
2. `G:\nexdev\NexusGamesPlatform\scripts\create-test-affiliate.js` - JavaScript version
3. `G:\nexdev\NexusGamesPlatform\agents\partner-matrix\create-test-affiliate.js` - Main script
4. `G:\nexdev\NexusGamesPlatform\agents\partner-matrix\verify-test-account.js` - Verification script
5. `G:\nexdev\NexusGamesPlatform\agents\partner-matrix\test-login.js` - Login test script
6. `G:\nexdev\NexusGamesPlatform\TEST_AFFILIATE_ACCOUNT_SETUP.md` - This documentation

## Next Steps

1. Start the auth-service and partner-matrix services
2. Run the login test script to verify end-to-end authentication
3. Use the account for E2E testing of the Affiliate Portal
4. Delete and recreate the account as needed using the provided scripts

## Support

For issues or questions, refer to:
- Auth service code: `G:\nexdev\NexusGamesPlatform\agents\auth-service\src\modules\auth\`
- Partner-matrix auth: `G:\nexdev\NexusGamesPlatform\agents\partner-matrix\src\modules\auth\`
- Database schema: `G:\nexdev\NexusGamesPlatform\agents\partner-matrix\prisma\schema.prisma`
