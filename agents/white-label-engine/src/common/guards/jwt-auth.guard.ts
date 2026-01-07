import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthServiceClient } from '../../clients/auth-service.client';

export interface JwtPayload {
  sub: string;        // Player/User UUID
  email?: string;
  type?: string;      // User type: player, admin, affiliate, service
  tenantId: string;
  roles?: string[];
  iat?: number;
  exp?: number;
}

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
    private readonly authServiceClient: AuthServiceClient,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Check if route is marked as public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    // Check for internal service-to-service API key
    const internalApiKey = request.headers['x-internal-api-key'] as string;
    const expectedApiKey = this.configService.get<string>('INTERNAL_API_KEY')
      || 'nexusgames-internal-service-key-2024-secure';

    if (internalApiKey && internalApiKey === expectedApiKey) {
      request.user = {
        sub: 'internal-service',
        type: 'service',
        tenantId: request.headers['x-tenant-id'] as string || '*',
        roles: ['service', 'admin'],
        permissions: ['*:*:global'],
      } as any;
      this.logger.debug('Internal service authenticated via API key');
      return true;
    }

    const token = this.extractTokenFromHeader(request);

    if (!token) {
      // Enhanced logging for debugging intermittent auth issues
      const hasAuthHeader = Object.keys(request.headers).some(
        key => key.toLowerCase() === 'authorization'
      );
      this.logger.warn({
        message: 'No authorization token provided',
        hasAuthHeader,
        headerKeys: Object.keys(request.headers).join(','),
        path: request.path,
        method: request.method,
      });
      throw new UnauthorizedException('No authorization token provided');
    }

    try {
      // Kong validates JWT and passes claims in headers
      // Check if Kong has already validated (X-Consumer-Custom-ID header)
      const kongValidated = request.headers['x-consumer-custom-id'];

      if (kongValidated && this.isValidKongRequest(request)) {
        // Kong has validated and request is from trusted source
        request.user = this.extractUserFromKongHeaders(request);
        return true;
      } else if (kongValidated) {
        // Kong header present but request not from trusted source - potential forgery
        this.logger.warn(`Untrusted Kong header from IP: ${request.ip}`);
        // Fall through to normal JWT validation
      }

      // Validate token with auth-service
      const validation = await this.authServiceClient.validateToken(token);

      if (!validation.valid || !validation.payload) {
        this.logger.warn(
          `Token validation failed: ${validation.error || 'Invalid token'}`,
        );
        throw new UnauthorizedException(
          validation.error || 'Invalid or expired token',
        );
      }

      // Set user from validated payload
      request.user = {
        sub: validation.payload.sub,
        email: validation.payload.email,
        type: validation.payload.type,
        tenantId: validation.payload.tenantId,
        roles: validation.payload.roles || [],
      };

      this.logger.debug(`Token validated for user: ${request.user.sub}`);
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(`JWT validation error: ${error.message}`, error.stack);
      throw new UnauthorizedException('Token validation failed');
    }
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    // Defensive header access - case-insensitive search to avoid timing issues
    const authHeader = Object.entries(request.headers)
      .find(([key]) => key.toLowerCase() === 'authorization')?.[1] as string;

    if (!authHeader) {
      return undefined;
    }

    // Validate Bearer format
    if (!authHeader.startsWith('Bearer ')) {
      this.logger.debug(`Invalid auth header format: ${authHeader.substring(0, 20)}...`);
      return undefined;
    }

    return authHeader.substring(7);
  }

  private extractUserFromKongHeaders(request: Request): JwtPayload {
    // Kong passes JWT claims in custom headers
    return {
      sub: request.headers['x-consumer-custom-id'] as string || '',
      email: request.headers['x-consumer-username'] as string,
      tenantId: request.headers['x-tenant-id'] as string || '',
      roles: (request.headers['x-user-roles'] as string)?.split(',') || [],
    };
  }

  /**
   * Validate that Kong headers came from a trusted source
   * Prevents header forgery attacks where external clients add Kong headers
   */
  private isValidKongRequest(request: Request): boolean {
    // Get client IP - handle proxy scenarios
    const clientIp = request.ip ||
      (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      request.socket?.remoteAddress;

    // Get trusted Kong IPs from config
    const kongInternalIps = this.configService.get<string>('KONG_INTERNAL_IPS', '');

    if (!kongInternalIps) {
      // No trusted IPs configured - require Kong signature header as fallback
      const kongSignature = request.headers['x-kong-request-signature'];
      const kongSecret = this.configService.get<string>('KONG_SHARED_SECRET', '');

      if (kongSignature && kongSecret) {
        // Verify HMAC signature (implementation would depend on Kong setup)
        return this.verifyKongSignature(request, kongSignature as string, kongSecret);
      }

      // No validation configured - log warning and reject for safety
      this.logger.warn('Kong header validation not configured - rejecting untrusted headers');
      return false;
    }

    // Check if request came from trusted internal IP
    const trustedIps = kongInternalIps.split(',').map(ip => ip.trim());
    const isTrusted = trustedIps.some(trustedIp => {
      if (trustedIp.includes('/')) {
        // CIDR notation - simple prefix check
        const [network, bits] = trustedIp.split('/');
        const prefixLength = Math.ceil(parseInt(bits) / 8);
        return clientIp?.startsWith(network.split('.').slice(0, prefixLength).join('.'));
      }
      return clientIp === trustedIp;
    });

    return isTrusted;
  }

  /**
   * Verify Kong request signature (if HMAC signing is configured)
   */
  private verifyKongSignature(request: Request, signature: string, secret: string): boolean {
    // This would implement HMAC verification based on Kong plugin configuration
    // For now, return false - proper implementation depends on Kong setup
    // Example: verify HMAC-SHA256 of request path + timestamp
    return false;
  }
}
