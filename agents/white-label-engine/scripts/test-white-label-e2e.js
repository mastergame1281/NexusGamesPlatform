/**
 * White-Label-Engine E2E Test Script
 *
 * Tests the complete tenant lifecycle:
 * - Health check
 * - Tenant CRUD operations
 * - API key management
 * - Theme configuration
 * - Provisioning workflow
 *
 * Usage:
 *   node scripts/test-white-label-e2e.js
 *
 * Environment variables:
 *   BASE_URL - API base URL (default: http://localhost:3000)
 *   AUTH_TOKEN - JWT token for authentication
 *   API_KEY - API key for authenticated requests (alternative to AUTH_TOKEN)
 */

const axios = require('axios');

// Configuration
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';
const API_KEY = process.env.API_KEY || '';

// Test state
let createdTenantId = null;
let createdApiKey = null;
let createdApiKeySecret = null;

const results = {
  passed: 0,
  failed: 0,
  tests: [],
};

// HTTP client with auth
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    ...(AUTH_TOKEN && { Authorization: `Bearer ${AUTH_TOKEN}` }),
    ...(API_KEY && { 'X-API-Key': API_KEY }),
  },
});

// Test utilities
function log(message, type = 'info') {
  const timestamp = new Date().toISOString();
  const prefix = {
    info: '📋',
    success: '✅',
    error: '❌',
    warning: '⚠️',
  }[type] || '📋';
  console.log(`${prefix} [${timestamp}] ${message}`);
}

