/**
 * Test Login Script
 * Tests the login endpoint for the E2E test affiliate account
 */

const axios = require('axios');

const TEST_ACCOUNT = {
  email: 'e2e-test@nexusgames.xyz',
  password: 'E2eTestPass123',
  tenantId: 'sports-bet-365',
};

const config = {
  partnerMatrixUrl: process.env.PARTNER_MATRIX_URL || 'http://localhost:3008',
};

async function testLogin() {
  console.log('=== Testing Affiliate Login ===');
  console.log(`Email: ${TEST_ACCOUNT.email}`);
  console.log(`Tenant: ${TEST_ACCOUNT.tenantId}`);
  console.log(`Endpoint: ${config.partnerMatrixUrl}/api/partner/auth/login`);
  console.log('');

  try {
    console.log('Sending login request...');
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

    console.log('\n✓ LOGIN SUCCESSFUL!');
    console.log('');
    console.log('Response Details:');
    console.log(`  HTTP Status: ${loginResponse.status}`);
    console.log(`  Access Token: ${loginResponse.data.accessToken?.substring(0, 60)}...`);
    console.log(`  Refresh Token: ${loginResponse.data.refreshToken?.substring(0, 60)}...`);
    console.log(`  Expires In: ${loginResponse.data.expiresIn} seconds`);
    console.log('');
    console.log('Affiliate Details:');
    console.log(`  ID: ${loginResponse.data.affiliate?.id}`);
    console.log(`  Code: ${loginResponse.data.affiliate?.code}`);
    console.log(`  Company Name: ${loginResponse.data.affiliate?.companyName}`);
    console.log(`  Type: ${loginResponse.data.affiliate?.type}`);
    console.log(`  Status: ${loginResponse.data.affiliate?.status}`);
    console.log('');
    console.log('=== TEST PASSED ===');
    console.log('Account is ready for QA testing!');

    // Test token by calling /auth/me endpoint
    console.log('\n--- Testing Access Token ---');
    try {
      const meResponse = await axios.get(
        `${config.partnerMatrixUrl}/api/partner/auth/me`,
        {
          headers: {
            'Authorization': `Bearer ${loginResponse.data.accessToken}`,
            'X-Tenant-ID': TEST_ACCOUNT.tenantId,
          },
          timeout: 5000,
        },
      );
      console.log('✓ Token validated successfully');
      console.log(`  Profile retrieved: ${meResponse.data.companyName}`);
    } catch (error) {
      console.log('⚠ Token validation endpoint may not be available');
      console.log(`  Error: ${error.message}`);
    }

    return true;
  } catch (error) {
    console.log('\n✗ LOGIN FAILED');
    console.log(`  Error: ${error.message}`);

    if (error.code === 'ECONNREFUSED') {
      console.log('');
      console.log('⚠ Partner-matrix service is not running!');
      console.log('  Please start the service and try again.');
      console.log('');
      console.log('To start the service:');
      console.log('  cd agents/partner-matrix');
      console.log('  npm run start:dev');
    } else if (error.response) {
      console.log('');
      console.log('Response Details:');
      console.log(`  HTTP Status: ${error.response.status}`);
      console.log(`  Status Text: ${error.response.statusText}`);
      console.log(`  Response Data: ${JSON.stringify(error.response.data, null, 2)}`);
    }

    console.log('');
    console.log('=== TEST FAILED ===');
    console.log('Check the error above and ensure:');
    console.log('  1. Partner-matrix service is running');
    console.log('  2. Auth-service is running (for token generation)');
    console.log('  3. Database connection is working');
    console.log('  4. Account exists with correct credentials');

    return false;
  }
}

testLogin().then(success => {
  process.exit(success ? 0 : 1);
}).catch(error => {
  console.error('Unexpected error:', error);
  process.exit(1);
});
