/**
 * Script: Create Test Affiliate Account for E2E Testing
 *
 * Creates a test affiliate account in both partner-matrix and auth-service
 * for Affiliate Portal integration testing.
 *
 * Usage:
 *   node create-test-affiliate.js
 *
 * Prerequisites:
 *   - auth-service must be running
 *   - partner-matrix database must be accessible
 */

const axios = require('axios');
const { Client } = require('pg');
const bcrypt = require('bcrypt');
const { nanoid } = require('nanoid');
const crypto = require('crypto');

const TEST_ACCOUNT = {
  email: 'e2e-test@nexusgames.xyz',
  password: 'E2eTestPass123',
  companyName: 'E2E Test Affiliate',
  tenantId: 'sports-bet-365',
  status: 'ACTIVE',
  kycStatus: 'APPROVED',
  type: 'AFFILIATE',
};

const config = {
  partnerMatrixDb: {
    host: process.env.PARTNER_MATRIX_DB_HOST || 'localhost',
    port: parseInt(process.env.PARTNER_MATRIX_DB_PORT || '5432'),
    database: process.env.PARTNER_MATRIX_DB_NAME || 'partner_matrix',
    user: process.env.PARTNER_MATRIX_DB_USER || 'postgres',
    password: process.env.PARTNER_MATRIX_DB_PASSWORD || 'postgres',
  },
  authServiceUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
  partnerMatrixUrl: process.env.PARTNER_MATRIX_URL || 'http://localhost:3008',
  internalApiKey: process.env.INTERNAL_API_KEY || 'internal-api-key',
};

