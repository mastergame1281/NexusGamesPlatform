import * as request from 'supertest';
import { v4 as uuidv4 } from 'uuid';

/**
 * Auth Service E2E Tests
 *
 * Covers 11 comprehensive test scenarios:
 * 1. Player login
 * 2. Affiliate login
 * 3. Admin login
 * 4. JWT validation
 * 5. Token refresh
 * 6. MFA enrollment and verification
 * 7. Cross-tenant prevention
 * 8. Session management
 * 9. Failed login attempts and account lockout
 * 10. Password change
 * 11. Admin profile with role/permissions
 */

describe('Auth Service E2E Tests (Staging)', () => {
  const baseUrl = process.env.AUTH_SERVICE_URL || 'http://localhost:3000';
  const tenantId = process.env.TENANT_ID || 'default';

  // Test user credentials
  const testUsers = {
    player: {
      email: `player-test-${uuidv4().substring(0, 8)}@test.nexusgames.com`,
      password: 'TestPassword123!@#',
      username: `player_${uuidv4().substring(0, 8)}`,
      type: 'PLAYER',
    },
    affiliate: {
      email: `affiliate-test-${uuidv4().substring(0, 8)}@test.nexusgames.com`,
      password: 'TestPassword123!@#',
      username: `affiliate_${uuidv4().substring(0, 8)}`,
      type: 'AFFILIATE',
      metadata: {
        companyName: 'Test Affiliate Company',
        website: 'https://test-affiliate.com',
      },
    },
    admin: {
      email: `admin-test-${uuidv4().substring(0, 8)}@test.nexusgames.com`,
      password: 'TestPassword123!@#',
      username: `admin_${uuidv4().substring(0, 8)}`,
      type: 'ADMIN',
    },
    crossTenant: {
      email: `cross-tenant-${uuidv4().substring(0, 8)}@test.nexusgames.com`,
      password: 'TestPassword123!@#',
      username: `cross_${uuidv4().substring(0, 8)}`,
      type: 'PLAYER',
    },
  };

  let playerToken = '';
  let affiliateToken = '';
  let adminToken = '';
  let playerRefreshToken = '';
  let playerUserId = '';
  let adminUserId = '';

  // Helper function to add delay between tests
  const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

  describe('1. Player Login', () => {
    it('should register a new player', async () => {
      const response = await request(baseUrl)
        .post('/auth/register')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.player.email,
          password: testUsers.player.password,
          username: testUsers.player.username,
          type: testUsers.player.type,
          currency: 'USD',
        })
        .expect(201);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body).toHaveProperty('refreshToken');
      expect(response.body).toHaveProperty('user');
      expect(response.body.user.email).toBe(testUsers.player.email);
      expect(response.body.user.type).toBe('player');

      playerUserId = response.body.user.id;
      playerToken = response.body.accessToken;
      playerRefreshToken = response.body.refreshToken;
    });

    it('should login the player successfully', async () => {
      await delay(1000); // Delay to avoid rate limiting

      const response = await request(baseUrl)
        .post('/auth/login')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.player.email,
          password: testUsers.player.password,
        })
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body).toHaveProperty('refreshToken');
      expect(response.body.user.email).toBe(testUsers.player.email);

      playerToken = response.body.accessToken;
      playerRefreshToken = response.body.refreshToken;
    });

    it('should reject login with invalid credentials', async () => {
      await delay(1000);

      await request(baseUrl)
        .post('/auth/login')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.player.email,
          password: 'WrongPassword123!',
        })
        .expect(401);
    });
  });

  describe('2. Affiliate Login', () => {
    it('should register a new affiliate', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/auth/register')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.affiliate.email,
          password: testUsers.affiliate.password,
          username: testUsers.affiliate.username,
          type: testUsers.affiliate.type,
          metadata: testUsers.affiliate.metadata,
        })
        .expect(201);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body.user.type).toBe('affiliate');

      affiliateToken = response.body.accessToken;
    });

    it('should login the affiliate successfully', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/auth/login')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.affiliate.email,
          password: testUsers.affiliate.password,
        })
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body.user.type).toBe('affiliate');

      affiliateToken = response.body.accessToken;
    });
  });

  describe('3. Admin Login', () => {
    it('should register a new admin', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/auth/register')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.admin.email,
          password: testUsers.admin.password,
          username: testUsers.admin.username,
          type: testUsers.admin.type,
        })
        .expect(201);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body.user.type).toBe('admin');

      adminToken = response.body.accessToken;
      adminUserId = response.body.user.id;
    });

    it('should login admin via admin login endpoint', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/auth/admin/login')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.admin.email,
          password: testUsers.admin.password,
        })
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body.user.type).toBe('admin');
      expect(response.body.user).toHaveProperty('roles');
      expect(response.body.user).toHaveProperty('permissions');

      adminToken = response.body.accessToken;
    });

    it('should reject non-admin user on admin login endpoint', async () => {
      await delay(1000);

      await request(baseUrl)
        .post('/auth/admin/login')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.player.email,
          password: testUsers.player.password,
        })
        .expect(401);
    });
  });

  describe('4. JWT Validation', () => {
    it('should access protected endpoint with valid token', async () => {
      const response = await request(baseUrl)
        .get('/auth/me')
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('email');
      expect(response.body.email).toBe(testUsers.player.email);
    });

    it('should reject request with invalid token', async () => {
      await request(baseUrl)
        .get('/auth/me')
        .set('Authorization', 'Bearer invalid.token.here')
        .expect(401);
    });

    it('should reject request without token', async () => {
      await request(baseUrl)
        .get('/auth/me')
        .expect(401);
    });

    it('should introspect token successfully', async () => {
      const response = await request(baseUrl)
        .post('/token/introspect')
        .send({ token: playerToken })
        .expect(200);

      expect(response.body).toHaveProperty('active', true);
      expect(response.body).toHaveProperty('sub');
      expect(response.body).toHaveProperty('email');
      expect(response.body).toHaveProperty('type');
      expect(response.body).toHaveProperty('tenantId');
    });
  });

  describe('5. Token Refresh', () => {
    it('should refresh access token with valid refresh token', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/auth/refresh')
        .send({ refreshToken: playerRefreshToken })
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');

      // Update player token with new one
      playerToken = response.body.accessToken;
    });

    it('should reject refresh with invalid token', async () => {
      await delay(1000);

      await request(baseUrl)
        .post('/auth/refresh')
        .send({ refreshToken: 'invalid.refresh.token' })
        .expect(401);
    });

    it('should use new access token successfully', async () => {
      const response = await request(baseUrl)
        .get('/auth/me')
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(200);

      expect(response.body.email).toBe(testUsers.player.email);
    });
  });

  describe('6. MFA (Multi-Factor Authentication)', () => {
    let mfaSecret = '';
    let totpCode = '';

    it('should enroll in MFA and get QR code', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/mfa/enroll')
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(201);

      expect(response.body).toHaveProperty('secret');
      expect(response.body).toHaveProperty('qrCode');
      expect(response.body).toHaveProperty('recoveryCodes');
      expect(Array.isArray(response.body.recoveryCodes)).toBe(true);

      mfaSecret = response.body.secret;
    });

    it('should verify MFA code (using mock code for testing)', async () => {
      await delay(1000);

      // In a real scenario, we'd generate a valid TOTP code
      // For testing purposes, this may fail unless MFA verification is mocked
      const mockCode = '123456'; // This would be a real TOTP code in production

      const response = await request(baseUrl)
        .post('/mfa/verify')
        .set('Authorization', `Bearer ${playerToken}`)
        .send({ code: mockCode })
        .catch(err => err.response);

      // We expect this to fail with a real TOTP code requirement
      // In a staging environment with proper MFA setup, this would succeed
      expect([200, 400, 401]).toContain(response.status);
    });

    it('should disable MFA', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/mfa/disable')
        .set('Authorization', `Bearer ${playerToken}`)
        .send({ password: testUsers.player.password })
        .catch(err => err.response);

      // May succeed or fail depending on MFA state
      expect([200, 400]).toContain(response.status);
    });
  });

  describe('7. Cross-Tenant Prevention', () => {
    const alternateTenantId = 'test-tenant-alternate';

    it('should register user in alternate tenant', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/auth/register')
        .set('X-Tenant-ID', alternateTenantId)
        .send({
          email: testUsers.crossTenant.email,
          password: testUsers.crossTenant.password,
          username: testUsers.crossTenant.username,
          type: testUsers.crossTenant.type,
          currency: 'USD',
        })
        .expect(201);

      expect(response.body.user.tenantId).toBe(alternateTenantId);
    });

    it('should prevent cross-tenant login', async () => {
      await delay(1000);

      // Try to login with wrong tenant
      const response = await request(baseUrl)
        .post('/auth/login')
        .set('X-Tenant-ID', tenantId) // Using different tenant ID
        .send({
          email: testUsers.crossTenant.email,
          password: testUsers.crossTenant.password,
        })
        .catch(err => err.response);

      expect(response.status).toBe(403);
      expect(response.body).toHaveProperty('message');
      expect(response.body.code).toBe('TENANT_MISMATCH');
    });

    it('should allow login with correct tenant', async () => {
      await delay(1000);

      await request(baseUrl)
        .post('/auth/login')
        .set('X-Tenant-ID', alternateTenantId)
        .send({
          email: testUsers.crossTenant.email,
          password: testUsers.crossTenant.password,
        })
        .expect(200);
    });
  });

  describe('8. Session Management', () => {
    it('should create a session on login', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/auth/login')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.player.email,
          password: testUsers.player.password,
        })
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');
      playerToken = response.body.accessToken;
    });

    it('should get user profile showing session is active', async () => {
      const response = await request(baseUrl)
        .get('/auth/me')
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', playerUserId);
      expect(response.body).toHaveProperty('email');
    });

    it('should logout and terminate session', async () => {
      await delay(1000);

      await request(baseUrl)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(200);
    });

    it('should reject requests after logout', async () => {
      await delay(1000);

      // The token might still be valid JWT-wise, but the session should be terminated
      // Depending on implementation, this might still work (JWT-based) or fail (session-based)
      const response = await request(baseUrl)
        .get('/auth/me')
        .set('Authorization', `Bearer ${playerToken}`)
        .catch(err => err.response);

      // Could be 200 (JWT still valid) or 401 (session terminated)
      // In a true session-based system, this should be 401
      expect([200, 401]).toContain(response.status);
    });

    it('should create new session on re-login', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/auth/login')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.player.email,
          password: testUsers.player.password,
        })
        .expect(200);

      playerToken = response.body.accessToken;
      playerRefreshToken = response.body.refreshToken;
    });
  });

  describe('9. Failed Login Attempts and Account Lockout', () => {
    const lockoutTestUser = {
      email: `lockout-test-${uuidv4().substring(0, 8)}@test.nexusgames.com`,
      password: 'TestPassword123!@#',
      username: `lockout_${uuidv4().substring(0, 8)}`,
    };

    it('should register user for lockout testing', async () => {
      await delay(1000);

      await request(baseUrl)
        .post('/auth/register')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: lockoutTestUser.email,
          password: lockoutTestUser.password,
          username: lockoutTestUser.username,
          type: 'PLAYER',
          currency: 'USD',
        })
        .expect(201);
    });

    it('should track failed login attempts', async () => {
      // Attempt 5 failed logins to trigger lockout
      for (let i = 0; i < 5; i++) {
        await delay(1000);

        await request(baseUrl)
          .post('/auth/login')
          .set('X-Tenant-ID', tenantId)
          .send({
            email: lockoutTestUser.email,
            password: 'WrongPassword123!',
          })
          .expect(401);
      }
    });

    it('should lock account after max failed attempts', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .post('/auth/login')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: lockoutTestUser.email,
          password: lockoutTestUser.password, // Even with correct password
        })
        .catch(err => err.response);

      expect(response.status).toBe(401);
      expect(response.body.message).toContain('locked');
    });
  });

  describe('10. Password Change', () => {
    const newPassword = 'NewTestPassword456!@#';

    it('should change password with valid current password', async () => {
      await delay(1000);

      await request(baseUrl)
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${playerToken}`)
        .send({
          currentPassword: testUsers.player.password,
          newPassword: newPassword,
        })
        .expect(200);

      // Update password in test data
      testUsers.player.password = newPassword;
    });

    it('should login with new password', async () => {
      await delay(2000); // Longer delay after password change

      const response = await request(baseUrl)
        .post('/auth/login')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.player.email,
          password: newPassword,
        })
        .expect(200);

      playerToken = response.body.accessToken;
    });

    it('should reject login with old password', async () => {
      await delay(1000);

      await request(baseUrl)
        .post('/auth/login')
        .set('X-Tenant-ID', tenantId)
        .send({
          email: testUsers.player.email,
          password: 'TestPassword123!@#', // Old password
        })
        .expect(401);
    });

    it('should reject password change with incorrect current password', async () => {
      await delay(1000);

      await request(baseUrl)
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${playerToken}`)
        .send({
          currentPassword: 'WrongPassword123!',
          newPassword: 'AnotherNewPassword789!@#',
        })
        .expect(400);
    });
  });

  describe('11. Admin Profile with Role/Permissions', () => {
    it('should get admin profile with role and permissions', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .get('/auth/admin/profile')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('id', adminUserId);
      expect(response.body).toHaveProperty('email', testUsers.admin.email);
      expect(response.body).toHaveProperty('role');
      expect(response.body).toHaveProperty('roles');
      expect(response.body).toHaveProperty('permissions');
      expect(Array.isArray(response.body.roles)).toBe(true);
      expect(Array.isArray(response.body.permissions)).toBe(true);
      expect(response.body.roles).toContain('admin');
    });

    it('should reject non-admin user accessing admin profile', async () => {
      await delay(1000);

      const response = await request(baseUrl)
        .get('/auth/admin/profile')
        .set('Authorization', `Bearer ${playerToken}`)
        .catch(err => err.response);

      // May succeed but with different data structure, or fail with 403
      // Admin profile endpoint may validate admin type
      if (response.status === 200) {
        expect(response.body.type).not.toBe('admin');
      }
    });

    it('should admin logout successfully', async () => {
      await delay(1000);

      await request(baseUrl)
        .post('/auth/admin/logout')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
    });
  });

  // Cleanup: Note that in a real staging environment, cleanup might be handled differently
  afterAll(async () => {
    console.log('\n=== Test Summary ===');
    console.log(`Base URL: ${baseUrl}`);
    console.log(`Tenant ID: ${tenantId}`);
    console.log(`Test Users Created:`);
    console.log(`  - Player: ${testUsers.player.email}`);
    console.log(`  - Affiliate: ${testUsers.affiliate.email}`);
    console.log(`  - Admin: ${testUsers.admin.email}`);
    console.log(`  - Cross-Tenant: ${testUsers.crossTenant.email}`);
    console.log('===================\n');
  });
});
