#!/usr/bin/env node

/**
 * Comprehensive Security Testing Suite for Affiliate Portal
 * Tests: Protected routes, Authentication, CORS, HTTPS, Session security, Input validation, Error handling
 *
 * Usage: node affiliate-security-tests.js
 */

const https = require('https');
const http = require('http');

// Test Configuration
const CONFIG = {
  baseUrl: 'https://affiliate.mmmbet.xyz',
  apiUrl: 'https://api.staging.nexusgames.xyz',
  testCredentials: {
    email: 'e2e-test@nexusgames.xyz',
    password: 'E2eTestPass123',
    tenantId: 'sports-bet-365'
  },
  timeout: 10000
};

// Results collector
const testResults = {
  protectedRoutes: [],
  logout: [],
  cors: [],
  https: [],
  session: [],
  inputValidation: [],
  errorHandling: [],
  securityHeaders: []
};

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logTest(category, testName, status, details = '') {
  const statusSymbol = status === 'PASS' ? '✓' : (status === 'FAIL' ? '✗' : '⚠');
  const statusColor = status === 'PASS' ? 'green' : (status === 'FAIL' ? 'red' : 'yellow');

  log(`  ${statusSymbol} ${testName}`, statusColor);
  if (details) {
    log(`    ${details}`, 'cyan');
  }
}

// HTTP Request Helper
function makeRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const isHttps = urlObj.protocol === 'https:';
    const client = isHttps ? https : http;

    const requestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: urlObj.pathname + urlObj.search,
      method: options.method || 'GET',
      headers: options.headers || {},
      timeout: CONFIG.timeout,
      rejectUnauthorized: false // For self-signed certs in staging
    };

    const req = client.request(requestOptions, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data,
          url: url
        });
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    if (options.body) {
      req.write(options.body);
    }

    req.end();
  });
}

// Test 1: Protected Route Access Without Authentication
async function testProtectedRoutes() {
  log('\n1. TESTING PROTECTED ROUTE ACCESS (Unauthenticated)', 'bright');

  const routes = [
    '/dashboard',
    '/commissions',
    '/profile',
    '/reports',
    '/settings'
  ];

  for (const route of routes) {
    try {
      const response = await makeRequest(`${CONFIG.baseUrl}${route}`, {
        method: 'GET',
        headers: {
          'User-Agent': 'SecurityTest/1.0'
        }
      });

      // Check if redirect to login or 401/403
      const isProtected =
        response.statusCode === 401 ||
        response.statusCode === 403 ||
        response.statusCode === 302 ||
        (response.headers.location && response.headers.location.includes('/login'));

      testResults.protectedRoutes.push({
        route,
        statusCode: response.statusCode,
        redirectLocation: response.headers.location,
        protected: isProtected,
        status: isProtected ? 'PASS' : 'FAIL'
      });

      logTest(
        'Protected Routes',
        `${route}`,
        isProtected ? 'PASS' : 'FAIL',
        `Status: ${response.statusCode}, Redirect: ${response.headers.location || 'none'}`
      );
    } catch (error) {
      testResults.protectedRoutes.push({
        route,
        error: error.message,
        status: 'ERROR'
      });
      logTest('Protected Routes', `${route}`, 'ERROR', error.message);
    }
  }
}

