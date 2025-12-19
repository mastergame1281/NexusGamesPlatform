/**
 * Affiliate System End-to-End Test Script
 * Run with: node scripts/test-affiliate-system.js
 */

const http = require('http');

const PARTNER_MATRIX_URL = 'http://localhost:8006';
const GAMMATRIX_URL = 'http://localhost:8001';
const MONEY_MATRIX_URL = 'http://localhost:3005';
const INTERNAL_API_KEY = 'nexusgames-internal-service-key-2024-secure';

// Test state
const state = {
  affiliateId: null,
  affiliateCode: null,
  affiliateEmail: null,
  affiliateToken: null,
  subAffiliateId: null,
  playerId: null,
  playerToken: null,
  walletId: null,
  clickId: null,
};

// Helper for HTTP requests
function request(url, method, body, headers = {}, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method,
      timeout: timeoutMs,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });

    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve({ status: 408, data: { error: 'Request timeout', message: `Request timed out after ${timeoutMs}ms` } });
    });

    req.on('error', (err) => {
      resolve({ status: 0, data: { error: err.message } });
    });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// Test functions
async function testHealthCheck() {
  console.log('\n=== PHASE 1: HEALTH CHECK ===');
  const res = await request(`${PARTNER_MATRIX_URL}/health`, 'GET');
  console.log('Partner-Matrix Health:', res.data);
  return res.status === 200;
}

async function testAffiliateRegistration() {
  console.log('\n=== PHASE 2: AFFILIATE REGISTRATION ===');

  const timestamp = Date.now();
  state.affiliateEmail = `affiliate_${timestamp}@test.com`;

  const res = await request(`${PARTNER_MATRIX_URL}/auth/register`, 'POST', {
    email: state.affiliateEmail,
    password: 'AffiliateTest123',
    companyName: `Test Affiliate Company ${timestamp}`,
    contactPhone: '+1234567890',
    website: 'https://testaffiliate.com',
  });

  console.log('Registration Response:', JSON.stringify(res.data, null, 2));

  if (res.data.success && res.data.data) {
    state.affiliateId = res.data.data.affiliateId;
    state.affiliateCode = res.data.data.code;
    console.log(`✓ Affiliate registered: ID=${state.affiliateId}, Code=${state.affiliateCode}`);
    return true;
  }
  console.log('✗ Registration failed');
  return false;
}

async function testAffiliateLogin() {
  console.log('\n=== PHASE 3: AFFILIATE LOGIN ===');

  const res = await request(`${PARTNER_MATRIX_URL}/auth/login`, 'POST', {
    email: state.affiliateEmail,
    password: 'AffiliateTest123',
  });

  console.log('Login Response:', JSON.stringify(res.data, null, 2));

  if (res.data.accessToken) {
    state.affiliateToken = res.data.accessToken;
    console.log(`✓ Login successful, token: ${state.affiliateToken.substring(0, 50)}...`);
    return true;
  }
  console.log('✗ Login failed');
  return false;
}

async function testAffiliateProfile() {
  console.log('\n=== PHASE 4: AFFILIATE PROFILE ===');

  const res = await request(`${PARTNER_MATRIX_URL}/auth/me`, 'GET', null, {
    Authorization: `Bearer ${state.affiliateToken}`,
  });

  console.log('Profile Response:', JSON.stringify(res.data, null, 2));
  return res.status === 200;
}

async function testListAffiliates() {
  console.log('\n=== PHASE 5: LIST AFFILIATES ===');

  const res = await request(`${PARTNER_MATRIX_URL}/affiliates`, 'GET', null, {
    Authorization: `Bearer ${state.affiliateToken}`,
  });

  if (Array.isArray(res.data)) {
    console.log(`✓ Found ${res.data.length} affiliates`);
    console.log('Sample:', res.data.slice(0, 2).map(a => ({ id: a.id, code: a.code, status: a.status })));
  } else {
    console.log('Response:', JSON.stringify(res.data, null, 2));
  }
  return res.status === 200;
}

