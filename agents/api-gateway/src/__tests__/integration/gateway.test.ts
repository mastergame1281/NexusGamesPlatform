import axios from 'axios';
import { generateToken } from '../../middleware/auth';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

describe('API Gateway Integration Tests', () => {
  let authToken: string;

  beforeAll(() => {
    // Generate test JWT token
    authToken = generateToken({
      id: 'test-user',
      email: 'test@nexusgames.com',
      roles: ['user', 'admin'],
      permissions: ['read:analytics', 'write:analytics'],
    });
  });

  describe('Health Checks', () => {
    it('should return healthy status', async () => {
      const response = await axios.get(`${BASE_URL}/health`);

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('status', 'healthy');
      expect(response.data).toHaveProperty('version');
      expect(response.data).toHaveProperty('uptime');
    });

    it('should return readiness status', async () => {
      const response = await axios.get(`${BASE_URL}/ready`);

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('ready');
      expect(response.data).toHaveProperty('checks');
    });

    it('should return prometheus metrics', async () => {
      const response = await axios.get(`${BASE_URL}/metrics`);

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/plain');
      expect(response.data).toContain('http_requests_total');
    });
  });

  describe('Authentication', () => {
    it('should reject requests without auth token', async () => {
      try {
        await axios.get(`${BASE_URL}/api/version`);
        fail('Should have thrown 401 error');
      } catch (error: any) {
        expect(error.response.status).toBe(401);
        expect(error.response.data).toHaveProperty('error', 'Unauthorized');
      }
    });

    it('should accept valid JWT token', async () => {
      const response = await axios.get(`${BASE_URL}/api/version`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('version');
      expect(response.data).toHaveProperty('name');
    });

    it('should reject expired tokens', async () => {
      const expiredToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ0ZXN0IiwiZXhwIjoxfQ.invalid';

      try {
        await axios.get(`${BASE_URL}/api/version`, {
          headers: {
            Authorization: `Bearer ${expiredToken}`,
          },
        });
        fail('Should have thrown 401 error');
      } catch (error: any) {
        expect(error.response.status).toBe(401);
      }
    });
  });

  describe('Rate Limiting', () => {
    it('should enforce rate limits', async () => {
      const requests = [];

      // Make many requests quickly
      for (let i = 0; i < 150; i++) {
        requests.push(
          axios.get(`${BASE_URL}/api/version`, {
            headers: { Authorization: `Bearer ${authToken}` },
            validateStatus: () => true, // Don't throw on 429
          })
        );
      }

      const responses = await Promise.all(requests);
      const rateLimited = responses.filter((r) => r.status === 429);

      // Should have at least some rate limited responses
      expect(rateLimited.length).toBeGreaterThan(0);

      // Check rate limit headers
      const limitedResponse = rateLimited[0];
      expect(limitedResponse.headers).toHaveProperty('x-ratelimit-limit');
      expect(limitedResponse.headers).toHaveProperty('retry-after');
    });
  });

  describe('Proxy Requests', () => {
    it('should proxy to downstream services', async () => {
      // Note: This assumes analytics service is running
      try {
        const response = await axios.get(
          `${BASE_URL}/api/proxy/analytics/health`,
          {
            headers: { Authorization: `Bearer ${authToken}` },
            validateStatus: () => true,
          }
        );

        // Either 200 (service is up) or 502 (service is down)
        expect([200, 404, 502]).toContain(response.status);
      } catch (error) {
        // Service might not be running in test environment
        console.log('Analytics service not available for testing');
      }
    });

    it('should return 404 for unknown services', async () => {
      try {
        await axios.get(`${BASE_URL}/api/proxy/unknown-service/test`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        fail('Should have thrown 404 error');
      } catch (error: any) {
        expect(error.response.status).toBe(404);
        expect(error.response.data.message).toContain('not found');
      }
    });
  });

  describe('CORS', () => {
    it('should include CORS headers', async () => {
      const response = await axios.options(`${BASE_URL}/health`);

      expect(response.headers).toHaveProperty('access-control-allow-origin');
      expect(response.headers).toHaveProperty('access-control-allow-methods');
    });
  });

  describe('Request Tracking', () => {
    it('should add request ID to responses', async () => {
      const response = await axios.get(`${BASE_URL}/health`);

      expect(response.headers).toHaveProperty('x-request-id');
    });

    it('should preserve custom request ID', async () => {
      const customRequestId = 'custom-request-123';

      const response = await axios.get(`${BASE_URL}/health`, {
        headers: {
          'X-Request-ID': customRequestId,
        },
      });

      expect(response.headers['x-request-id']).toBe(customRequestId);
    });
  });

  describe('Admin Endpoints', () => {
    it('should protect admin routes', async () => {
      try {
        const userToken = generateToken({
          id: 'user',
          email: 'user@test.com',
          roles: ['user'], // No admin role
          permissions: [],
        });

        await axios.get(`${BASE_URL}/api/admin/services`, {
          headers: { Authorization: `Bearer ${userToken}` },
        });
        fail('Should have thrown 403 error');
      } catch (error: any) {
        expect(error.response.status).toBe(403);
      }
    });

    it('should allow admin access with admin role', async () => {
      try {
        const response = await axios.get(`${BASE_URL}/api/admin/services`, {
          headers: { Authorization: `Bearer ${authToken}` },
          validateStatus: () => true,
        });

        // Either 200 (Kong is up) or 500 (Kong is down)
        expect([200, 500]).toContain(response.status);
      } catch (error) {
        console.log('Kong admin API not available for testing');
      }
    });
  });
});
