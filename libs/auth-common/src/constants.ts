/**
 * Common authentication constants
 */

export const AUTH_HEADERS = {
  AUTHORIZATION: 'authorization',
  INTERNAL_API_KEY: 'x-internal-api-key',
  SERVICE_NAME: 'x-service-name',
  CONSUMER_ID: 'x-consumer-custom-id',
  CONSUMER_USERNAME: 'x-consumer-username',
  TENANT_ID: 'x-tenant-id',
  USER_ROLES: 'x-user-roles',
  USER_PERMISSIONS: 'x-user-permissions',
  MFA_VERIFIED: 'x-mfa-verified',
  USER_TYPE: 'x-user-type',
} as const;

export const TOKEN_TYPES = {
  ACCESS: 'access',
  REFRESH: 'refresh',
  SERVICE: 'service',
} as const;

export const DEFAULT_ROLES = {
  PLAYER: 'player',
  ADMIN: 'admin',
  AFFILIATE: 'affiliate',
  TENANT_ADMIN: 'tenant_admin',
  SUPER_ADMIN: 'super_admin',
  SERVICE: 'service',
} as const;

export const PROVIDERS = {
  GSC: 'gsc',
  STRIPE: 'stripe',
  CUSTOM_PAYMENT: 'custom-payment',
  GOOGLE: 'google',
  FACEBOOK: 'facebook',
  SAML: 'saml',
} as const;