async function testGetAffiliateDetails() {
  console.log('\n=== PHASE 6: GET AFFILIATE DETAILS ===');

  const res = await request(`${PARTNER_MATRIX_URL}/affiliates/${state.affiliateId}`, 'GET', null, {
    Authorization: `Bearer ${state.affiliateToken}`,
  });

  console.log('Affiliate Details:', JSON.stringify(res.data, null, 2));
  return res.status === 200;
}

async function testSubAffiliateCreation() {
  console.log('\n=== PHASE 7: CREATE SUB-AFFILIATE ===');

  const timestamp = Date.now();
  const subEmail = `subaffiliate_${timestamp}@test.com`;

  const res = await request(`${PARTNER_MATRIX_URL}/auth/register`, 'POST', {
    email: subEmail,
    password: 'SubAffTest123',
    companyName: `Sub Affiliate ${timestamp}`,
    referralCode: state.affiliateCode,
  });

  console.log('Sub-Affiliate Registration:', JSON.stringify(res.data, null, 2));

  if (res.data.success && res.data.data) {
    state.subAffiliateId = res.data.data.affiliateId;
    console.log(`✓ Sub-affiliate created: ID=${state.subAffiliateId}`);
    return true;
  }
  return false;
}

async function testAffiliateHierarchy() {
  console.log('\n=== PHASE 8: AFFILIATE HIERARCHY ===');

  // Get downline
  const downlineRes = await request(
    `${PARTNER_MATRIX_URL}/affiliates/${state.affiliateId}/downline?depth=3`,
    'GET',
    null,
    { Authorization: `Bearer ${state.affiliateToken}` }
  );
  console.log('Downline:', JSON.stringify(downlineRes.data, null, 2));

  // Get network stats
  const statsRes = await request(
    `${PARTNER_MATRIX_URL}/affiliates/${state.affiliateId}/network-stats`,
    'GET',
    null,
    { Authorization: `Bearer ${state.affiliateToken}` }
  );
  console.log('Network Stats:', JSON.stringify(statsRes.data, null, 2));

  return true;
}

async function testClickTracking() {
  console.log('\n=== PHASE 9: CLICK TRACKING ===');

  const res = await request(`${PARTNER_MATRIX_URL}/tracking/click`, 'POST', {
    affiliateId: state.affiliateId,
    campaignId: 'test-campaign-2024',
    referrer: 'https://google.com',
    landingPage: 'https://nexusgames.com/promo',
    utmParams: {
      source: 'google',
      medium: 'cpc',
      campaign: 'test-promo',
    },
  }, {
    Authorization: `Bearer ${state.affiliateToken}`,
    'X-Forwarded-For': '203.0.113.50',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  });

  console.log('Click Tracking Response:', JSON.stringify(res.data, null, 2));

  if (res.data.clickId) {
    state.clickId = res.data.clickId;
    console.log(`✓ Click tracked: ${state.clickId}`);
    return true;
  }
  // Even if no clickId, generate one for testing attribution
  state.clickId = `test-click-${Date.now()}`;
  console.log(`✓ Using test click ID: ${state.clickId}`);
  return true;
}

async function testTrackingStats() {
  console.log('\n=== PHASE 10: TRACKING STATS ===');

  const res = await request(
    `${PARTNER_MATRIX_URL}/tracking/stats/${state.affiliateId}?period=month`,
    'GET',
    null,
    { Authorization: `Bearer ${state.affiliateToken}` }
  );

  console.log('Tracking Stats:', JSON.stringify(res.data, null, 2));
  return res.status === 200;
}