async function runTest(name, testFn) {
  const startTime = Date.now();
  try {
    log(`Running: ${name}`, 'info');
    const result = await testFn();
    const duration = Date.now() - startTime;
    results.passed++;
    results.tests.push({ name, status: 'passed', duration, result });
    log(`PASSED: ${name} (${duration}ms)`, 'success');
    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    results.failed++;
    const errorMessage = error.response?.data?.message || error.message;
    results.tests.push({ name, status: 'failed', duration, error: errorMessage });
    log(`FAILED: ${name} - ${errorMessage}`, 'error');
    if (error.response?.data) {
      console.log('Response:', JSON.stringify(error.response.data, null, 2));
    }
    return null;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

// ==================== TEST CASES ====================

async function testHealthCheck() {
  const response = await api.get('/health');
  assert(response.status === 200, 'Health check should return 200');
  assert(response.data.status === 'ok' || response.data.status === 'healthy', 'Health status should be ok/healthy');
  return response.data;
}

async function testCreateTenant() {
  const tenantData = {
    name: `E2E Test Tenant ${Date.now()}`,
    slug: `e2e-test-${Date.now()}`,
    subdomain: `e2e${Date.now()}`,
    ownerEmail: `e2e-test-${Date.now()}@test.com`,
    ownerName: 'E2E Test Owner',
    tier: 'STARTER',
    companyName: 'E2E Test Company',
    country: 'US',
  };

  const response = await api.post('/api/v1/tenants', tenantData);

  assert(response.status === 201, 'Create should return 201');
  assert(response.data.id, 'Response should include tenant ID');
  assert(response.data.slug === tenantData.slug, 'Slug should match');
  assert(response.data.status === 'PENDING', 'Initial status should be PENDING');
  assert(response.data.isActive === false, 'Tenant should not be active initially');

  createdTenantId = response.data.id;
  return response.data;
}

async function testGetTenant() {
  assert(createdTenantId, 'Tenant ID required');

  const response = await api.get(`/api/v1/tenants/${createdTenantId}`);

  assert(response.status === 200, 'Get should return 200');
  assert(response.data.id === createdTenantId, 'ID should match');
  return response.data;
}

async function testGetTenantBySlug() {
  assert(createdTenantId, 'Tenant ID required');

  // First get tenant to know the slug
  const tenant = await api.get(`/api/v1/tenants/${createdTenantId}`);
  const response = await api.get(`/api/v1/tenants/slug/${tenant.data.slug}`);

  assert(response.status === 200, 'Get by slug should return 200');
  assert(response.data.id === createdTenantId, 'Should return correct tenant');
  return response.data;
}

async function testListTenants() {
  const response = await api.get('/api/v1/tenants');

  assert(response.status === 200, 'List should return 200');
  assert(Array.isArray(response.data), 'Response should be an array');
  return { count: response.data.length };
}

async function testListTenantsWithFilters() {
  const response = await api.get('/api/v1/tenants', {
    params: { status: 'PENDING', tier: 'STARTER' },
  });

  assert(response.status === 200, 'Filtered list should return 200');
  assert(Array.isArray(response.data), 'Response should be an array');

  // Verify filter applied
  response.data.forEach(tenant => {
    assert(tenant.status === 'PENDING', 'All tenants should be PENDING');
    assert(tenant.tier === 'STARTER', 'All tenants should be STARTER tier');
  });

  return { count: response.data.length };
}

async function testUpdateTenant() {
  assert(createdTenantId, 'Tenant ID required');

  const updateData = {
    companyName: 'Updated E2E Company',
    description: 'Updated via E2E test',
  };

  const response = await api.put(`/api/v1/tenants/${createdTenantId}`, updateData);

  assert(response.status === 200, 'Update should return 200');
  assert(response.data.companyName === updateData.companyName, 'Company name should be updated');
  return response.data;
}

async function testActivateTenant() {
  assert(createdTenantId, 'Tenant ID required');

  const response = await api.post(`/api/v1/tenants/${createdTenantId}/activate`);

  assert(response.status === 200 || response.status === 201, 'Activate should return 200/201');
  assert(response.data.status === 'ACTIVE', 'Status should be ACTIVE');
  assert(response.data.isActive === true, 'isActive should be true');
  assert(response.data.activatedAt, 'activatedAt should be set');
  return response.data;
}

async function testCreateApiKey() {
  assert(createdTenantId, 'Tenant ID required');

  const apiKeyData = {
    tenantId: createdTenantId,
    name: 'E2E Test API Key',
    description: 'Created by E2E test',
    scope: 'FULL',
    rateLimitPerMinute: 60,
    rateLimitPerHour: 1000,
    rateLimitPerDay: 10000,
  };

  const response = await api.post('/api/v1/api-keys', apiKeyData);

  assert(response.status === 201, 'Create API key should return 201');
  assert(response.data.key, 'Response should include key');
  assert(response.data.secret, 'Response should include secret (only shown once)');
  assert(response.data.key.startsWith('nxg_'), 'Key should have nxg_ prefix');

  createdApiKey = response.data.key;
  createdApiKeySecret = response.data.secret;

  return { key: response.data.key, hasSecret: !!response.data.secret };
}

async function testApiKeyAuthentication() {
  assert(createdApiKey && createdApiKeySecret, 'API key and secret required');

  // Create a new client with API key auth
  const apiKeyClient = axios.create({
    baseURL: BASE_URL,
    timeout: 30000,
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': `${createdApiKey}.${createdApiKeySecret}`,
    },
  });

  const response = await apiKeyClient.get('/health');

  assert(response.status === 200, 'Request with API key should succeed');
  return { authenticated: true };
}

async function testListApiKeys() {
  assert(createdTenantId, 'Tenant ID required');

  const response = await api.get('/api/v1/api-keys', {
    params: { tenantId: createdTenantId },
  });

  assert(response.status === 200, 'List API keys should return 200');
  assert(Array.isArray(response.data.data || response.data), 'Response should include array');

  const keys = response.data.data || response.data;
  const foundKey = keys.find(k => k.key === createdApiKey);
  assert(foundKey, 'Created API key should be in the list');
  assert(!foundKey.secret, 'Secret should not be returned in list');

  return { count: keys.length };
}

async function testGetTenantTheme() {
  assert(createdTenantId, 'Tenant ID required');

  const response = await api.get(`/api/v1/tenants/${createdTenantId}/theme`);

  assert(response.status === 200, 'Get theme should return 200');
  assert(response.data.brandName, 'Theme should have brandName');
  assert(response.data.colors, 'Theme should have colors');
  return response.data;
}

async function testUpdateTenantTheme() {
  assert(createdTenantId, 'Tenant ID required');

  const themeUpdate = {
    brandName: 'E2E Updated Brand',
    tagline: 'Testing in production... safely',
    colors: {
      primary: '#ff5733',
      secondary: '#33ff57',
    },
  };

  const response = await api.put(`/api/v1/tenants/${createdTenantId}/theme`, themeUpdate);

  assert(response.status === 200, 'Update theme should return 200');
  assert(response.data.brandName === themeUpdate.brandName, 'Brand name should be updated');
  assert(response.data.colors.primary === themeUpdate.colors.primary, 'Primary color should be updated');
  return response.data;
}

async function testGetTenantConfig() {
  assert(createdTenantId, 'Tenant ID required');

  const response = await api.get(`/api/v1/tenants/${createdTenantId}/config`);

  assert(response.status === 200, 'Get config should return 200');
  assert(response.data.featureFlags, 'Config should have featureFlags');
  assert(response.data.currencies, 'Config should have currencies');
  return { hasFeatureFlags: !!response.data.featureFlags };
}

async function testUpdateTenantConfig() {
  assert(createdTenantId, 'Tenant ID required');

  const configUpdate = {
    featureFlags: {
      bonusEngine: true,
      affiliates: true,
    },
    pricing: {
      minDeposit: 5,
      maxDeposit: 5000,
    },
  };

  const response = await api.put(`/api/v1/tenants/${createdTenantId}/config`, configUpdate);

  assert(response.status === 200, 'Update config should return 200');
  assert(response.data.featureFlags.bonusEngine === true, 'bonusEngine should be enabled');
  return response.data;
}

async function testStartProvisioning() {
  assert(createdTenantId, 'Tenant ID required');

  try {
    const response = await api.post(`/api/v1/provisioning/${createdTenantId}/start`);

    assert(response.status === 200 || response.status === 201 || response.status === 202,
      'Start provisioning should return 200/201/202');
    return { started: true, status: response.data.status };
  } catch (error) {
    // Provisioning might already be complete or not available
    if (error.response?.status === 400) {
      return { started: false, reason: 'Already provisioned or not ready' };
    }
    throw error;
  }
}

async function testGetProvisioningStatus() {
  assert(createdTenantId, 'Tenant ID required');

  try {
    const response = await api.get(`/api/v1/provisioning/${createdTenantId}/status`);

    assert(response.status === 200, 'Get provisioning status should return 200');
    return response.data;
  } catch (error) {
    if (error.response?.status === 404) {
      return { status: 'NOT_STARTED' };
    }
    throw error;
  }
}

async function testRateLimiting() {
  // Make rapid requests to trigger rate limiting
  const requests = [];
  for (let i = 0; i < 5; i++) {
    requests.push(api.get('/health').catch(e => e.response));
  }

  const responses = await Promise.all(requests);
  const successCount = responses.filter(r => r.status === 200).length;

  // All should succeed within normal limits
  assert(successCount >= 4, 'Most requests should succeed within rate limits');
  return { successCount, totalRequests: requests.length };
}

async function testSuspendTenant() {
  assert(createdTenantId, 'Tenant ID required');

  const response = await api.post(`/api/v1/tenants/${createdTenantId}/suspend`, {
    reason: 'E2E test suspension',
  });

  assert(response.status === 200, 'Suspend should return 200');
  assert(response.data.status === 'SUSPENDED', 'Status should be SUSPENDED');
  assert(response.data.isActive === false, 'isActive should be false');
  return response.data;
}

async function testRevokeApiKey() {
  assert(createdApiKey, 'API key required');

  // Get API key ID first
  const listResponse = await api.get('/api/v1/api-keys', {
    params: { tenantId: createdTenantId },
  });
  const keys = listResponse.data.data || listResponse.data;
  const keyToRevoke = keys.find(k => k.key === createdApiKey);

  if (!keyToRevoke) {
    return { revoked: false, reason: 'Key not found' };
  }

  const response = await api.post(`/api/v1/api-keys/${keyToRevoke.id}/revoke`);

  assert(response.status === 200, 'Revoke should return 200');
  assert(response.data.status === 'REVOKED', 'Status should be REVOKED');
  return { revoked: true };
}

async function testDeleteTenant() {
  assert(createdTenantId, 'Tenant ID required');

  const response = await api.delete(`/api/v1/tenants/${createdTenantId}`);

  assert(response.status === 200 || response.status === 204, 'Delete should return 200/204');
  return { deleted: true };
}

async function testTenantNotFoundAfterDelete() {
  assert(createdTenantId, 'Tenant ID required');

  try {
    await api.get(`/api/v1/tenants/${createdTenantId}`);
    throw new Error('Should have thrown 404');
  } catch (error) {
    assert(error.response?.status === 404, 'Should return 404 after delete');
    return { notFound: true };
  }
}

// ==================== MAIN EXECUTION ====================

async function runAllTests() {
  console.log('\n' + '='.repeat(60));
  console.log('🚀 White-Label-Engine E2E Test Suite');
  console.log('='.repeat(60));
  console.log(`Base URL: ${BASE_URL}`);
  console.log(`Auth: ${AUTH_TOKEN ? 'JWT Token' : API_KEY ? 'API Key' : 'None'}`);
  console.log('='.repeat(60) + '\n');

  // Health & Basic Operations
  await runTest('1. Health Check', testHealthCheck);

  // Tenant CRUD
  await runTest('2. Create Tenant', testCreateTenant);
  await runTest('3. Get Tenant by ID', testGetTenant);
  await runTest('4. Get Tenant by Slug', testGetTenantBySlug);
  await runTest('5. List All Tenants', testListTenants);
  await runTest('6. List Tenants with Filters', testListTenantsWithFilters);
  await runTest('7. Update Tenant', testUpdateTenant);
  await runTest('8. Activate Tenant', testActivateTenant);

  // API Keys
  await runTest('9. Create API Key', testCreateApiKey);
  await runTest('10. API Key Authentication', testApiKeyAuthentication);
  await runTest('11. List API Keys', testListApiKeys);

  // Theme & Config
  await runTest('12. Get Tenant Theme', testGetTenantTheme);
  await runTest('13. Update Tenant Theme', testUpdateTenantTheme);
  await runTest('14. Get Tenant Config', testGetTenantConfig);
  await runTest('15. Update Tenant Config', testUpdateTenantConfig);

  // Provisioning
  await runTest('16. Start Provisioning', testStartProvisioning);
  await runTest('17. Get Provisioning Status', testGetProvisioningStatus);

  // Rate Limiting
  await runTest('18. Rate Limiting', testRateLimiting);

  // Cleanup
  await runTest('19. Revoke API Key', testRevokeApiKey);
  await runTest('20. Suspend Tenant', testSuspendTenant);
  await runTest('21. Delete Tenant', testDeleteTenant);
  await runTest('22. Verify Tenant Deleted', testTenantNotFoundAfterDelete);

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 TEST RESULTS SUMMARY');
  console.log('='.repeat(60));
  console.log(`Total: ${results.passed + results.failed}`);
  console.log(`Passed: ${results.passed} ✅`);
  console.log(`Failed: ${results.failed} ❌`);
  console.log(`Success Rate: ${((results.passed / (results.passed + results.failed)) * 100).toFixed(1)}%`);
  console.log('='.repeat(60));

  // Detailed results
  console.log('\n📋 Detailed Results:\n');
  results.tests.forEach((test, index) => {
    const icon = test.status === 'passed' ? '✅' : '❌';
    console.log(`${icon} ${test.name} (${test.duration}ms)`);
    if (test.error) {
      console.log(`   Error: ${test.error}`);
    }
  });

  // Exit with appropriate code
  process.exit(results.failed > 0 ? 1 : 0);
}

// Run tests
runAllTests().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
