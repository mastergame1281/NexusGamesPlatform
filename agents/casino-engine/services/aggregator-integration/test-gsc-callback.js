const crypto = require('crypto');
const http = require('http');

// Config
const config = {
  callbackUrl: 'http://localhost:3007', // Your service
  operatorCode: 'H9L1',
  secretKey: 'EZDnpzv9pmui6sWmuukpjJ',
  currency: 'IDR'
};

// Generate signature for CALLBACK APIs (different from operator APIs!)
// Format: md5(operator_code + request_time + action + secret_key)
function generateCallbackSignature(action, requestTime) {
  const payload = `${config.operatorCode}${requestTime}${action}${config.secretKey}`;
  return crypto.createHash('md5').update(payload).digest('hex');
}

// Make POST request to callback endpoint
function makePostRequest(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);

    console.log(`\nRequest: POST ${path}`);
    console.log(`Body:`, JSON.stringify(body, null, 2));

    const options = {
      hostname: 'localhost',
      port: 3007,
      path: path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    };

    const req = http.request(options, (res) => {
      let responseData = '';
      res.on('data', chunk => responseData += chunk);
      res.on('end', () => {
        console.log(`\nStatus: ${res.statusCode}`);
        try {
          const json = JSON.parse(responseData);
          resolve(json);
        } catch (e) {
          resolve(responseData);
        }
      });
    });

    req.on('error', (e) => {
      console.error(`Request failed: ${e.message}`);
      reject(e);
    });

    req.write(data);
    req.end();
  });
}

async function testBalanceCallback() {
  console.log('\n========== TEST: Balance Callback (2.1) ==========');
  const requestTime = Math.floor(Date.now() / 1000); // seconds
  const sign = generateCallbackSignature('getbalance', requestTime);

  const result = await makePostRequest('/v1/api/seamless/balance', {
    batch_requests: [
      {
        member_account: 'test_user_001',
        product_code: 1006
      }
    ],
    operator_code: config.operatorCode,
    currency: config.currency,
    sign,
    request_time: requestTime
  });

  console.log('Response:', JSON.stringify(result, null, 2));
  return result;
}

async function testWithdrawCallback() {
  console.log('\n========== TEST: Withdraw Callback (2.2) ==========');
  const requestTime = Math.floor(Date.now() / 1000);
  const sign = generateCallbackSignature('withdraw', requestTime);

  const wagerCode = 'test_' + Date.now().toString(36);

  const result = await makePostRequest('/v1/api/seamless/withdraw', {
    batch_requests: [
      {
        member_account: 'test_user_001',
        product_code: 1006,
        game_type: 'SLOT',
        transactions: [
          {
            id: Date.now().toString(),
            action: 'bet',
            wager_code: wagerCode,
            wager_status: 'BET',
            round_id: '12345',
            channel_code: 'gscp',
            amount: 10,
            bet_amount: 10,
            valid_bet_amount: 10,
            prize_amount: 0,
            tip_amount: 0,
            settled_at: 0,
            game_code: 'vs20olympgate',
            wager_type: 'NORMAL'
          }
        ]
      }
    ],
    operator_code: config.operatorCode,
    game_type: '',
    currency: config.currency,
    sign,
    request_time: requestTime
  });

  console.log('Response:', JSON.stringify(result, null, 2));
  return { result, wagerCode };
}

async function testDepositCallback(wagerCode) {
  console.log('\n========== TEST: Deposit Callback (2.3) ==========');
  const requestTime = Math.floor(Date.now() / 1000);
  const sign = generateCallbackSignature('deposit', requestTime);

  const result = await makePostRequest('/v1/api/seamless/deposit', {
    batch_requests: [
      {
        member_account: 'test_user_001',
        product_code: 1006,
        game_type: 'SLOT',
        transactions: [
          {
            id: Date.now().toString(),
            action: 'settled',
            wager_code: wagerCode,
            wager_status: 'SETTLED',
            amount: 25, // winnings
            bet_amount: 10,
            valid_bet_amount: 10,
            prize_amount: 25,
            tip_amount: 0,
            settled_at: Date.now(),
            game_code: 'vs20olympgate',
            round_id: '12345',
            channel_code: 'gscp',
            wager_type: 'NORMAL'
          }
        ]
      }
    ],
    operator_code: config.operatorCode,
    currency: config.currency,
    sign,
    request_time: requestTime
  });

  console.log('Response:', JSON.stringify(result, null, 2));
  return result;
}

async function testPushBetDataCallback() {
  console.log('\n========== TEST: Push Bet Data Callback (2.4) ==========');
  const requestTime = Math.floor(Date.now() / 1000);
  const sign = generateCallbackSignature('pushbetdata', requestTime);

  const result = await makePostRequest('/v1/api/seamless/pushbetdata', {
    operator_code: config.operatorCode,
    wagers: [
      {
        member_account: 'test_user_001',
        bet_amount: '100',
        valid_bet_amount: '100',
        prize_amount: '150',
        tip_amount: '0',
        wager_type: 'NORMAL',
        wager_code: 'push_' + Date.now().toString(36),
        wager_status: 'SETTLED',
        round_id: '67890',
        channel_code: 'gscp',
        game_type: 'SLOT',
        settled_at: Date.now(),
        created_at: Date.now() - 60000,
        payload: {},
        product_code: '1006',
        game_code: 'vs20olympgate',
        currency: config.currency
      }
    ],
    sign,
    request_time: requestTime
  });

  console.log('Response:', JSON.stringify(result, null, 2));
  return result;
}

// Run tests
async function runCallbackTests() {
  console.log('GSC Callback API Test Suite');
  console.log('===========================');
  console.log(`Callback URL: ${config.callbackUrl}`);
  console.log(`Operator: ${config.operatorCode}`);
  console.log('\nMake sure your aggregator-integration service is running on port 3007!\n');

  try {
    // Test balance
    await testBalanceCallback();

    // Test withdraw (bet) then deposit (settle)
    const { wagerCode } = await testWithdrawCallback();
    await testDepositCallback(wagerCode);

    // Test push bet data
    await testPushBetDataCallback();

    console.log('\n========== ALL CALLBACK TESTS COMPLETE ==========');
  } catch (error) {
    console.error('\nError:', error.message);
    console.log('\nIs your service running? Try: npm run start:dev');
  }
}

runCallbackTests();
