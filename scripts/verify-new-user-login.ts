import * as https from 'https';

function httpsPost(url: string, data: any, headers: any): Promise<any> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || 443,
      path: urlObj.pathname + urlObj.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      rejectUnauthorized: false,
    };

    const req = https.request(options, (res) => {
      let responseData = '';

      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        resolve({
          status: res.statusCode,
          data: responseData ? JSON.parse(responseData) : null,
        });
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.write(JSON.stringify(data));
    req.end();
  });
}

async function verifyLogin() {
  console.log('🧪 Verifying New User Login\n');
  console.log('═'.repeat(70));
  console.log('TEST USER CREDENTIALS');
  console.log('═'.repeat(70));
  console.log('\nEmail:    test.user@mmmbet.xyz');
  console.log('Password: MmmBet123!Secure');
  console.log('Portal:   https://affiliate.staging.mmmbet.xyz/login');
  console.log('\n' + '═'.repeat(70));
  console.log('TESTING API ENDPOINT');
  console.log('═'.repeat(70) + '\n');

  try {
    console.log('⏳ Sending login request to API...\n');

    const response = await httpsPost(
      'https://api.staging.nexusgames.xyz/partner/auth/login',
      {
        email: 'test.user@mmmbet.xyz',
        password: 'MmmBet123!Secure',
      },
      {
        'Content-Type': 'application/json',
        'X-Tenant-ID': 'test-tenant',
      }
    );

    console.log(`HTTP Status: ${response.status}\n`);

    if (response.status === 200) {
      console.log('✅ LOGIN SUCCESSFUL!\n');

      console.log('📋 Response Data:');
      console.log('─'.repeat(70));
      if (response.data?.success) {
        console.log(`Success:      ${response.data.success}`);
      }
      if (response.data?.message) {
        console.log(`Message:      ${response.data.message}`);
      }
      if (response.data?.accessToken) {
        console.log(`Access Token: ${response.data.accessToken.substring(0, 60)}...`);
      }
      if (response.data?.affiliate) {
        console.log(`\nAffiliate Details:`);
        console.log(`  ID:       ${response.data.affiliate.id}`);
        console.log(`  Email:    ${response.data.affiliate.email}`);
        console.log(`  Code:     ${response.data.affiliate.code}`);
        console.log(`  Company:  ${response.data.affiliate.companyName}`);
        console.log(`  Status:   ${response.data.affiliate.status}`);
      }
      console.log('─'.repeat(70));

      console.log('\n✨ User can now login to https://affiliate.staging.mmmbet.xyz');
      console.log('\n📌 If frontend login isn\'t working, it\'s likely a CORS or frontend issue.');
      console.log('   The backend API is working correctly (HTTP 200).');
    } else if (response.status === 401) {
      console.log('❌ LOGIN FAILED - Unauthorized\n');
      console.log('Possible reasons:');
      console.log('  1. User credentials are incorrect');
      console.log('  2. User not found in system');
      console.log('  3. User account not activated\n');
      console.log('Response:', JSON.stringify(response.data, null, 2));
    } else {
      console.log(`❌ Unexpected Status: ${response.status}\n`);
      console.log('Response:', JSON.stringify(response.data, null, 2));
    }
  } catch (error: any) {
    console.log(`❌ Error: ${error.message}`);
  }
}

verifyLogin();