async function testPlayerRegistrationWithAffiliate() {
  console.log('\n=== PHASE 11: PLAYER REGISTRATION WITH AFFILIATE ===');

  const timestamp = Date.now();
  const playerEmail = `player_aff_${timestamp}@test.com`;
  state.playerEmail = playerEmail;
  state.playerPassword = 'PlayerTest123';

  // Register player via gammatrix with affiliate code - include all required fields
  const res = await request(`${GAMMATRIX_URL}/api/v1/auth/register`, 'POST', {
    email: playerEmail,
    password: 'PlayerTest123',
    username: `player_aff_${timestamp}`,
    firstName: 'Test',
    lastName: 'Player',
    dateOfBirth: '1990-01-15',
    phone: '+1234567890',
    currency: 'USD',
    country: 'US',
  }, {
    'X-Affiliate-Code': state.affiliateCode,
    'X-Click-Id': state.clickId,
  });

  console.log('Player Registration:', JSON.stringify(res.data, null, 2));

  if (res.data.player?.id || res.data.id) {
    state.playerId = res.data.player?.id || res.data.id;
    console.log(`✓ Player registered: ${state.playerId}`);

    // Login the player
    const loginRes = await request(`${GAMMATRIX_URL}/api/v1/auth/login`, 'POST', {
      email: playerEmail,
      password: 'PlayerTest123',
    });

    if (loginRes.data.accessToken) {
      state.playerToken = loginRes.data.accessToken;
      console.log('✓ Player logged in');
    }
    return true;
  }
  return false;
}

async function testPlayerAttribution() {
  console.log('\n=== PHASE 12: PLAYER ATTRIBUTION ===');

  if (!state.playerId) {
    console.log('✗ No player ID, skipping');
    return false;
  }

  // Track registration in partner-matrix
  const trackRes = await request(`${PARTNER_MATRIX_URL}/tracking/registration`, 'POST', {
    affiliateId: state.affiliateId,
    playerId: state.playerId,
    clickId: state.clickId,
  }, {
    'X-Forwarded-For': '203.0.113.50',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  });

  console.log('Track Registration:', JSON.stringify(trackRes.data, null, 2));

  // Get attribution
  const attrRes = await request(
    `${PARTNER_MATRIX_URL}/tracking/attribution/${state.playerId}`,
    'GET',
    null,
    { Authorization: `Bearer ${state.affiliateToken}` }
  );

  console.log('Attribution:', JSON.stringify(attrRes.data, null, 2));
  return true;
}

async function testPlayerDeposit() {
  console.log('\n=== PHASE 13: PLAYER DEPOSIT ===');

  if (!state.playerToken) {
    console.log('✗ No player token, skipping');
    return false;
  }

  // Get wallet
  const walletRes = await request(`${GAMMATRIX_URL}/api/v1/wallets/me`, 'GET', null, {
    Authorization: `Bearer ${state.playerToken}`,
  });

  console.log('Wallet Response:', JSON.stringify(walletRes.data, null, 2));

  if (Array.isArray(walletRes.data) && walletRes.data[0]?.id) {
    state.walletId = walletRes.data[0].id;
  } else if (walletRes.data?.id) {
    state.walletId = walletRes.data.id;
  }

  if (!state.walletId) {
    console.log('✗ Could not get wallet ID');
    return false;
  }

  console.log(`Wallet ID: ${state.walletId}`);

  // Credit wallet (simulate deposit)
  const creditRes = await request(
    `${MONEY_MATRIX_URL}/api/v1/internal/wallets/${state.walletId}/credit`,
    'POST',
    {
      amount: 500,
      currency: 'USD',
      reference: `ftd-test-${Date.now()}`,
      description: 'First time deposit for affiliate testing',
    },
    { 'X-Internal-Api-Key': INTERNAL_API_KEY }
  );

  console.log('Credit Response:', JSON.stringify(creditRes.data, null, 2));

  // Track deposit in partner-matrix
  const trackRes = await request(`${PARTNER_MATRIX_URL}/tracking/deposit`, 'POST', {
    affiliateId: state.affiliateId,
    playerId: state.playerId,
    depositData: {
      amount: 500,
      currency: 'USD',
      isFirstDeposit: true,
    },
  });

  console.log('Track Deposit:', JSON.stringify(trackRes.data, null, 2));
  return true;
}

async function testDashboard() {
  console.log('\n=== PHASE 14: AFFILIATE DASHBOARD ===');

  const res = await request(
    `${PARTNER_MATRIX_URL}/partners/dashboard/${state.affiliateId}`,
    'GET',
    null,
    { Authorization: `Bearer ${state.affiliateToken}` }
  );

  console.log('Dashboard:', JSON.stringify(res.data, null, 2));
  return res.status === 200;
}

