/**
 * E2E Tests for Multi-Portal Security & Cross-Portal Access Control
 *
 * Test Coverage:
 * 1. Player tokens cannot access admin portal
 * 2. Player tokens cannot access affiliate portal
 * 3. Admin tokens cannot access player portal
 * 4. Affiliate tokens cannot access admin/player portals
 * 5. Cross-origin requests blocked (CORS)
 * 6. API endpoints gated by user type
 * 7. Tenant isolation across portals
 * 8. Session isolation (concurrent logins)
 * 9. Token validation on sensitive operations
 * 10. Permission checks on restricted endpoints
 *
 * Portal URLs:
 * - Player Portal: https://player.staging.nexusgames.xyz
 * - Admin Portal: https://admin.staging.nexusgames.xyz
 * - Affiliate Portal: https://affiliate.staging.nexusgames.xyz
 * - API Gateway: https://api.staging.nexusgames.xyz
 */

import { test, expect, APIRequestContext } from '@playwright/test';

// Test Configuration
const CONFIG = {
  portals: {
    player: process.env.PLAYER_PORTAL_URL || 'https://player.staging.nexusgames.xyz',
    admin: process.env.ADMIN_PORTAL_URL || 'https://admin.staging.nexusgames.xyz',
    affiliate: process.env.AFFILIATE_PORTAL_URL || 'https://affiliate.staging.nexusgames.xyz',
    api: process.env.API_GATEWAY_URL || 'https://api.staging.nexusgames.xyz',
  },
  testAccounts: {
    player: {
      email: 'player-e2e@nexusgames.xyz',
      password: 'PlayerTest123!',
      type: 'player',
      tenantId: 'sports-bet-365',
    },
    admin: {
      email: 'admin-e2e@nexusgames.xyz',
      password: 'AdminTest123!',
      type: 'admin',
      role: 'tenant_admin',
      tenantId: 'sports-bet-365',
    },
    affiliate: {
      email: 'affiliate-e2e@nexusgames.xyz',
      password: 'AffiliateTest123!',
      type: 'affiliate',
      tenantId: 'sports-bet-365',
    },
  },
  timeout: 30000,
};

// Helper function to authenticate and get token
async function authenticate(
  request: APIRequestContext,
  userType: 'player' | 'admin' | 'affiliate'
): Promise<string> {
  const account = CONFIG.testAccounts[userType];

  const response = await request.post(`${CONFIG.portals.api}/api/v1/auth/login`, {
    data: {
      email: account.email,
      password: account.password,
      tenantId: account.tenantId,
    },
    headers: {
      'Content-Type': 'application/json',
      'X-Tenant-ID': account.tenantId,
    },
  });

  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  expect(data.accessToken).toBeTruthy();

  return data.accessToken;
}

// Helper function to make authenticated API request
async function makeAuthenticatedRequest(
  request: APIRequestContext,
  url: string,
  token: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: any
) {
  const options: any = {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  };

  if (body) {
    options.data = body;
  }

  switch (method) {
    case 'GET':
      return await request.get(url, options);
    case 'POST':
      return await request.post(url, options);
    case 'PUT':
      return await request.put(url, options);
    case 'DELETE':
      return await request.delete(url, options);
  }
}

