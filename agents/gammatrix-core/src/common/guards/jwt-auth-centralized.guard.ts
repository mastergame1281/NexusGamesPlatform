import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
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
export class JwtAuthCentralizedGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthCentralizedGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
    private readonly authServiceClient: AuthServiceClient,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    this.logger.debug(`[Guard] Checking auth for: ${request.method} ${request.url}`);

    // Check if route is marked as public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    this.logger.debug(`[Guard] Route isPublic: ${isPublic}`);

    if (isPublic) {
      this.logger.debug('[Guard] Public route - allowing access');
      return true;
    }

    // Check for internal API key (for service-to-service calls)
    const internalApiKey = request.headers['x-internal-api-key'] as string;
    const expectedApiKey = this.configService.get<string>('INTERNAL_API_KEY');

    if (internalApiKey && expectedApiKey && internalApiKey.length === expectedApiKey.length &&
        timingSafeEqual(Buffer.from(internalApiKey), Buffer.from(expectedApiKey))) {
      this.logger.debug('[Guard] Internal API key validated - allowing service access');
      // Set a service user for internal calls
      request.user = {
        sub: 'internal-service',
        tenantId: 'default',
        type: 'service',
        roles: ['service'],
      };
      return true;
    }

    const token = this.extractTokenFromHeader(request);

    if (!token) {
      this.logger.warn('No authorization token or internal API key provided');
      throw new UnauthorizedException('No authorization token provided');
    }

    try {
      // Kong validates JWT and passes claims in headers
      // Require both x-consumer-custom-id and x-kong-request-id to trust Kong headers
      // (Kong automatically sets x-kong-request-id on every proxied request)
      const kongValidated = request.headers['x-consumer-custom-id'];
      const kongRequestId = request.headers['x-kong-request-id'];

      if (kongValidated && kongRequestId) {
        // Kong has validated, extract user info from headers
        request.user = this.extractUserFromKongHeaders(request);
        return true;
      }

      // Try to validate token with auth-service first
      const validation = await this.authServiceClient.validateToken(token);

      if (validation.valid && validation.payload) {
        // Auth-service validation succeeded
        request.user = {
          sub: validation.payload.sub,
          email: validation.payload.email,
          type: validation.payload.type,
          tenantId: validation.payload.tenantId,
          roles: validation.payload.roles || [],
        };
        this.logger.debug(`Token validated via auth-service for user: ${request.user.sub}`);
        return true;
      }

      // Fallback: Try local JWT validation (for gammatrix-core generated tokens)
      try {
        this.logger.debug('Auth-service validation failed, trying local JWT validation');
        const payload = this.jwtService.verify(token, {
          secret: this.configService.get<string>('JWT_SECRET'),
        }) as JwtPayload;

        request.user = {
          sub: payload.sub,
          email: payload.email,
          type: payload.type,
          tenantId: payload.tenantId,
          roles: payload.roles || [],
        };

        this.logger.debug(`Token validated locally for user: ${request.user.sub}`);
        return true;
      } catch (localError) {
        this.logger.warn(
          `Both auth-service and local validation failed: ${validation.error || 'Invalid token'}`,
        );
        throw new UnauthorizedException('Invalid or expired token');
      }
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(`JWT validation error: ${error.message}`, error.stack);
      throw new UnauthorizedException('Token validation failed');
    }
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }

  private extractUserFromKongHeaders(request: Request): JwtPayload {
    // Kong passes JWT claims in custom headers
    return {
      sub: request.headers['x-consumer-custom-id'] as string || '',
      email: request.headers['x-consumer-username'] as string,
      type: request.headers['x-user-type'] as string,
      tenantId: request.headers['x-tenant-id'] as string || '',
      roles: (request.headers['x-user-roles'] as string)?.split(',') || [],
    };
  }
}
