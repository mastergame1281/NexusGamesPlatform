import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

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

    // Check for internal API key first
    const internalApiKey = request.headers['x-internal-api-key'] as string;
    if (internalApiKey) {
      const validKey = this.configService.get<string>('compliance.internalApiKey');
      if (internalApiKey === validKey) {
        // Create a service user for internal requests
        request.user = {
          sub: 'internal-service',
          email: 'internal@compliance-engine.svc',
          type: 'service',
          tenantId: (request.headers['x-tenant-id'] as string) || 'default',
          roles: ['service'],
          permissions: ['*'],
        };
        return true;
      }
      throw new UnauthorizedException('Invalid internal API key');
    }

    const token = this.extractTokenFromHeader(request);

    if (!token) {
      this.logger.warn('No authorization token provided');
      throw new UnauthorizedException('No authorization token provided');
    }

    try {
      // Check if Kong has already validated the JWT (production)
      const kongValidated = request.headers['x-consumer-custom-id'];

      if (kongValidated) {
        // Kong has validated, extract user info from Kong headers
        request.user = this.extractUserFromKongHeaders(request);
        this.logger.debug(`Kong-validated request for user: ${request.user.sub}`);
      } else {
        // Fallback: validate JWT ourselves (development/internal)
        const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
          secret: this.configService.get<string>('compliance.jwt.secret'),
        });

        request.user = payload;
        this.logger.debug(`Self-validated JWT for user: ${payload.sub}`);
      }

      // Validate tenant isolation
      this.validateTenantAccess(request);

      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw error;
      }
      this.logger.warn(`JWT validation failed: ${error.message}`);
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  private validateTenantAccess(request: AuthenticatedRequest): void {
    const headerTenantId = request.headers['x-tenant-id'] as string;
    const jwtTenantId = request.user.tenantId;

    if (!headerTenantId) {
      return;
    }

    // Super admins and service accounts can access any tenant
    if (jwtTenantId === 'default' || request.user.type === 'service') {
      return;
    }

    if (jwtTenantId !== headerTenantId) {
      this.logger.warn(
        `Tenant mismatch: JWT tenant=${jwtTenantId}, header tenant=${headerTenantId}, user=${request.user.sub}`,
      );
      throw new ForbiddenException({
        message: 'Access denied: tenant mismatch',
        code: 'TENANT_MISMATCH',
      });
    }
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }

  private extractUserFromKongHeaders(request: Request): JwtPayload {
    const rolesHeader = request.headers['x-user-roles'] as string;
    const permissionsHeader = request.headers['x-user-permissions'] as string;

    return {
      sub: (request.headers['x-consumer-custom-id'] as string) || '',
      email: (request.headers['x-consumer-username'] as string) || '',
      type: (request.headers['x-user-type'] as any) || 'player',
      tenantId: (request.headers['x-tenant-id'] as string) || '',
      roles: rolesHeader ? rolesHeader.split(',') : [],
      permissions: permissionsHeader ? permissionsHeader.split(',') : [],
      mfaVerified: request.headers['x-mfa-verified'] === 'true',
    };
  }
}
