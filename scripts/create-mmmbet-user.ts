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

async function createMmmBetUser() {
  const mmmBetTenantId = '39ff4432-4000-4ea5-9d5e-8bc6076b40ff';

  const testUser = {
    email: 'demo.mmmbet@mmmbet.xyz',
    password: 'MmmBet123!Secure',
    companyName: 'MMMBet Demo Company',
    contactPhone: '+1-800-MMMBET-1',
    website: 'https://demo.mmmbet.xyz',
  };

  console.log('📝 Creating Test User for MMMBet Tenant\n');
  console.log(`Tenant ID: ${mmmBetTenantId}`);
  console.log(`Email: ${testUser.email}`);
  console.log(`Password: ${testUser.password}`);
  console.log(`\n⏳ Registering...\n`);

  try {
    const response = await httpsPost(
      'https://api.staging.nexusgames.xyz/partner/auth/register',
      testUser, // NO tenantId in body - header only
      {
        'Content-Type': 'application/json',
        'X-Tenant-ID': mmmBetTenantId,
      }
    );

    if (response.status === 201 || response.status === 200) {
      console.log('✅ User Created Successfully!\n');
      console.log('═'.repeat(70));
      console.log('TEST ACCOUNT - MMMBET TENANT');
      console.log('═'.repeat(70));
      console.log(`\nEmail:    ${testUser.email}`);
      console.log(`Password: ${testUser.password}`);
      console.log(`\nPortal URL: https://affiliate.staging.mmmbet.xyz/login`);
      console.log('═'.repeat(70));
      console.log('\nAccount Details:');
      console.log(`Affiliate ID:   ${response.data?.data?.affiliateId}`);
      console.log(`Affiliate Code: ${response.data?.data?.code}`);
      console.log(`Company Name:   ${response.data?.data?.companyName}`);
      console.log(`Status:         ${response.data?.data?.status}`);
      console.log(`Created:        ${response.data?.data?.createdAt}`);
      console.log('\n✨ Now testing login with correct tenant...\n');

      // Test login with correct tenant
      console.log('═'.repeat(70));
      console.log('VERIFYING LOGIN');
      console.log('═'.repeat(70) + '\n');

      const loginResponse = await httpsPost(
        'https://api.staging.nexusgames.xyz/partner/auth/login',
        {
          email: testUser.email,
          password: testUser.password,
        },
        {
          'Content-Type': 'application/json',
          'X-Tenant-ID': mmmBetTenantId,
        }
      );

      if (loginResponse.status === 200) {
        console.log('✅ LOGIN VERIFIED!\n');
        console.log('Account is ready to use!\n');
        console.log('═'.repeat(70));
        console.log('READY TO USE ON AFFILIATE PORTAL');
        console.log('═'.repeat(70));
        console.log(`\nEmail:    ${testUser.email}`);
        console.log(`Password: ${testUser.password}`);
        console.log(`Portal:   https://affiliate.staging.mmmbet.xyz/login`);
        console.log('\n✨ You can now login successfully!');
      } else {
        console.log(`❌ Login test failed with status ${loginResponse.status}`);
        if (loginResponse.data?.message) {
          console.log(`Message: ${loginResponse.data.message}`);
        }
      }
    } else {
      console.log(`❌ Registration failed with status ${response.status}`);
      console.log(`Response: ${JSON.stringify(response.data, null, 2)}`);
    }
  } catch (error: any) {
    console.log(`❌ Error: ${error.message}`);
  }
}

createMmmBetUser();
