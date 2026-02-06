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
  sub: string;
  email?: string;
  type?: string;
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
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    // Always allow health check endpoint (needed for K8s probes)
    if (request.url === '/health' || request.url.startsWith('/health?')) {
      return true;
    }

    // Check if route is marked as public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // Check for internal API key (for service-to-service calls)
    const internalApiKey = request.headers['x-internal-api-key'] as string;
    const expectedApiKey = this.configService.get<string>('INTERNAL_API_KEY');

    if (internalApiKey && expectedApiKey && internalApiKey === expectedApiKey) {
      const tenantIdFromHeader = request.headers['x-tenant-id'] as string;
      request.user = {
        sub: 'internal-service',
        tenantId: tenantIdFromHeader || 'default',
        type: 'service',
        roles: ['service'],
      };
      return true;
    }

    const token = this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException('No authorization token provided');
    }

    try {
      // Kong validates JWT and passes claims in headers
      const kongValidated = request.headers['x-consumer-custom-id'];

      if (kongValidated) {
        request.user = this.extractUserFromKongHeaders(request);
        return true;
      }

      // Try to validate token with auth-service first
      const validation = await this.authServiceClient.validateToken(token);

      if (validation.valid && validation.payload) {
        request.user = {
          sub: validation.payload.sub,
          email: validation.payload.email,
          type: validation.payload.type,
          tenantId: validation.payload.tenantId,
          roles: validation.payload.roles || [],
        };
        return true;
      }

      // Fallback: Try local JWT validation
      try {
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
        return true;
      } catch {
        throw new UnauthorizedException('Invalid or expired token');
      }
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(`JWT validation error: ${(error as Error).message}`);
      throw new UnauthorizedException('Token validation failed');
    }
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }

  private extractUserFromKongHeaders(request: Request): JwtPayload {
    return {
      sub: (request.headers['x-consumer-custom-id'] as string) || '',
      email: request.headers['x-consumer-username'] as string,
      tenantId: (request.headers['x-tenant-id'] as string) || '',
      roles: (request.headers['x-user-roles'] as string)?.split(',') || [],
    };
  }
}
