import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { logger } from '../utils/logger';

export interface AuthUser {
  id: string;
  email: string;
  roles: string[];
  permissions: string[];
  tenantId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      apiKey?: string;
    }
  }
}

/**
 * JWT Authentication Middleware
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Skip auth for health checks and metrics
    if (req.path === '/health' || req.path === '/ready' || req.path === '/metrics') {
      return next();
    }

    // Check for API Key first
    const apiKey = req.headers['x-api-key'] as string;
    if (apiKey) {
      const isValid = await validateApiKey(apiKey);
      if (isValid) {
        req.apiKey = apiKey;
        return next();
      }
    }

    // Check for JWT token
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Missing or invalid authorization header',
      });
      return;
    }

    const token = authHeader.substring(7);

    try {
      const decoded = jwt.verify(token, config.auth.jwtSecret) as any;

      req.user = {
        id: decoded.sub || decoded.userId,
        email: decoded.email,
        roles: decoded.roles || [],
        permissions: decoded.permissions || [],
        tenantId: decoded.tenantId,
      };

      next();
    } catch (jwtError) {
      logger.warn('JWT verification failed', { error: jwtError });
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid or expired token',
      });
    }
  } catch (error) {
    logger.error('Authentication error', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Authentication failed',
    });
  }
};

/**
 * Role-based access control middleware
 */
export const requireRoles = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required',
      });
      return;
    }

    const hasRole = roles.some(role => req.user!.roles.includes(role));
    if (!hasRole) {
      res.status(403).json({
        error: 'Forbidden',
        message: `Required roles: ${roles.join(', ')}`,
      });
      return;
    }

    next();
  };
};

/**
 * Permission-based access control middleware
 */
export const requirePermissions = (...permissions: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required',
      });
      return;
    }

    const hasPermission = permissions.every(permission =>
      req.user!.permissions.includes(permission)
    );

    if (!hasPermission) {
      res.status(403).json({
        error: 'Forbidden',
        message: `Required permissions: ${permissions.join(', ')}`,
      });
      return;
    }

    next();
  };
};

/**
 * Validate API Key (stub - implement with database lookup)
 */
async function validateApiKey(apiKey: string): Promise<boolean> {
  // TODO: Implement actual API key validation
  // This should lookup the key in a database and check:
  // - Key exists and is active
  // - Key hasn't expired
  // - Rate limits for this key
  // - Scopes/permissions for this key

  // For now, just check if it's not empty
  return apiKey.length > 0;
}

/**
 * Generate JWT token (for testing/development)
 */
export function generateToken(user: Partial<AuthUser>): string {
  const payload = {
    sub: user.id,
    email: user.email,
    roles: user.roles || [],
    permissions: user.permissions || [],
    tenantId: user.tenantId,
  };

  // TypeScript has issues with readonly string from config, so we cast
  return jwt.sign(payload, config.auth.jwtSecret, {
    expiresIn: config.auth.jwtExpiresIn,
  } as any);
}
