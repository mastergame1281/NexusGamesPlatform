import axios from 'axios';
import { config } from '../config';
import { logger } from '../utils/logger';
import jwt from 'jsonwebtoken';

export interface OAuthToken {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

export interface OAuthUser {
  id: string;
  email: string;
  name: string;
  picture?: string;
  roles?: string[];
  permissions?: string[];
}

export interface TokenIntrospection {
  active: boolean;
  scope?: string;
  client_id?: string;
  username?: string;
  token_type?: string;
  exp?: number;
  iat?: number;
  sub?: string;
}

/**
 * OAuth 2.0 Service
 * Handles OAuth flows and token management
 */
export class OAuthService {
  private clientId: string;
  private clientSecret: string;
  private issuerUrl: string;
  private tokenCache: Map<string, { token: OAuthToken; expiresAt: number }> = new Map();

  constructor() {
    this.clientId = config.auth.oauth.clientId;
    this.clientSecret = config.auth.oauth.clientSecret;
    this.issuerUrl = config.auth.oauth.issuerUrl;
  }

  /**
   * Exchange authorization code for access token
   */
  async exchangeCodeForToken(
    code: string,
    redirectUri: string
  ): Promise<OAuthToken> {
    try {
      const response = await axios.post(
        `${this.issuerUrl}/oauth/token`,
        {
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          client_id: this.clientId,
          client_secret: this.clientSecret,
        },
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        }
      );

      logger.info('Access token obtained from authorization code');
      return response.data;
    } catch (error: any) {
      logger.error('Failed to exchange code for token', error);
      throw new Error('Token exchange failed');
    }
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(refreshToken: string): Promise<OAuthToken> {
    try {
      const response = await axios.post(
        `${this.issuerUrl}/oauth/token`,
        {
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: this.clientId,
          client_secret: this.clientSecret,
        },
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        }
      );

      logger.info('Access token refreshed');
      return response.data;
    } catch (error: any) {
      logger.error('Failed to refresh token', error);
      throw new Error('Token refresh failed');
    }
  }

  /**
   * Client Credentials Flow (for machine-to-machine)
   */
  async getClientCredentialsToken(scope?: string): Promise<OAuthToken> {
    // Check cache first
    const cacheKey = `client_credentials:${scope || 'default'}`;
    const cached = this.tokenCache.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      logger.debug('Using cached client credentials token');
      return cached.token;
    }

    try {
      const response = await axios.post(
        `${this.issuerUrl}/oauth/token`,
        {
          grant_type: 'client_credentials',
          client_id: this.clientId,
          client_secret: this.clientSecret,
          scope,
        },
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        }
      );

      const token: OAuthToken = response.data;

      // Cache the token (expires 5 minutes before actual expiry for safety)
      this.tokenCache.set(cacheKey, {
        token,
        expiresAt: Date.now() + (token.expires_in - 300) * 1000,
      });

      logger.info('Client credentials token obtained', { scope });
      return token;
    } catch (error: any) {
      logger.error('Failed to get client credentials token', error);
      throw new Error('Client credentials flow failed');
    }
  }

  /**
   * Introspect token to validate and get metadata
   */
  async introspectToken(token: string): Promise<TokenIntrospection> {
    try {
      const response = await axios.post(
        `${this.issuerUrl}/oauth/introspect`,
        {
          token,
          client_id: this.clientId,
          client_secret: this.clientSecret,
        },
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        }
      );

      return response.data;
    } catch (error: any) {
      logger.error('Token introspection failed', error);
      throw new Error('Token introspection failed');
    }
  }

  /**
   * Validate OAuth token (introspect or JWT verify)
   */
  async validateToken(token: string): Promise<boolean> {
    try {
      // Try JWT verification first (faster)
      if (this.issuerUrl) {
        // In production, you'd fetch JWKS from issuer and verify
        // For now, just introspect
        const introspection = await this.introspectToken(token);
        return introspection.active;
      }

      // Fallback to introspection
      const introspection = await this.introspectToken(token);
      return introspection.active;
    } catch (error) {
      logger.error('Token validation failed', error);
      return false;
    }
  }

  /**
   * Get user info from access token
   */
  async getUserInfo(accessToken: string): Promise<OAuthUser> {
    try {
      const response = await axios.get(`${this.issuerUrl}/oauth/userinfo`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      return {
        id: response.data.sub,
        email: response.data.email,
        name: response.data.name,
        picture: response.data.picture,
        roles: response.data.roles || [],
        permissions: response.data.permissions || [],
      };
    } catch (error: any) {
      logger.error('Failed to get user info', error);
      throw new Error('Failed to get user info');
    }
  }

  /**
   * Revoke token
   */
  async revokeToken(token: string): Promise<void> {
    try {
      await axios.post(
        `${this.issuerUrl}/oauth/revoke`,
        {
          token,
          client_id: this.clientId,
          client_secret: this.clientSecret,
        },
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        }
      );

      logger.info('Token revoked');
    } catch (error: any) {
      logger.error('Failed to revoke token', error);
      throw new Error('Token revocation failed');
    }
  }

  /**
   * Generate authorization URL for OAuth flow
   */
  getAuthorizationUrl(
    redirectUri: string,
    scope: string = 'openid profile email',
    state?: string
  ): string {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri: redirectUri,
      scope,
      ...(state && { state }),
    });

    return `${this.issuerUrl}/oauth/authorize?${params.toString()}`;
  }

  /**
   * Clear token cache
   */
  clearCache(): void {
    this.tokenCache.clear();
    logger.info('OAuth token cache cleared');
  }
}
