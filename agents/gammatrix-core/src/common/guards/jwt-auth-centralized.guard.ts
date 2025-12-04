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
    this.logger.log(`[Guard] Checking auth for: ${request.method} ${request.url}`);

    // Check if route is marked as public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    this.logger.log(`[Guard] Route isPublic: ${isPublic}`);

    if (isPublic) {
      this.logger.log('[Guard] Public route - allowing access');
      return true;
    }

    const token = this.extractTokenFromHeader(request);

    if (!token) {
      this.logger.warn('No authorization token provided');
      throw new UnauthorizedException('No authorization token provided');
    }

    try {
      // Kong validates JWT and passes claims in headers
      // Check if Kong has already validated (X-Consumer-Custom-ID header)
      const kongValidated = request.headers['x-consumer-custom-id'];

      if (kongValidated) {
        // Kong has validated, extract user info from headers
        request.user = this.extractUserFromKongHeaders(request);
        return true;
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
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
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
}
