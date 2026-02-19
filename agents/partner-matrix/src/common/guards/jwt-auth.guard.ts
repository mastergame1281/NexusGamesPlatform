import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
  Inject,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ModuleRef } from '@nestjs/core';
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
  private authServiceClient: AuthServiceClient | null = null;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
    private readonly moduleRef: ModuleRef,
  ) {}

  private getAuthServiceClient(): AuthServiceClient {
    if (!this.authServiceClient) {
      try {
        this.authServiceClient = this.moduleRef.get(AuthServiceClient, { strict: false });
      } catch (e) {
        this.logger.warn('AuthServiceClient not available, using local JWT validation');
      }
    }
    return this.authServiceClient!;
  }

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

      // Try auth-service validation first
      const authClient = this.getAuthServiceClient();
      if (authClient) {
        try {
          const validation = await authClient.validateToken(token);

          if (validation.valid && validation.payload) {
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
        } catch (authError) {
          this.logger.warn(`Auth-service validation failed, falling back to local: ${authError.message}`);
        }
      }

      // Fallback: Local JWT validation
      const secret = this.configService.get<string>('JWT_SECRET');
      if (!secret) {
        this.logger.error('JWT_SECRET environment variable is not set');
        return false;
      }
      const payload = await this.jwtService.verifyAsync(token, { secret });

      request.user = {
        sub: payload.sub,
        email: payload.email,
        type: payload.type,
        tenantId: payload.tenantId || 'default',
        roles: payload.roles || [],
      };

      this.logger.debug(`Token validated locally for user: ${request.user.sub}`);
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