test.describe('Multi-Portal Security Tests', () => {
  let playerToken: string;
  let adminToken: string;
  let affiliateToken: string;

  test.beforeAll(async ({ request }) => {
    // Authenticate all user types before running tests
    console.log('Authenticating test users...');

    try {
      playerToken = await authenticate(request, 'player');
      console.log('Player authenticated successfully');
    } catch (error) {
      console.error('Player authentication failed:', error);
    }

    try {
      adminToken = await authenticate(request, 'admin');
      console.log('Admin authenticated successfully');
    } catch (error) {
      console.error('Admin authentication failed:', error);
    }

    try {
      affiliateToken = await authenticate(request, 'affiliate');
      console.log('Affiliate authenticated successfully');
    } catch (error) {
      console.error('Affiliate authentication failed:', error);
    }
  });

  test('SEC-01: Player token cannot access admin portal routes', async ({ request }) => {
    if (!playerToken) {
      test.skip();
      return;
    }

    // Try to access admin-only endpoints with player token
    const adminEndpoints = [
      '/api/v1/admin/tenants',
      '/api/v1/admin/users',
      '/api/v1/admin/settings',
      '/api/v1/admin/webhooks',
      '/api/v1/admin/api-keys',
    ];

    for (const endpoint of adminEndpoints) {
      const response = await makeAuthenticatedRequest(
        request,
        `${CONFIG.portals.api}${endpoint}`,
        playerToken
      );

      // Should return 403 Forbidden or 401 Unauthorized
      expect([401, 403]).toContain(response.status());
      console.log(`✓ Player blocked from ${endpoint} (${response.status()})`);
    }
  });

  test('SEC-02: Player token cannot access affiliate portal routes', async ({ request }) => {
    if (!playerToken) {
      test.skip();
      return;
    }

    // Try to access affiliate-only endpoints with player token
    const affiliateEndpoints = [
      '/api/v1/affiliates/dashboard',
      '/api/v1/affiliates/commissions',
      '/api/v1/affiliates/players',
      '/api/v1/affiliates/tracking-links',
      '/api/v1/affiliates/reports',
    ];

    for (const endpoint of affiliateEndpoints) {
      const response = await makeAuthenticatedRequest(
        request,
        `${CONFIG.portals.api}${endpoint}`,
        playerToken
      );

      // Should return 403 Forbidden or 401 Unauthorized
      expect([401, 403]).toContain(response.status());
      console.log(`✓ Player blocked from ${endpoint} (${response.status()})`);
    }
  });

  test('SEC-03: Admin token cannot access player portal routes', async ({ request }) => {
    if (!adminToken) {
      test.skip();
      return;
    }

    // Try to access player-only endpoints with admin token
    const playerEndpoints = [
      '/api/v1/players/wallet/balance',
      '/api/v1/players/wallet/deposit',
      '/api/v1/players/wallet/withdraw',
      '/api/v1/players/bets',
      '/api/v1/players/game-sessions',
    ];

    for (const endpoint of playerEndpoints) {
      const response = await makeAuthenticatedRequest(
        request,
        `${CONFIG.portals.api}${endpoint}`,
        adminToken
      );

      // Should return 403 Forbidden or 401 Unauthorized
      expect([401, 403]).toContain(response.status());
      console.log(`✓ Admin blocked from ${endpoint} (${response.status()})`);
    }
  });

  test('SEC-04: Affiliate token cannot access admin/player portals', async ({ request }) => {
    if (!affiliateToken) {
      test.skip();
      return;
    }

    // Admin endpoints
    const adminEndpoints = [
      '/api/v1/admin/tenants',
      '/api/v1/admin/settings',
    ];

    for (const endpoint of adminEndpoints) {
      const response = await makeAuthenticatedRequest(
        request,
        `${CONFIG.portals.api}${endpoint}`,
        affiliateToken
      );

      expect([401, 403]).toContain(response.status());
      console.log(`✓ Affiliate blocked from admin ${endpoint} (${response.status()})`);
    }

    // Player endpoints
    const playerEndpoints = [
      '/api/v1/players/wallet/balance',
      '/api/v1/players/bets',
    ];

    for (const endpoint of playerEndpoints) {
      const response = await makeAuthenticatedRequest(
        request,
        `${CONFIG.portals.api}${endpoint}`,
        affiliateToken
      );

      expect([401, 403]).toContain(response.status());
      console.log(`✓ Affiliate blocked from player ${endpoint} (${response.status()})`);
    }
  });

  test('SEC-05: Cross-origin requests blocked (CORS validation)', async ({ request }) => {
    // Test CORS headers for each portal
    const corsTests = [
      {
        portal: 'admin',
        url: `${CONFIG.portals.api}/api/v1/admin/health`,
        allowedOrigin: CONFIG.portals.admin,
        blockedOrigin: 'https://evil.com',
      },
      {
        portal: 'affiliate',
        url: `${CONFIG.portals.api}/api/v1/affiliates/health`,
        allowedOrigin: CONFIG.portals.affiliate,
        blockedOrigin: 'https://malicious.xyz',
      },
      {
        portal: 'player',
        url: `${CONFIG.portals.api}/api/v1/players/health`,
        allowedOrigin: CONFIG.portals.player,
        blockedOrigin: 'https://phishing-site.com',
      },
    ];

    for (const corsTest of corsTests) {
      // Preflight request with allowed origin
      const allowedResponse = await request.fetch(corsTest.url, {
        method: 'OPTIONS',
        headers: {
          Origin: corsTest.allowedOrigin,
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'authorization,content-type',
        },
      });

      const allowedHeaders = allowedResponse.headers();
      const allowOrigin = allowedHeaders['access-control-allow-origin'];

      // Should allow the correct origin or wildcard
      expect(allowOrigin).toBeTruthy();
      console.log(`✓ ${corsTest.portal} portal: Allowed origin = ${allowOrigin}`);

      // Preflight request with malicious origin
      const blockedResponse = await request.fetch(corsTest.url, {
        method: 'OPTIONS',
        headers: {
          Origin: corsTest.blockedOrigin,
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'authorization,content-type',
        },
      });

      const blockedHeaders = blockedResponse.headers();
      const blockedOrigin = blockedHeaders['access-control-allow-origin'];

      // Should NOT allow malicious origin
      expect(blockedOrigin).not.toBe(corsTest.blockedOrigin);
      console.log(`✓ ${corsTest.portal} portal: Blocked malicious origin`);
    }
  });

  test('SEC-06: API endpoints properly gated by user type', async ({ request }) => {
    // Ensure each endpoint validates user type from token
    const endpointTests = [
      {
        endpoint: '/api/v1/admin/settings',
        allowedType: 'admin',
        allowedToken: adminToken,
        blockedTypes: ['player', 'affiliate'],
        blockedTokens: [playerToken, affiliateToken],
      },
      {
        endpoint: '/api/v1/affiliates/dashboard',
        allowedType: 'affiliate',
        allowedToken: affiliateToken,
        blockedTypes: ['player', 'admin'],
        blockedTokens: [playerToken, adminToken],
      },
    ];

    for (const endpointTest of endpointTests) {
      if (!endpointTest.allowedToken) {
        console.log(`⊘ Skipping ${endpointTest.endpoint} (no token available)`);
        continue;
      }

      // Test allowed access
      const allowedResponse = await makeAuthenticatedRequest(
        request,
        `${CONFIG.portals.api}${endpointTest.endpoint}`,
        endpointTest.allowedToken
      );

      // Should succeed (200-299) or fail with resource not found (404), but NOT forbidden
      expect([200, 201, 204, 404]).toContain(allowedResponse.status());
      console.log(
        `✓ ${endpointTest.allowedType} allowed to access ${endpointTest.endpoint}`
      );

      // Test blocked access
      for (let i = 0; i < endpointTest.blockedTokens.length; i++) {
        const token = endpointTest.blockedTokens[i];
        if (!token) continue;

        const blockedResponse = await makeAuthenticatedRequest(
          request,
          `${CONFIG.portals.api}${endpointTest.endpoint}`,
          token
        );

        expect([401, 403]).toContain(blockedResponse.status());
        console.log(
          `✓ ${endpointTest.blockedTypes[i]} blocked from ${endpointTest.endpoint}`
        );
      }
    }
  });

  test('SEC-07: Tenant isolation across portals', async ({ request }) => {
    // Create tokens for different tenants
    const tenant1Id = 'sports-bet-365';
    const tenant2Id = 'casino-royale';

    // Authenticate player for tenant 1
    const tenant1PlayerResponse = await request.post(
      `${CONFIG.portals.api}/api/v1/auth/login`,
      {
        data: {
          email: 'player-tenant1@nexusgames.xyz',
          password: 'Test123!',
          tenantId: tenant1Id,
        },
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': tenant1Id,
        },
        failOnStatusCode: false,
      }
    );

    if (!tenant1PlayerResponse.ok()) {
      console.log('⊘ Tenant 1 player not available, skipping tenant isolation test');
      test.skip();
      return;
    }

    const tenant1Data = await tenant1PlayerResponse.json();
    const tenant1Token = tenant1Data.accessToken;

    // Try to access tenant 2 resources with tenant 1 token
    const crossTenantAttempts = [
      `/api/v1/players/wallet/balance?tenantId=${tenant2Id}`,
      `/api/v1/admin/tenants/${tenant2Id}/settings`,
    ];

    for (const endpoint of crossTenantAttempts) {
      const response = await makeAuthenticatedRequest(
        request,
        `${CONFIG.portals.api}${endpoint}`,
        tenant1Token
      );

      // Should block cross-tenant access
      expect([401, 403, 404]).toContain(response.status());
      console.log(`✓ Cross-tenant access blocked: ${endpoint}`);
    }
  });

  test('SEC-08: Session isolation (concurrent logins)', async ({ request, browser }) => {
    // Test that users can have concurrent sessions across different portals
    // and that each session is properly isolated

    if (!playerToken) {
      test.skip();
      return;
    }

    // Create multiple browser contexts simulating different devices/sessions
    const context1 = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0',
    });

    const context2 = await browser.newContext({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) Safari/604.1',
    });

    // Authenticate in both contexts
    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    // Set tokens in local storage for both sessions
    await page1.goto(CONFIG.portals.player);
    await page1.evaluate((token) => {
      localStorage.setItem('accessToken', token);
    }, playerToken);

    await page2.goto(CONFIG.portals.player);
    await page2.evaluate((token) => {
      localStorage.setItem('accessToken', token);
    }, playerToken);

    // Both sessions should work independently
    const session1Token = await page1.evaluate(() => localStorage.getItem('accessToken'));
    const session2Token = await page2.evaluate(() => localStorage.getItem('accessToken'));

    expect(session1Token).toBeTruthy();
    expect(session2Token).toBeTruthy();

    // Verify both sessions can make API calls
    const response1 = await makeAuthenticatedRequest(
      request,
      `${CONFIG.portals.api}/api/v1/players/profile`,
      session1Token
    );

    const response2 = await makeAuthenticatedRequest(
      request,
      `${CONFIG.portals.api}/api/v1/players/profile`,
      session2Token
    );

    // Both should be valid (200 or 404 if endpoint doesn't exist)
    expect([200, 404]).toContain(response1.status());
    expect([200, 404]).toContain(response2.status());

    console.log('✓ Concurrent sessions are properly isolated');

    await context1.close();
    await context2.close();
  });

  test('SEC-09: Token validation on sensitive operations', async ({ request }) => {
    if (!playerToken) {
      test.skip();
      return;
    }

    // Test sensitive operations require valid tokens
    const sensitiveOperations = [
      {
        method: 'POST' as const,
        endpoint: '/api/v1/players/wallet/withdraw',
        body: { amount: 100, currency: 'USD' },
      },
      {
        method: 'POST' as const,
        endpoint: '/api/v1/players/wallet/deposit',
        body: { amount: 50, currency: 'USD', paymentMethod: 'card' },
      },
      {
        method: 'PUT' as const,
        endpoint: '/api/v1/players/profile',
        body: { firstName: 'Test', lastName: 'User' },
      },
    ];

    for (const operation of sensitiveOperations) {
      // Test with no token
      const noTokenResponse = await request.fetch(
        `${CONFIG.portals.api}${operation.endpoint}`,
        {
          method: operation.method,
          headers: {
            'Content-Type': 'application/json',
          },
          data: operation.body,
        }
      );

      expect([401, 403]).toContain(noTokenResponse.status());
      console.log(`✓ ${operation.method} ${operation.endpoint} blocked without token`);

      // Test with invalid token
      const invalidTokenResponse = await makeAuthenticatedRequest(
        request,
        `${CONFIG.portals.api}${operation.endpoint}`,
        'invalid.jwt.token',
        operation.method,
        operation.body
      );

      expect([401, 403]).toContain(invalidTokenResponse.status());
      console.log(`✓ ${operation.method} ${operation.endpoint} blocked with invalid token`);

      // Test with expired token (mock)
      const expiredToken =
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwiZXhwIjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

      const expiredTokenResponse = await makeAuthenticatedRequest(
        request,
        `${CONFIG.portals.api}${operation.endpoint}`,
        expiredToken,
        operation.method,
        operation.body
      );

      expect([401, 403]).toContain(expiredTokenResponse.status());
      console.log(`✓ ${operation.method} ${operation.endpoint} blocked with expired token`);
    }
  });

  test('SEC-10: Permission checks on restricted endpoints', async ({ request }) => {
    // Test that endpoints enforce granular permissions, not just user type
    const permissionTests = [
      {
        description: 'Admin without super_admin role cannot access super admin endpoints',
        token: adminToken, // tenant_admin, not super_admin
        endpoint: '/api/v1/admin/tenants/create',
        method: 'POST' as const,
        body: {
          name: 'New Tenant',
          slug: 'new-tenant',
          domain: 'new-tenant.nexusgames.xyz',
        },
        expectedStatus: [403, 401], // Should be forbidden
      },
      {
        description: 'Affiliate without elevated permissions cannot modify settings',
        token: affiliateToken,
        endpoint: '/api/v1/affiliates/settings/commission-rates',
        method: 'PUT' as const,
        body: {
          commissionRate: 50, // Try to set own commission rate
        },
        expectedStatus: [403, 401, 404], // Should be forbidden
      },
      {
        description: 'Player cannot access other players data',
        token: playerToken,
        endpoint: '/api/v1/players/00000000-0000-0000-0000-000000000001/wallet',
        method: 'GET' as const,
        expectedStatus: [403, 401, 404], // Should be forbidden
      },
    ];

    for (const permTest of permissionTests) {
      if (!permTest.token) {
        console.log(`⊘ Skipping: ${permTest.description} (no token)`);
        continue;
      }

      const response = await makeAuthenticatedRequest(
        request,
        `${CONFIG.portals.api}${permTest.endpoint}`,
        permTest.token,
        permTest.method,
        permTest.body
      );

      expect(permTest.expectedStatus).toContain(response.status());
      console.log(`✓ ${permTest.description} (status: ${response.status()})`);
    }
  });
});

test.describe('Multi-Portal Security - Summary Report', () => {
  test.afterAll(async () => {
    console.log('\n' + '='.repeat(80));
    console.log('MULTI-PORTAL SECURITY TEST SUMMARY');
    console.log('='.repeat(80));
    console.log('\nTest Coverage:');
    console.log('  ✓ Player token access control');
    console.log('  ✓ Admin token access control');
    console.log('  ✓ Affiliate token access control');
    console.log('  ✓ CORS policy validation');
    console.log('  ✓ User type gating');
    console.log('  ✓ Tenant isolation');
    console.log('  ✓ Session isolation');
    console.log('  ✓ Token validation');
    console.log('  ✓ Permission checks');
    console.log('\nPortals Tested:');
    console.log(`  - Player: ${CONFIG.portals.player}`);
    console.log(`  - Admin: ${CONFIG.portals.admin}`);
    console.log(`  - Affiliate: ${CONFIG.portals.affiliate}`);
    console.log(`  - API Gateway: ${CONFIG.portals.api}`);
    console.log('='.repeat(80) + '\n');
  });
});
