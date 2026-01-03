/**
 * GSC Production API Test Script
 * Tests connection to GSC production environment
 */

const crypto = require('crypto');
const https = require('https');

// Production credentials
const CONFIG = {
  operatorCode: 'H9L1',
  secretKey: 'vXbxNdg2XiYp2vQx69QW64',
  baseUrl: 'https://production.gsimw.com',  // Production API
  callbackUrl: 'https://production.gsimw.com/'
};

// API paths
const API_PATHS = {
  PRODUCT_LIST: '/api/operators/available-products',
  GAME_LIST: '/api/operators/provider-games',
  WAGER_LIST: '/api/operators/wagers'
};

// Actions for signature
const ACTIONS = {
  PRODUCT_LIST: 'productlist',
  GAME_LIST: 'gamelist',
  WAGER_LIST: 'getwagers'
};

/**
 * Generate MD5 signature for GSC API
 * Format: md5(request_time + secret_key + action + operator_code)
 */
function generateSignature(action, requestTime) {
  const payload = `${requestTime}${CONFIG.secretKey}${action}${CONFIG.operatorCode}`;
  return crypto.createHash('md5').update(payload).digest('hex');
}

/**
 * Build query params for GET requests (milliseconds timestamp)
 */
function buildQueryParams(action) {
  const requestTime = Date.now();
  return {
    operator_code: CONFIG.operatorCode,
    request_time: requestTime,
    sign: generateSignature(action, requestTime)
  };
}

/**
 * Make HTTP GET request
 */
function httpGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, data: data });
        }
      });
    }).on('error', reject);
  });
}

/**
 * Test 1: Get available products
 */
async function testGetProducts() {
  console.log('\n=== TEST 1: Get Available Products ===');

  const params = buildQueryParams(ACTIONS.PRODUCT_LIST);
  const queryString = new URLSearchParams(params).toString();
  const url = `${CONFIG.baseUrl}${API_PATHS.PRODUCT_LIST}?${queryString}`;

  console.log('URL:', url);
  console.log('Params:', JSON.stringify(params, null, 2));

  try {
    const result = await httpGet(url);
    console.log('Status:', result.status);

    if (Array.isArray(result.data)) {
      console.log(`SUCCESS: Found ${result.data.length} products`);
      console.log('Sample products:', result.data.slice(0, 5).map(p => ({
        code: p.product_code,
        name: p.product_name || p.product_title
      })));
      return result.data;
    } else {
      console.log('Response:', JSON.stringify(result.data, null, 2));
      return result.data;
    }
  } catch (error) {
    console.error('ERROR:', error.message);
    return null;
  }
}

/**
 * Test 2: Get games for a product
 */
async function testGetGames(productCode) {
  console.log(`\n=== TEST 2: Get Games for Product ${productCode} ===`);

  const params = {
    ...buildQueryParams(ACTIONS.GAME_LIST),
    product_code: productCode
  };
  const queryString = new URLSearchParams(params).toString();
  const url = `${CONFIG.baseUrl}${API_PATHS.GAME_LIST}?${queryString}`;

  console.log('URL:', url);

  try {
    const result = await httpGet(url);
    console.log('Status:', result.status);

    if (Array.isArray(result.data)) {
      console.log(`SUCCESS: Found ${result.data.length} games`);
      console.log('Sample games:', result.data.slice(0, 3).map(g => ({
        code: g.game_code,
        name: g.game_name || g.game_title,
        type: g.game_type
      })));
      return result.data;
    } else if (result.data && result.data.provider_games) {
      console.log(`SUCCESS: Found ${result.data.provider_games.length} games`);
      console.log('Sample games:', result.data.provider_games.slice(0, 3).map(g => ({
        code: g.game_code,
        name: g.game_name || g.game_title,
        type: g.game_type
      })));
      return result.data.provider_games;
    } else {
      console.log('Response:', JSON.stringify(result.data, null, 2));
      return result.data;
    }
  } catch (error) {
    console.error('ERROR:', error.message);
    return null;
  }
}

