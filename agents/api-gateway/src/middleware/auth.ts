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
 * Public paths that don't require authentication
 * Note: These paths are matched AFTER the /api prefix is stripped by Express router
 */
const publicPaths = [
  '/health',
  '/api/v1/health',
  '/ready',
  '/metrics',
  '/v1/auth/login',
  '/v1/auth/admin/login',
  '/v1/auth/register',
  '/v1/auth/refresh',
  '/v1/auth/verify-email',
  '/v1/auth/forgot-password',
  '/v1/auth/reset-password',
  '/v1/auth/affiliate/login',
  '/v1/auth/partner/login',
];

/**
 * JWT Authentication Middleware
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Skip auth for public paths
    if (publicPaths.includes(req.path)) {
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

interface ApiKeyValidationResult {
  valid: boolean;
  tenantId?: string;
  scope?: string;
  permissions?: {
    endpoints: string[];
    methods: string[];
    resources: string[];
  };
}

interface CachedApiKey {
  tenantId: string;
  scope: string;
  permissions: {
    endpoints: string[];
    methods: string[];
    resources: string[];
  };
  expiresAt?: string;
  validatedAt: number;
}

// Cache for validated API keys (in-memory with TTL)
const apiKeyCache = new Map<string, { data: CachedApiKey; expiresAt: number }>();
const API_KEY_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Validate API Key against white-label-engine service
 * Implements caching, rate limiting awareness, and proper error handling
 */
async function validateApiKey(apiKey: string): Promise<boolean> {
  if (!apiKey || apiKey.length < 10) {
    return false;
  }

  // Check cache first
  const cached = apiKeyCache.get(apiKey);
  if (cached && cached.expiresAt > Date.now()) {
    // Check if cached key hasn't expired
    if (cached.data.expiresAt) {
      const expiryDate = new Date(cached.data.expiresAt);
      if (expiryDate < new Date()) {
        apiKeyCache.delete(apiKey);
        return false;
      }
    }
    return true;
  }

  try {
    // Call white-label-engine to validate API key
    const whitelabelUrl = process.env.WHITE_LABEL_ENGINE_URL || 'http://white-label-engine:8007';
    const response = await fetch(`${whitelabelUrl}/api/internal/validate-api-key`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Api-Key': process.env.INTERNAL_SERVICE_KEY || '',
      },
      body: JSON.stringify({ apiKey }),
    });

    if (!response.ok) {
      logger.warn('API key validation failed', { status: response.status });
      return false;
    }

    const result = (await response.json()) as ApiKeyValidationResult;

    if (result.valid && result.tenantId) {
      // Cache the validated key
      apiKeyCache.set(apiKey, {
        data: {
          tenantId: result.tenantId,
          scope: result.scope || 'read',
          permissions: result.permissions || { endpoints: ['*'], methods: ['GET'], resources: ['*'] },
          validatedAt: Date.now(),
        },
        expiresAt: Date.now() + API_KEY_CACHE_TTL_MS,
      });
    }

    return result.valid;
  } catch (error) {
    logger.error('API key validation error', error);

    // Fallback: Check against known internal service keys
    const internalKeys = (process.env.INTERNAL_API_KEYS || '').split(',').filter(Boolean);
    if (internalKeys.includes(apiKey)) {
      return true;
    }

    return false;
  }
}

/**
 * Get cached API key data (for permission checks after validation)
 */
export function getCachedApiKeyData(apiKey: string): CachedApiKey | null {
  const cached = apiKeyCache.get(apiKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  return null;
}

/**
 * Clear API key from cache (called when key is revoked)
 */
export function invalidateApiKeyCache(apiKey: string): void {
  apiKeyCache.delete(apiKey);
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