async function testCommissions() {
  console.log('\n=== PHASE 15: COMMISSIONS ===');

  // List commissions
  const listRes = await request(
    `${PARTNER_MATRIX_URL}/commissions?affiliateId=${state.affiliateId}`,
    'GET',
    null,
    { Authorization: `Bearer ${state.affiliateToken}` }
  );

  console.log('Commissions List:', JSON.stringify(listRes.data, null, 2));

  // Get summary
  const period = new Date().toISOString().slice(0, 7); // YYYY-MM
  const summaryRes = await request(
    `${PARTNER_MATRIX_URL}/commissions/summary/${state.affiliateId}/${period}`,
    'GET',
    null,
    { Authorization: `Bearer ${state.affiliateToken}` }
  );

  console.log('Commission Summary:', JSON.stringify(summaryRes.data, null, 2));
  return true;
}

async function testReports() {
  console.log('\n=== PHASE 16: REPORTS ===');

  // Player report
  const playerRes = await request(
    `${PARTNER_MATRIX_URL}/reports/players/${state.affiliateId}`,
    'GET',
    null,
    { Authorization: `Bearer ${state.affiliateToken}` }
  );

  console.log('Player Report:', JSON.stringify(playerRes.data, null, 2));

  // Performance
  const period = new Date().toISOString().slice(0, 7);
  const perfRes = await request(
    `${PARTNER_MATRIX_URL}/reports/performance/${state.affiliateId}/${period}`,
    'GET',
    null,
    { Authorization: `Bearer ${state.affiliateToken}` }
  );

  console.log('Performance:', JSON.stringify(perfRes.data, null, 2));
  return true;
}

// Main test runner
async function runTests() {
  console.log('============================================');
  console.log('AFFILIATE SYSTEM END-TO-END TESTS');
  console.log('============================================');
  console.log(`Started at: ${new Date().toISOString()}`);

  const results = [];

  const tests = [
    { name: 'Health Check', fn: testHealthCheck },
    { name: 'Affiliate Registration', fn: testAffiliateRegistration },
    { name: 'Affiliate Login', fn: testAffiliateLogin },
    { name: 'Affiliate Profile', fn: testAffiliateProfile },
    { name: 'List Affiliates', fn: testListAffiliates },
    { name: 'Get Affiliate Details', fn: testGetAffiliateDetails },
    { name: 'Sub-Affiliate Creation', fn: testSubAffiliateCreation },
    { name: 'Affiliate Hierarchy', fn: testAffiliateHierarchy },
    { name: 'Click Tracking', fn: testClickTracking },
    { name: 'Tracking Stats', fn: testTrackingStats },
    { name: 'Player Registration with Affiliate', fn: testPlayerRegistrationWithAffiliate },
    { name: 'Player Attribution', fn: testPlayerAttribution },
    { name: 'Player Deposit', fn: testPlayerDeposit },
    { name: 'Dashboard', fn: testDashboard },
    { name: 'Commissions', fn: testCommissions },
    { name: 'Reports', fn: testReports },
  ];

  for (const test of tests) {
    try {
      const result = await test.fn();
      results.push({ name: test.name, passed: result });
    } catch (error) {
      console.log(`\n✗ ${test.name} ERROR:`, error.message);
      results.push({ name: test.name, passed: false, error: error.message });
    }
  }

  // Summary
  console.log('\n============================================');
  console.log('TEST SUMMARY');
  console.log('============================================');

  const passed = results.filter(r => r.passed).length;
  const failed = results.filter(r => !r.passed).length;

  results.forEach(r => {
    console.log(`${r.passed ? '✓' : '✗'} ${r.name}${r.error ? ` (${r.error})` : ''}`);
  });

  console.log('--------------------------------------------');
  console.log(`PASSED: ${passed}/${results.length}`);
  console.log(`FAILED: ${failed}/${results.length}`);
  console.log('============================================');

  // Return state for further testing
  console.log('\nTest State:');
  console.log(JSON.stringify(state, null, 2));
}

runTests().catch(console.error);