/**
 * Test 3: Compare with staging
 */
async function testStagingComparison() {
  console.log('\n=== TEST 3: Compare Staging vs Production ===');

  // Test staging
  const stagingConfig = {
    baseUrl: 'https://staging.gsimw.com',
    operatorCode: 'H9L1',
    secretKey: 'vXbxNdg2XiYp2vQx69QW64'
  };

  const requestTime = Date.now();
  const stagingSign = crypto.createHash('md5')
    .update(`${requestTime}${stagingConfig.secretKey}productlist${stagingConfig.operatorCode}`)
    .digest('hex');

  const stagingParams = new URLSearchParams({
    operator_code: stagingConfig.operatorCode,
    request_time: requestTime,
    sign: stagingSign
  }).toString();

  const stagingUrl = `${stagingConfig.baseUrl}${API_PATHS.PRODUCT_LIST}?${stagingParams}`;

  console.log('Staging URL:', stagingUrl);

  try {
    const stagingResult = await httpGet(stagingUrl);
    console.log('Staging Status:', stagingResult.status);
    if (Array.isArray(stagingResult.data)) {
      console.log(`Staging: Found ${stagingResult.data.length} products`);
    } else {
      console.log('Staging Response:', JSON.stringify(stagingResult.data, null, 2).substring(0, 500));
    }
  } catch (error) {
    console.error('Staging ERROR:', error.message);
  }
}

/**
 * Test different base URLs
 */
async function testDifferentUrls() {
  console.log('\n=== TEST: Different API Base URLs ===');

  const baseUrls = [
    'https://production.gsimw.com',
    'https://api.production.gsimw.com',
    'https://productionapi.gsimw.com',
    'https://prod.gsimw.com',
    'https://gsimw.com',
    'https://staging.gsimw.com'  // Known working staging
  ];

  for (const baseUrl of baseUrls) {
    console.log(`\nTrying: ${baseUrl}`);

    const requestTime = Date.now();
    const sign = crypto.createHash('md5')
      .update(`${requestTime}${CONFIG.secretKey}productlist${CONFIG.operatorCode}`)
      .digest('hex');

    const params = new URLSearchParams({
      operator_code: CONFIG.operatorCode,
      request_time: requestTime,
      sign: sign
    }).toString();

    const url = `${baseUrl}${API_PATHS.PRODUCT_LIST}?${params}`;

    try {
      const result = await httpGet(url);
      console.log(`  Status: ${result.status}`);
      if (Array.isArray(result.data)) {
        console.log(`  SUCCESS: Found ${result.data.length} products`);
      } else if (result.data && result.data.code !== undefined) {
        console.log(`  Response code: ${result.data.code}, message: ${result.data.message}`);
      } else {
        console.log(`  Response: ${JSON.stringify(result.data).substring(0, 200)}`);
      }
    } catch (error) {
      console.log(`  ERROR: ${error.message}`);
    }
  }
}

/**
 * Main test runner
 */
async function main() {
  console.log('========================================');
  console.log('GSC Production API Test');
  console.log('========================================');
  console.log('Operator Code:', CONFIG.operatorCode);
  console.log('Base URL:', CONFIG.baseUrl);
  console.log('Callback URL:', CONFIG.callbackUrl);
  console.log('Time:', new Date().toISOString());

  // Test different URLs first
  await testDifferentUrls();

  // Test 1: Get products (original)
  const products = await testGetProducts();

  // Test 2: Get games for first product (if available)
  if (products && Array.isArray(products) && products.length > 0) {
    const firstProductCode = products[0].product_code;
    await testGetGames(firstProductCode);

    // Try Pragmatic Play (1006) if available
    const pragmaticProduct = products.find(p => p.product_code === 1006);
    if (pragmaticProduct) {
      await testGetGames(1006);
    }
  }

  console.log('\n========================================');
  console.log('Tests Complete');
  console.log('========================================');
}

main().catch(console.error);