async function main() {
  console.log('=== Create Test Affiliate Account ===');
  console.log(`Email: ${TEST_ACCOUNT.email}`);
  console.log(`Tenant: ${TEST_ACCOUNT.tenantId}`);
  console.log(`Company: ${TEST_ACCOUNT.companyName}`);
  console.log('');

  const client = new Client(config.partnerMatrixDb);

  try {
    await client.connect();
    console.log('✓ Connected to partner-matrix database');

    // Step 1: Check if affiliate already exists
    console.log('\n[Step 1] Checking for existing account...');
    const existingResult = await client.query(
      'SELECT id, contact_email, tenant_id FROM affiliates WHERE contact_email = $1 AND tenant_id = $2',
      [TEST_ACCOUNT.email, TEST_ACCOUNT.tenantId],
    );

    if (existingResult.rows.length > 0) {
      const existing = existingResult.rows[0];
      console.log(`⚠ Account already exists:`);
      console.log(`  ID: ${existing.id}`);
      console.log(`  Email: ${existing.contact_email}`);
      console.log(`  Tenant: ${existing.tenant_id}`);

      // Delete existing account
      console.log('\n[Cleanup] Deleting existing account...');
      await client.query('DELETE FROM affiliates WHERE id = $1', [existing.id]);
      console.log('✓ Deleted existing account from partner-matrix');

      // Try to delete from auth-service too
      try {
        await axios.delete(
          `${config.authServiceUrl}/api/v1/internal/users/${existing.id}`,
          {
            headers: { 'X-Internal-Api-Key': config.internalApiKey },
            validateStatus: () => true,
          },
        );
        console.log('✓ Deleted existing account from auth-service');
      } catch (err) {
        console.log('⚠ Could not delete from auth-service (may not exist)');
      }
    }

    // Step 2: Generate affiliate data
    console.log('\n[Step 2] Generating affiliate data...');
    const affiliateId = crypto.randomUUID();
    const affiliateCode = `E2E${nanoid(6).toUpperCase()}`;
    const apiKey = `pm_${nanoid(32)}`;

    // Hash password using bcrypt with 12 rounds (matching auth.service.ts)
    const passwordHash = await bcrypt.hash(TEST_ACCOUNT.password, 12);

    console.log(`  ID: ${affiliateId}`);
    console.log(`  Code: ${affiliateCode}`);
    console.log(`  Password: ${TEST_ACCOUNT.password}`);
    console.log(`  Password Hash: ${passwordHash.substring(0, 20)}...`);

    // Step 3: Try to create in auth-service (optional if service is running)
    console.log('\n[Step 3] Attempting to create account in auth-service...');
    let authServiceSynced = false;
    try {
      const authResponse = await axios.post(
        `${config.authServiceUrl}/api/v1/internal/users/sync`,
        {
          id: affiliateId,
          email: TEST_ACCOUNT.email.toLowerCase(),
          username: TEST_ACCOUNT.email.toLowerCase(),
          passwordHash: passwordHash,
          type: 'affiliate',
          status: 'active',
          tenantId: TEST_ACCOUNT.tenantId,
          metadata: {
            affiliateCode: affiliateCode,
            companyName: TEST_ACCOUNT.companyName,
            kycStatus: TEST_ACCOUNT.kycStatus,
            testAccount: true,
            createdBy: 'create-test-affiliate-script',
          },
        },
        {
          headers: {
            'X-Internal-Api-Key': config.internalApiKey,
            'Content-Type': 'application/json',
          },
          timeout: 5000,
        },
      );
      console.log('✓ Created account in auth-service');
      console.log(`  Response: ${JSON.stringify(authResponse.data)}`);
      authServiceSynced = true;
    } catch (error) {
      console.log('⚠ Auth-service not available (will auto-sync on first login)');
      console.log(`  Error: ${error.message}`);
      // Continue anyway - login will trigger auto-sync
    }

    // Step 4: Create in partner-matrix database
    console.log('\n[Step 4] Creating account in partner-matrix...');
    await client.query(
      `INSERT INTO affiliates (
        id, tenant_id, code, type, company_name, contact_email,
        status, tier_level, kyc_status, password_hash, api_key,
        default_currency, timezone, language, metadata, tags,
        created_at, updated_at, activated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW(), NOW(), NOW()
      )`,
      [
        affiliateId,
        TEST_ACCOUNT.tenantId,
        affiliateCode,
        TEST_ACCOUNT.type,
        TEST_ACCOUNT.companyName,
        TEST_ACCOUNT.email.toLowerCase(),
        TEST_ACCOUNT.status,
        1, // tier_level
        TEST_ACCOUNT.kycStatus,
        passwordHash,
        apiKey,
        'USD', // default_currency
        'UTC', // timezone
        'en', // language
        JSON.stringify({ testAccount: true, createdBy: 'script' }), // metadata
        JSON.stringify(['e2e-test']), // tags
      ],
    );
    console.log('✓ Created account in partner-matrix database');

    // Step 5: Verify account was created
    console.log('\n[Step 5] Verifying account creation...');
    const verifyResult = await client.query(
      'SELECT id, code, contact_email, company_name, status, kyc_status, tenant_id FROM affiliates WHERE id = $1',
      [affiliateId],
    );

    if (verifyResult.rows.length === 0) {
      throw new Error('Account not found after creation!');
    }

    const account = verifyResult.rows[0];
    console.log('✓ Account verified in database:');
    console.log(`  ID: ${account.id}`);
    console.log(`  Code: ${account.code}`);
    console.log(`  Email: ${account.contact_email}`);
    console.log(`  Company: ${account.company_name}`);
    console.log(`  Status: ${account.status}`);
    console.log(`  KYC Status: ${account.kyc_status}`);
    console.log(`  Tenant: ${account.tenant_id}`);

    // Step 6: Test login via partner-matrix endpoint
    console.log('\n[Step 6] Testing login via /partner/auth/login...');
    let loginSuccessful = false;
    try {
      const loginResponse = await axios.post(
        `${config.partnerMatrixUrl}/api/partner/auth/login`,
        {
          email: TEST_ACCOUNT.email,
          password: TEST_ACCOUNT.password,
        },
        {
          headers: {
            'X-Tenant-ID': TEST_ACCOUNT.tenantId,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        },
      );

      console.log('✓ Login successful!');
      console.log(`  HTTP Status: ${loginResponse.status}`);
      console.log(`  Access Token: ${loginResponse.data.accessToken?.substring(0, 50)}...`);
      console.log(`  Refresh Token: ${loginResponse.data.refreshToken?.substring(0, 50)}...`);
      console.log(`  Expires In: ${loginResponse.data.expiresIn}`);
      console.log(`  Affiliate ID: ${loginResponse.data.affiliate?.id}`);
      console.log(`  Affiliate Code: ${loginResponse.data.affiliate?.code}`);
      console.log(`  Company Name: ${loginResponse.data.affiliate?.companyName}`);
      loginSuccessful = true;
    } catch (error) {
      console.log('⚠ Login test failed (partner-matrix may not be running)');
      console.log(`  Error: ${error.message}`);
      if (error.response) {
        console.log(`  HTTP Status: ${error.response.status}`);
        console.log(`  Response: ${JSON.stringify(error.response.data)}`);
      }
      console.log('  Account created in database - test login manually when services are running');
    }

    // Success summary
    console.log('\n=== SUCCESS ===');
    console.log('Test affiliate account created and verified!');
    console.log('');
    console.log('Account Details:');
    console.log(`  Email: ${TEST_ACCOUNT.email}`);
    console.log(`  Password: ${TEST_ACCOUNT.password}`);
    console.log(`  Tenant: ${TEST_ACCOUNT.tenantId}`);
    console.log(`  Affiliate Code: ${affiliateCode}`);
    console.log(`  API Key: ${apiKey}`);
    console.log('');
    console.log('Login Endpoint:');
    console.log(`  POST ${config.partnerMatrixUrl}/api/partner/auth/login`);
    console.log('  Headers: { "X-Tenant-ID": "sports-bet-365" }');
    console.log(`  Body: { "email": "${TEST_ACCOUNT.email}", "password": "${TEST_ACCOUNT.password}" }`);
    console.log('');
    console.log('Account is ready for QA testing!');

  } catch (error) {
    console.error('\n✗ Script failed:', error.message);
    if (error.stack) {
      console.error(error.stack);
    }
    process.exit(1);
  } finally {
    await client.end();
    console.log('\n✓ Database connection closed');
  }
}

main().catch(console.error);
