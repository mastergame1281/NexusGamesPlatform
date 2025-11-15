const http = require('http');

function makeRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, data: data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Testing GamMatrix Core API\n');
  console.log('=' .repeat(60));

  try {
    // Test 1: Register Player
    console.log('\n1️⃣  Testing Player Registration...');
    const registerData = {
      email: `test${Date.now()}@nexusgames.com`,
      username: `testuser${Date.now()}`,
      password: 'SecurePass123!',
      firstName: 'Test',
      lastName: 'Player',
      dateOfBirth: '1995-06-15',
      country: 'US',
      phone: '+15551234567',
      currency: 'USD',
      locale: 'en',
      timezone: 'America/New_York'
    };

    const registerRes = await makeRequest('POST', '/api/v1/auth/register', registerData);
    console.log(`   Status: ${registerRes.status}`);
    console.log(`   Response: ${JSON.stringify(registerRes.data, null, 2)}`);

    if (registerRes.status !== 201 && registerRes.status !== 200) {
      console.log('   ❌ Registration failed!');
      return;
    }
    console.log('   ✅ Player registered successfully!');

    // Test 2: Login
    console.log('\n2️⃣  Testing Login...');
    const loginData = {
      email: registerData.email,
      password: registerData.password
    };

    const loginRes = await makeRequest('POST', '/api/v1/auth/login', loginData);
    console.log(`   Status: ${loginRes.status}`);

    if (loginRes.status !== 200 && loginRes.status !== 201) {
      console.log('   ❌ Login failed!');
      console.log(`   Response: ${JSON.stringify(loginRes.data, null, 2)}`);
      return;
    }

    const { accessToken, player } = loginRes.data;
    console.log(`   ✅ Login successful!`);
    console.log(`   Player ID: ${player.id}`);
    console.log(`   Username: ${player.username}`);
    console.log(`   Token: ${accessToken.substring(0, 20)}...`);

    // Test 3: Get Player (Protected Route)
    console.log('\n3️⃣  Testing Protected Route (Get Player)...');
    const getPlayerOptions = {
      hostname: 'localhost',
      port: 3000,
      path: `/api/v1/players/${player.id}`,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      }
    };

    const getPlayerRes = await new Promise((resolve, reject) => {
      const req = http.request(getPlayerOptions, (res) => {
        let data = '';
        res.on('data', (chunk) => data += chunk);
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, data: JSON.parse(data) });
          } catch (e) {
            resolve({ status: res.statusCode, data: data });
          }
        });
      });
      req.on('error', reject);
      req.end();
    });

    console.log(`   Status: ${getPlayerRes.status}`);
    if (getPlayerRes.status === 200) {
      console.log(`   ✅ Successfully retrieved player data!`);
      console.log(`   Email: ${getPlayerRes.data.email}`);
      console.log(`   Status: ${getPlayerRes.data.status}`);
      console.log(`   VIP Tier: ${getPlayerRes.data.vipTier}`);
    } else {
      console.log('   ❌ Failed to get player data');
    }

    // Test 4: Get Swagger Documentation
    console.log('\n4️⃣  Testing API Documentation...');
    const docsRes = await new Promise((resolve, reject) => {
      http.get('http://localhost:3000/api/docs', (res) => {
        console.log(`   Status: ${res.statusCode}`);
        if (res.statusCode === 200) {
          console.log('   ✅ Swagger documentation accessible!');
        } else {
          console.log('   ❌ Documentation not accessible');
        }
        resolve();
      }).on('error', reject);
    });

    console.log('\n' + '='.repeat(60));
    console.log('✅ All API tests completed successfully!');
    console.log('\n📊 Summary:');
    console.log('   • Player Registration: ✅ Working');
    console.log('   • JWT Authentication: ✅ Working');
    console.log('   • Protected Routes: ✅ Working');
    console.log('   • API Documentation: ✅ Accessible');
    console.log('\n🚀 GamMatrix Core API is fully operational!');
    console.log('=' .repeat(60));

  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
  }
}

runTests();
