import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { SessionService } from '../session/session.service';
import * as crypto from 'crypto';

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

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface IntrospectionResult {
  active: boolean;
  sub?: string;
  email?: string;
  type?: string;
  tenantId?: string;
  roles?: string[];
  permissions?: string[];
  exp?: number;
  iat?: number;
}

@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly sessionService: SessionService,
  ) {}

  /**
   * Issue access and refresh tokens
   */
  async issueTokens(payload: Omit<JwtPayload, 'iat' | 'exp'>): Promise<TokenPair> {
    const accessToken = this.jwtService.sign(payload);

    const refreshPayload = { ...payload };
    const refreshToken = this.jwtService.sign(refreshPayload, {
      secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      expiresIn: this.configService.get<string>('JWT_REFRESH_EXPIRY', '14d'),
    });

    // Store refresh token in Redis
    const refreshTokenHash = this.hashToken(refreshToken);
    const expiresIn = this.getExpiresInSeconds(
      this.configService.get<string>('JWT_ACCESS_EXPIRY', '1h'),
    );

    await this.sessionService.storeRefreshToken(
      refreshTokenHash,
      payload.sub,
      payload.tenantId,
      this.getExpiresInSeconds(
        this.configService.get<string>('JWT_REFRESH_EXPIRY', '14d'),
      ),
    );

    this.logger.log(`Issued tokens for user ${payload.sub} (${payload.type})`);

    return {
      accessToken,
      refreshToken,
      expiresIn,
    };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(refreshToken: string): Promise<{ accessToken: string }> {
    try {
      // Verify refresh token
      const payload = this.jwtService.verify<JwtPayload>(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      });

      // Check if refresh token exists in Redis
      const refreshTokenHash = this.hashToken(refreshToken);
      const storedSession = await this.sessionService.getRefreshToken(refreshTokenHash);

      if (!storedSession || storedSession.userId !== payload.sub) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Issue new access token
      const newPayload: Omit<JwtPayload, 'iat' | 'exp'> = {
        sub: payload.sub,
        email: payload.email,
        type: payload.type,
        tenantId: payload.tenantId,
        roles: payload.roles,
        permissions: payload.permissions,
        mfaVerified: payload.mfaVerified,
      };

      const accessToken = this.jwtService.sign(newPayload);

      // Rotate refresh token (optional - recommended for security)
      if (this.configService.get<boolean>('ROTATE_REFRESH_TOKENS', true)) {
        await this.revokeRefreshToken(refreshToken);
        // Note: In production, you'd return a new refresh token here
      }

      this.logger.log(`Refreshed access token for user ${payload.sub}`);

      return { accessToken };
    } catch (error) {
      this.logger.warn(`Refresh token validation failed: ${error.message}`);
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  /**
   * Revoke refresh token
   */
  async revokeRefreshToken(refreshToken: string): Promise<void> {
    const refreshTokenHash = this.hashToken(refreshToken);
    await this.sessionService.deleteRefreshToken(refreshTokenHash);
    this.logger.log(`Revoked refresh token`);
  }

  /**
   * Introspect token (validate and return metadata)
   */
  async introspectToken(token: string): Promise<IntrospectionResult> {
    try {
      const payload = this.jwtService.verify<JwtPayload>(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });

      return {
        active: true,
        sub: payload.sub,
        email: payload.email,
        type: payload.type,
        tenantId: payload.tenantId,
        roles: payload.roles,
        permissions: payload.permissions,
        exp: payload.exp,
        iat: payload.iat,
      };
    } catch (error) {
      this.logger.debug(`Token introspection failed: ${error.message}`);
      return {
        active: false,
      };
    }
  }

  /**
   * Generate service token for microservice-to-microservice communication
   */
  async generateServiceToken(serviceName: string): Promise<string> {
    const payload: Omit<JwtPayload, 'iat' | 'exp'> = {
      sub: `service:${serviceName}`,
      email: `${serviceName}@internal.nexusgames`,
      type: 'service',
      tenantId: 'system',
      roles: ['service'],
      permissions: ['*:*:*'], // Full permissions for internal services
    };

    const serviceToken = this.jwtService.sign(payload, {
      expiresIn: '24h', // Service tokens expire daily
    });

    this.logger.log(`Generated service token for: ${serviceName}`);

    return serviceToken;
  }

  /**
   * Validate service token
   */
  async validateServiceToken(token: string): Promise<boolean> {
    try {
      const payload = this.jwtService.verify<JwtPayload>(token);
      return payload.type === 'service' && payload.sub.startsWith('service:');
    } catch (error) {
      return false;
    }
  }

  /**
   * Hash token for storage (security best practice)
   */
  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Convert expiry string to seconds
   */
  private getExpiresInSeconds(expiresIn: string): number {
    const match = expiresIn.match(/^(\d+)([smhd])$/);
    if (!match) return 900; // Default 15 minutes

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 3600;
      case 'd':
        return value * 86400;
      default:
        return 900;
    }
  }
}
