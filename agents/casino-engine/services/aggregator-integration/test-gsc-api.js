const crypto = require('crypto');
const https = require('https');

// Config from .env
const config = {
  operatorUrl: 'https://staging.gsimw.com',
  operatorCode: 'H9L1',
  secretKey: 'EZDnpzv9pmui6sWmuukpjJ',
  currency: 'IDR'
};

// Generate signature for operator APIs
function generateSignature(action, requestTime) {
  const payload = `${requestTime}${config.secretKey}${action}${config.operatorCode}`;
  return crypto.createHash('md5').update(payload).digest('hex');
}

// Make GET request with query params
function makeGetRequest(path, params) {
  return new Promise((resolve, reject) => {
    const queryString = new URLSearchParams(params).toString();
    const url = `${config.operatorUrl}${path}?${queryString}`;

    console.log(`\nRequest: GET ${path}`);
    console.log(`Query params:`, params);

    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json);
        } catch (e) {
          resolve(data);
        }
      });
    }).on('error', reject);
  });
}

// Make POST request
function makePostRequest(path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${config.operatorUrl}${path}`);
    const data = JSON.stringify(body);

    console.log(`\nRequest: POST ${path}`);
    console.log(`Body:`, JSON.stringify(body, null, 2));

    const options = {
      hostname: url.hostname,
      port: 443,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    };

    const req = https.request(options, (res) => {
      let responseData = '';
      res.on('data', chunk => responseData += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(responseData);
          resolve(json);
        } catch (e) {
          resolve(responseData);
        }
      });
    });

    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function testProductList() {
  console.log('\n========== TEST 1: Get Product List (3.6) ==========');
  const requestTime = Date.now();
  const sign = generateSignature('productlist', requestTime);

  const result = await makeGetRequest('/api/operators/available-products', {
    operator_code: config.operatorCode,
    sign,
    request_time: requestTime
  });

  console.log('\nResponse:', JSON.stringify(result, null, 2));
  return result;
}

async function testGameList(productCode = 1006) {
  console.log('\n========== TEST 2: Get Game List (3.4) ==========');
  const requestTime = Date.now();
  const sign = generateSignature('gamelist', requestTime);

  const result = await makeGetRequest('/api/operators/provider-games', {
    operator_code: config.operatorCode,
    product_code: productCode,
    game_type: 'SLOT',
    sign,
    request_time: requestTime
  });

  console.log('\nResponse:', JSON.stringify(result, null, 2));
  return result;
}

async function testWagerList() {
  console.log('\n========== TEST 3: Get Wager List (3.2) ==========');
  const requestTime = Date.now();
  const sign = generateSignature('getwagers', requestTime);

  // Last 5 minutes
  const end = requestTime;
  const start = requestTime - (5 * 60 * 1000);

  const result = await makeGetRequest('/api/operators/wagers', {
    operator_code: config.operatorCode,
    sign,
    request_time: requestTime,
    start,
    end,
    size: 100
  });

  console.log('\nResponse:', JSON.stringify(result, null, 2));
  return result;
}

async function testWalletBalance() {
  console.log('\n========== TEST 4: Wallet Balance (3.12) ==========');
  const requestTime = Date.now();
  const sign = generateSignature('getwalletcurrencies', requestTime);

  const result = await makeGetRequest('/api/operators/wallet-balance', {
    operator_code: config.operatorCode,
    sign,
    request_time: requestTime
  });

  console.log('\nResponse:', JSON.stringify(result, null, 2));
  return result;
}

async function testLaunchGame() {
  console.log('\n========== TEST 5: Launch Game (3.1) ==========');
  const requestTime = Math.floor(Date.now() / 1000); // seconds for POST
  const sign = generateSignature('launchgame', requestTime);

  const result = await makePostRequest('/api/operators/launch-game', {
    operator_code: config.operatorCode,
    member_account: 'test_user_001',
    password: 'e10adc3949ba59abbe56e057f20f883e',
    nickname: 'TestPlayer',
    currency: config.currency,
    game_code: 'vs20doghouse',
    product_code: 1006,
    game_type: 'SLOT',
    language_code: 0,
    ip: '127.0.0.1',
    platform: 'WEB',
    sign,
    request_time: requestTime,
    operator_lobby_url: 'http://localhost:3003/lobby'
  });

  console.log('\nResponse:', JSON.stringify(result, null, 2));
  return result;
}

// Run tests
async function runTests() {
  console.log('GSC API Test Suite');
  console.log('==================');
  console.log(`Operator: ${config.operatorCode}`);
  console.log(`Environment: staging`);
  console.log(`Currency: ${config.currency}`);

  try {
    await testProductList();
    await testGameList();
    await testWagerList();
    await testWalletBalance();
    // await testLaunchGame(); // Uncomment to test game launch
  } catch (error) {
    console.error('\nError:', error.message);
  }
}

runTests();