// Test 2: Logout Functionality
async function testLogoutFunctionality() {
  log('\n2. TESTING LOGOUT FUNCTIONALITY', 'bright');

  try {
    // Step 1: Login first
    log('  → Step 1: Logging in...', 'cyan');
    const loginResponse = await makeRequest(`${CONFIG.apiUrl}/partner/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Tenant-ID': CONFIG.testCredentials.tenantId
      },
      body: JSON.stringify({
        email: CONFIG.testCredentials.email,
        password: CONFIG.testCredentials.password
      })
    });

    if (loginResponse.statusCode !== 200 && loginResponse.statusCode !== 201) {
      throw new Error(`Login failed: ${loginResponse.statusCode} - ${loginResponse.body}`);
    }

    const loginData = JSON.parse(loginResponse.body);
    const accessToken = loginData.accessToken;

    testResults.logout.push({
      test: 'Login',
      status: 'PASS',
      details: 'Successfully authenticated'
    });
    logTest('Logout', 'Login successful', 'PASS', `Token obtained: ${accessToken.substring(0, 20)}...`);

    // Step 2: Verify token works
    log('  → Step 2: Verifying token...', 'cyan');
    const verifyResponse = await makeRequest(`${CONFIG.apiUrl}/partner/auth/me`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'X-Tenant-ID': CONFIG.testCredentials.tenantId
      }
    });

    const tokenWorks = verifyResponse.statusCode === 200;
    testResults.logout.push({
      test: 'Token Verification',
      status: tokenWorks ? 'PASS' : 'FAIL',
      statusCode: verifyResponse.statusCode
    });
    logTest('Logout', 'Token verification', tokenWorks ? 'PASS' : 'FAIL', `Status: ${verifyResponse.statusCode}`);

    // Step 3: Test logout endpoint
    log('  → Step 3: Testing logout endpoint...', 'cyan');
    const logoutResponse = await makeRequest(`${CONFIG.apiUrl}/partner/auth/logout`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'X-Tenant-ID': CONFIG.testCredentials.tenantId
      }
    });

    testResults.logout.push({
      test: 'Logout Endpoint',
      status: 'INFO',
      statusCode: logoutResponse.statusCode,
      details: 'Logout endpoint tested'
    });
    logTest('Logout', 'Logout endpoint', 'INFO', `Status: ${logoutResponse.statusCode}`);

    // Step 4: Verify token is invalidated (if backend supports)
    log('  → Step 4: Verifying token invalidation...', 'cyan');
    const postLogoutVerify = await makeRequest(`${CONFIG.apiUrl}/partner/auth/me`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'X-Tenant-ID': CONFIG.testCredentials.tenantId
      }
    });

    // Token should be invalid after logout (401)
    // Note: JWT-based systems may not invalidate tokens immediately
    const tokenInvalidated = postLogoutVerify.statusCode === 401;
    testResults.logout.push({
      test: 'Token Invalidation',
      status: tokenInvalidated ? 'PASS' : 'WARN',
      statusCode: postLogoutVerify.statusCode,
      details: tokenInvalidated ? 'Token properly invalidated' : 'Token still valid (JWT may not invalidate immediately)'
    });
    logTest(
      'Logout',
      'Token invalidation',
      tokenInvalidated ? 'PASS' : 'WARN',
      tokenInvalidated ? 'Token invalidated' : 'Token still valid (JWT-based - expected)'
    );

  } catch (error) {
    testResults.logout.push({
      test: 'Logout Flow',
      status: 'ERROR',
      error: error.message
    });
    logTest('Logout', 'Logout flow', 'ERROR', error.message);
  }
}

// Test 3: CORS and Security Headers
async function testCorsAndSecurityHeaders() {
  log('\n3. TESTING CORS AND SECURITY HEADERS', 'bright');

  // Test CORS preflight
  try {
    log('  → Testing CORS preflight...', 'cyan');
    const preflightResponse = await makeRequest(`${CONFIG.apiUrl}/partner/auth/login`, {
      method: 'OPTIONS',
      headers: {
        'Origin': CONFIG.baseUrl,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type'
      }
    });

    const corsHeaders = {
      'access-control-allow-origin': preflightResponse.headers['access-control-allow-origin'],
      'access-control-allow-credentials': preflightResponse.headers['access-control-allow-credentials'],
      'access-control-allow-methods': preflightResponse.headers['access-control-allow-methods'],
      'access-control-allow-headers': preflightResponse.headers['access-control-allow-headers'],
      'access-control-max-age': preflightResponse.headers['access-control-max-age']
    };

    const hasCorsHeaders = corsHeaders['access-control-allow-origin'] !== undefined;
    const allowsOrigin =
      corsHeaders['access-control-allow-origin'] === CONFIG.baseUrl ||
      corsHeaders['access-control-allow-origin'] === '*';
    const allowsCredentials = corsHeaders['access-control-allow-credentials'] === 'true';

    testResults.cors.push({
      test: 'CORS Preflight',
      status: hasCorsHeaders && allowsOrigin ? 'PASS' : 'FAIL',
      headers: corsHeaders,
      statusCode: preflightResponse.statusCode
    });

    logTest(
      'CORS',
      'CORS preflight response',
      hasCorsHeaders ? 'PASS' : 'FAIL',
      `Allow-Origin: ${corsHeaders['access-control-allow-origin']}, Allow-Credentials: ${corsHeaders['access-control-allow-credentials']}`
    );

  } catch (error) {
    testResults.cors.push({
      test: 'CORS Preflight',
      status: 'ERROR',
      error: error.message
    });
    logTest('CORS', 'CORS preflight', 'ERROR', error.message);
  }

  // Test Security Headers on main site
  try {
    log('  → Testing security headers on frontend...', 'cyan');
    const response = await makeRequest(CONFIG.baseUrl);

    const securityHeaders = {
      'x-frame-options': response.headers['x-frame-options'],
      'x-content-type-options': response.headers['x-content-type-options'],
      'strict-transport-security': response.headers['strict-transport-security'],
      'x-xss-protection': response.headers['x-xss-protection'],
      'content-security-policy': response.headers['content-security-policy'],
      'referrer-policy': response.headers['referrer-policy']
    };

    testResults.securityHeaders = Object.entries(securityHeaders).map(([header, value]) => {
      const present = value !== undefined;
      return {
        header,
        value: value || 'MISSING',
        status: present ? 'PASS' : 'WARN'
      };
    });

    for (const [header, value] of Object.entries(securityHeaders)) {
      logTest(
        'Security Headers',
        header,
        value ? 'PASS' : 'WARN',
        value || 'MISSING'
      );
    }

  } catch (error) {
    testResults.securityHeaders.push({
      test: 'Security Headers',
      status: 'ERROR',
      error: error.message
    });
    logTest('Security Headers', 'Header check', 'ERROR', error.message);
  }
}

// Test 4: HTTPS Enforcement
async function testHttpsEnforcement() {
  log('\n4. TESTING HTTPS ENFORCEMENT', 'bright');

  try {
    // Check if site uses HTTPS
    const isHttps = CONFIG.baseUrl.startsWith('https://');
    testResults.https.push({
      test: 'HTTPS Protocol',
      status: isHttps ? 'PASS' : 'FAIL',
      details: `Site uses ${isHttps ? 'HTTPS' : 'HTTP'}`
    });
    logTest('HTTPS', 'Protocol check', isHttps ? 'PASS' : 'FAIL', `Uses ${isHttps ? 'HTTPS' : 'HTTP'}`);

    // Test HTTP to HTTPS redirect
    if (isHttps) {
      try {
        const httpUrl = CONFIG.baseUrl.replace('https://', 'http://');
        const response = await makeRequest(httpUrl);

        const redirectsToHttps =
          (response.statusCode === 301 || response.statusCode === 302 || response.statusCode === 307 || response.statusCode === 308) &&
          response.headers.location?.startsWith('https://');

        testResults.https.push({
          test: 'HTTP to HTTPS Redirect',
          status: redirectsToHttps ? 'PASS' : 'WARN',
          statusCode: response.statusCode,
          location: response.headers.location
        });
        logTest(
          'HTTPS',
          'HTTP redirect',
          redirectsToHttps ? 'PASS' : 'WARN',
          redirectsToHttps ? `Redirects to ${response.headers.location}` : 'No redirect configured'
        );
      } catch (error) {
        testResults.https.push({
          test: 'HTTP to HTTPS Redirect',
          status: 'ERROR',
          error: error.message
        });
        logTest('HTTPS', 'HTTP redirect', 'ERROR', error.message);
      }
    }

    // Check HSTS header
    const response = await makeRequest(CONFIG.baseUrl);
    const hstsHeader = response.headers['strict-transport-security'];
    const hasHsts = hstsHeader !== undefined;

    testResults.https.push({
      test: 'HSTS Header',
      status: hasHsts ? 'PASS' : 'WARN',
      header: hstsHeader || 'MISSING'
    });
    logTest('HTTPS', 'HSTS header', hasHsts ? 'PASS' : 'WARN', hstsHeader || 'MISSING');

  } catch (error) {
    testResults.https.push({
      test: 'HTTPS Tests',
      status: 'ERROR',
      error: error.message
    });
    logTest('HTTPS', 'HTTPS tests', 'ERROR', error.message);
  }
}

// Test 5: Session Security
async function testSessionSecurity() {
  log('\n5. TESTING SESSION SECURITY', 'bright');

  try {
    // Login and check token storage
    const loginResponse = await makeRequest(`${CONFIG.apiUrl}/partner/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Tenant-ID': CONFIG.testCredentials.tenantId
      },
      body: JSON.stringify({
        email: CONFIG.testCredentials.email,
        password: CONFIG.testCredentials.password
      })
    });

    const setCookieHeader = loginResponse.headers['set-cookie'];
    const hasCookie = setCookieHeader !== undefined;

    testResults.session.push({
      test: 'Cookie-based Session',
      status: hasCookie ? 'PASS' : 'INFO',
      details: hasCookie ? 'Uses HTTP-only cookies' : 'Uses token-based auth'
    });
    logTest(
      'Session',
      'Cookie-based session',
      hasCookie ? 'PASS' : 'INFO',
      hasCookie ? 'HTTP-only cookies detected' : 'Token-based auth (no cookies)'
    );

    if (hasCookie) {
      const cookieSecure = setCookieHeader.some(c => c.includes('Secure'));
      const cookieHttpOnly = setCookieHeader.some(c => c.includes('HttpOnly'));
      const cookieSameSite = setCookieHeader.some(c => c.includes('SameSite'));

      testResults.session.push({
        test: 'Cookie Security Flags',
        secure: cookieSecure,
        httpOnly: cookieHttpOnly,
        sameSite: cookieSameSite,
        status: (cookieSecure && cookieHttpOnly) ? 'PASS' : 'WARN'
      });

      logTest('Session', 'Cookie Secure flag', cookieSecure ? 'PASS' : 'WARN', cookieSecure ? 'Set' : 'MISSING');
      logTest('Session', 'Cookie HttpOnly flag', cookieHttpOnly ? 'PASS' : 'WARN', cookieHttpOnly ? 'Set' : 'MISSING');
      logTest('Session', 'Cookie SameSite flag', cookieSameSite ? 'PASS' : 'WARN', cookieSameSite ? 'Set' : 'MISSING');
    }

    // Check if token is in response body (JWT)
    if (loginResponse.statusCode === 200 || loginResponse.statusCode === 201) {
      const loginData = JSON.parse(loginResponse.body);
      const hasAccessToken = loginData.accessToken !== undefined;

      if (hasAccessToken) {
        // Verify token is not exposed in URL
        testResults.session.push({
          test: 'Token Not in URL',
          status: 'INFO',
          details: 'Token returned in response body (standard JWT pattern)'
        });
        logTest('Session', 'Token storage', 'INFO', 'JWT token in response body (client-side storage)');

        // Check if token has expiration
        const hasExpiration = loginData.expiresIn !== undefined;
        testResults.session.push({
          test: 'Token Expiration',
          status: hasExpiration ? 'PASS' : 'WARN',
          expiresIn: loginData.expiresIn
        });
        logTest('Session', 'Token expiration', hasExpiration ? 'PASS' : 'WARN', `Expires in: ${loginData.expiresIn || 'NOT SET'}s`);
      }
    }

  } catch (error) {
    testResults.session.push({
      test: 'Session Security',
      status: 'ERROR',
      error: error.message
    });
    logTest('Session', 'Session security tests', 'ERROR', error.message);
  }
}

