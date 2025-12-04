/**
 * Standard JWT Payload across all services
 */
export interface JwtPayload {
  sub: string;
  email: string;
  type: 'player' | 'admin' | 'affiliate' | 'service';
  tenantId: string;
  roles?: string[];
  permissions?: string[];
  mfaVerified?: boolean;
  iat?: number;
  exp?: number;
}

/**
 * Authentication response
 */
export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/**
 * User types
 */
export enum UserType {
  PLAYER = 'player',
  ADMIN = 'admin',
  AFFILIATE = 'affiliate',
  SERVICE = 'service',
}

/**
 * Permission format: resource:action:scope
 */
export type Permission = string;

/**
 * Scope levels for permissions
 */
export enum PermissionScope {
  OWN = 'own',
  TENANT = 'tenant',
  GLOBAL = 'global',
}

/**
 * Provider verification result
 */
export interface ProviderVerificationResult {
  valid: boolean;
  providerId?: string;
  metadata?: Record<string, any>;
  error?: string;
}
