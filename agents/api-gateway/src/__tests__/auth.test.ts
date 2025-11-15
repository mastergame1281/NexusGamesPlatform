import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { authenticate, requireRoles, requirePermissions, generateToken } from '../middleware/auth';
import { config } from '../config';

describe('Authentication Middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;

  beforeEach(() => {
    mockReq = {
      headers: {},
      path: '/api/test',
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();
  });

  describe('authenticate', () => {
    it('should pass for health check endpoints', async () => {
      mockReq.path = '/health';
      await authenticate(mockReq as Request, mockRes as Response, mockNext);
      expect(mockNext).toHaveBeenCalled();
    });

    it('should reject requests without authorization header', async () => {
      await authenticate(mockReq as Request, mockRes as Response, mockNext);
      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Unauthorized',
        message: 'Missing or invalid authorization header',
      });
    });

    it('should reject invalid Bearer token format', async () => {
      mockReq.headers = { authorization: 'InvalidFormat' };
      await authenticate(mockReq as Request, mockRes as Response, mockNext);
      expect(mockRes.status).toHaveBeenCalledWith(401);
    });

    it('should accept valid JWT token', async () => {
      const token = generateToken({
        id: 'user123',
        email: 'test@example.com',
        roles: ['user'],
        permissions: ['read'],
      });

      mockReq.headers = { authorization: `Bearer ${token}` };
      await authenticate(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect((mockReq as any).user).toBeDefined();
      expect((mockReq as any).user.id).toBe('user123');
    });

    it('should reject expired JWT token', async () => {
      const expiredToken = jwt.sign(
        { sub: 'user123', email: 'test@example.com' },
        config.auth.jwtSecret,
        { expiresIn: '-1h' }
      );

      mockReq.headers = { authorization: `Bearer ${expiredToken}` };
      await authenticate(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Unauthorized',
          message: 'Invalid or expired token',
        })
      );
    });
  });

  describe('requireRoles', () => {
    it('should allow users with required role', () => {
      (mockReq as any).user = {
        id: 'user123',
        roles: ['admin', 'user'],
      };

      const middleware = requireRoles('admin');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should reject users without required role', () => {
      (mockReq as any).user = {
        id: 'user123',
        roles: ['user'],
      };

      const middleware = requireRoles('admin');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'Required roles: admin',
      });
    });

    it('should reject unauthenticated users', () => {
      const middleware = requireRoles('admin');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });
  });

  describe('requirePermissions', () => {
    it('should allow users with all required permissions', () => {
      (mockReq as any).user = {
        id: 'user123',
        permissions: ['read:analytics', 'write:analytics'],
      };

      const middleware = requirePermissions('read:analytics');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should reject users missing permissions', () => {
      (mockReq as any).user = {
        id: 'user123',
        permissions: ['read:analytics'],
      };

      const middleware = requirePermissions('read:analytics', 'write:analytics');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
    });
  });

  describe('generateToken', () => {
    it('should generate valid JWT token', () => {
      const user = {
        id: 'user123',
        email: 'test@example.com',
        roles: ['user'],
        permissions: ['read'],
      };

      const token = generateToken(user);
      expect(token).toBeDefined();

      const decoded = jwt.verify(token, config.auth.jwtSecret) as any;
      expect(decoded.sub).toBe(user.id);
      expect(decoded.email).toBe(user.email);
    });
  });
});