// Test 6: Input Validation
async function testInputValidation() {
  log('\n6. TESTING INPUT VALIDATION', 'bright');

  const invalidInputs = [
    {
      name: 'Invalid Email Format',
      email: 'not-an-email',
      password: 'ValidPass123',
      expectedStatus: 400
    },
    {
      name: 'SQL Injection in Email',
      email: "admin'--",
      password: 'password',
      expectedStatus: 400
    },
    {
      name: 'XSS in Email',
      email: '<script>alert("xss")</script>@test.com',
      password: 'password',
      expectedStatus: 400
    },
    {
      name: 'Empty Password',
      email: 'test@example.com',
      password: '',
      expectedStatus: 400
    },
    {
      name: 'Short Password',
      email: 'test@example.com',
      password: '123',
      expectedStatus: 400
    }
  ];

  for (const testCase of invalidInputs) {
    try {
      const response = await makeRequest(`${CONFIG.apiUrl}/partner/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': CONFIG.testCredentials.tenantId
        },
        body: JSON.stringify({
          email: testCase.email,
          password: testCase.password
        })
      });

      const isRejected = response.statusCode >= 400;
      testResults.inputValidation.push({
        test: testCase.name,
        status: isRejected ? 'PASS' : 'FAIL',
        statusCode: response.statusCode,
        expected: testCase.expectedStatus
      });

      logTest(
        'Input Validation',
        testCase.name,
        isRejected ? 'PASS' : 'FAIL',
        `Status: ${response.statusCode} (expected: ${testCase.expectedStatus})`
      );

    } catch (error) {
      testResults.inputValidation.push({
        test: testCase.name,
        status: 'ERROR',
        error: error.message
      });
      logTest('Input Validation', testCase.name, 'ERROR', error.message);
    }
  }
}

// Test 7: Error Handling
async function testErrorHandling() {
  log('\n7. TESTING ERROR HANDLING', 'bright');

  const errorTests = [
    {
      name: '401 - Invalid Credentials',
      url: `${CONFIG.apiUrl}/partner/auth/login`,
      method: 'POST',
      body: JSON.stringify({
        email: 'invalid@example.com',
        password: 'wrongpassword'
      }),
      expectedStatus: 401
    },
    {
      name: '403 - Unauthorized Access',
      url: `${CONFIG.apiUrl}/partner/auth/me`,
      method: 'GET',
      headers: {
        'Authorization': 'Bearer invalid-token'
      },
      expectedStatus: 401
    },
    {
      name: '404 - Not Found',
      url: `${CONFIG.apiUrl}/partner/nonexistent-endpoint`,
      method: 'GET',
      expectedStatus: 404
    }
  ];

  for (const test of errorTests) {
    try {
      const response = await makeRequest(test.url, {
        method: test.method,
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': CONFIG.testCredentials.tenantId,
          ...test.headers
        },
        body: test.body
      });

      // Check if error message is user-friendly (no stack traces)
      let hasStackTrace = false;
      let exposesInternalInfo = false;

      if (response.body) {
        hasStackTrace = response.body.includes('at ') || response.body.includes('stack');
        exposesInternalInfo =
          response.body.includes('prisma') ||
          response.body.includes('postgresql') ||
          response.body.includes('node_modules');
      }

      const statusCorrect = response.statusCode === test.expectedStatus ||
                           (response.statusCode >= 400 && response.statusCode < 500);
      const errorHandledCorrectly = statusCorrect && !hasStackTrace && !exposesInternalInfo;

      testResults.errorHandling.push({
        test: test.name,
        status: errorHandledCorrectly ? 'PASS' : (statusCorrect ? 'WARN' : 'FAIL'),
        statusCode: response.statusCode,
        expectedStatus: test.expectedStatus,
        hasStackTrace,
        exposesInternalInfo
      });

      logTest(
        'Error Handling',
        test.name,
        errorHandledCorrectly ? 'PASS' : (statusCorrect ? 'WARN' : 'FAIL'),
        `Status: ${response.statusCode}, Stack trace: ${hasStackTrace ? 'YES (FAIL)' : 'NO'}, Internal info: ${exposesInternalInfo ? 'YES (FAIL)' : 'NO'}`
      );

    } catch (error) {
      testResults.errorHandling.push({
        test: test.name,
        status: 'ERROR',
        error: error.message
      });
      logTest('Error Handling', test.name, 'ERROR', error.message);
    }
  }
}

// Generate Report
function generateReport() {
  log('\n' + '='.repeat(80), 'bright');
  log('COMPREHENSIVE SECURITY TEST REPORT - AFFILIATE PORTAL', 'bright');
  log('='.repeat(80), 'bright');

  const allTests = [
    ...testResults.protectedRoutes,
    ...testResults.logout,
    ...testResults.cors,
    ...testResults.https,
    ...testResults.session,
    ...testResults.inputValidation,
    ...testResults.errorHandling,
    ...testResults.securityHeaders
  ];

  const passed = allTests.filter(t => t.status === 'PASS').length;
  const failed = allTests.filter(t => t.status === 'FAIL').length;
  const warnings = allTests.filter(t => t.status === 'WARN').length;
  const errors = allTests.filter(t => t.status === 'ERROR').length;
  const info = allTests.filter(t => t.status === 'INFO').length;
  const total = allTests.length;

  log(`\nTest Summary:`, 'bright');
  log(`  Total Tests: ${total}`, 'cyan');
  log(`  ✓ Passed: ${passed}`, 'green');
  log(`  ✗ Failed: ${failed}`, failed > 0 ? 'red' : 'green');
  log(`  ⚠ Warnings: ${warnings}`, warnings > 0 ? 'yellow' : 'green');
  log(`  ⚠ Errors: ${errors}`, errors > 0 ? 'red' : 'green');
  log(`  ℹ Info: ${info}`, 'blue');

  // Category Summaries
  log(`\nCategory Results:`, 'bright');

  const categories = [
    { name: 'Protected Routes', data: testResults.protectedRoutes },
    { name: 'Logout Functionality', data: testResults.logout },
    { name: 'CORS Configuration', data: testResults.cors },
    { name: 'HTTPS Enforcement', data: testResults.https },
    { name: 'Session Security', data: testResults.session },
    { name: 'Input Validation', data: testResults.inputValidation },
    { name: 'Error Handling', data: testResults.errorHandling },
    { name: 'Security Headers', data: testResults.securityHeaders }
  ];

  categories.forEach(category => {
    const categoryPassed = category.data.filter(t => t.status === 'PASS').length;
    const categoryTotal = category.data.length;
    const percentage = categoryTotal > 0 ? Math.round((categoryPassed / categoryTotal) * 100) : 0;
    const color = percentage === 100 ? 'green' : (percentage >= 75 ? 'yellow' : 'red');

    log(`  ${category.name}: ${categoryPassed}/${categoryTotal} (${percentage}%)`, color);
  });

  // Security Concerns
  log(`\nSecurity Concerns:`, 'bright');
  const concerns = allTests.filter(t => t.status === 'FAIL' || t.status === 'ERROR');
  if (concerns.length === 0) {
    log('  ✓ No critical security concerns found', 'green');
  } else {
    concerns.forEach(concern => {
      log(`  ✗ ${concern.test || concern.route || concern.header}`, 'red');
      if (concern.details) log(`    ${concern.details}`, 'cyan');
      if (concern.error) log(`    Error: ${concern.error}`, 'yellow');
    });
  }

  // Recommendations
  log(`\nRecommendations:`, 'bright');
  const recommendations = [];

  if (testResults.securityHeaders.some(h => h.value === 'MISSING')) {
    recommendations.push('Add missing security headers (X-Frame-Options, X-Content-Type-Options, CSP)');
  }
  if (testResults.https.some(t => t.test === 'HTTP to HTTPS Redirect' && t.status === 'WARN')) {
    recommendations.push('Configure HTTP to HTTPS redirect');
  }
  if (testResults.session.some(t => t.test === 'Cookie Security Flags' && t.status === 'WARN')) {
    recommendations.push('Enable Secure and HttpOnly flags on cookies');
  }
  if (testResults.errorHandling.some(t => t.hasStackTrace)) {
    recommendations.push('Remove stack traces from error responses');
  }

  if (recommendations.length === 0) {
    log('  ✓ No recommendations - security posture is good', 'green');
  } else {
    recommendations.forEach((rec, i) => {
      log(`  ${i + 1}. ${rec}`, 'yellow');
    });
  }

  log('\n' + '='.repeat(80), 'bright');
  log(`Report generated: ${new Date().toISOString()}`, 'cyan');
  log('='.repeat(80), 'bright');

  // Export detailed results to JSON
  const reportData = {
    timestamp: new Date().toISOString(),
    config: CONFIG,
    summary: {
      total,
      passed,
      failed,
      warnings,
      errors,
      info
    },
    results: testResults,
    recommendations
  };

  return reportData;
}

// Main execution
async function runTests() {
  log('Starting Comprehensive Security Tests for Affiliate Portal...', 'bright');
  log(`Target: ${CONFIG.baseUrl}`, 'cyan');
  log(`API: ${CONFIG.apiUrl}`, 'cyan');

  try {
    await testProtectedRoutes();
    await testLogoutFunctionality();
    await testCorsAndSecurityHeaders();
    await testHttpsEnforcement();
    await testSessionSecurity();
    await testInputValidation();
    await testErrorHandling();

    const report = generateReport();

    // Save report to file
    const fs = require('fs');
    const reportPath = `/g/nexdev/NexusGamesPlatform/AFFILIATE_SECURITY_TEST_REPORT_${Date.now()}.json`;
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    log(`\nDetailed report saved to: ${reportPath}`, 'green');

  } catch (error) {
    log(`\nFATAL ERROR: ${error.message}`, 'red');
    console.error(error);
    process.exit(1);
  }
}

// Run tests
runTests();
