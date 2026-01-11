import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuthenticatedRequest } from '../guards/jwt-auth.guard';

/**
 * Interceptor for audit logging of compliance-related requests
 * GLI-19 Section 2.10 compliant
 */
@Injectable()
export class AuditLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('ComplianceAudit');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const { method, url, body, user } = request;
    const tenantId = request.headers['x-tenant-id'] || user?.tenantId || 'unknown';
    const startTime = Date.now();

    // Log sensitive operations
    const sensitiveOperations = [
      '/aml/',
      '/kyc/',
      '/screening/',
      '/responsible-gaming/',
      '/audit/',
    ];

    const isSensitive = sensitiveOperations.some((op) => url.includes(op));

    if (isSensitive) {
      this.logger.log({
        event: 'COMPLIANCE_REQUEST_START',
        method,
        url,
        userId: user?.sub || 'anonymous',
        userType: user?.type || 'unknown',
        tenantId,
        timestamp: new Date().toISOString(),
      });
    }

    return next.handle().pipe(
      tap({
        next: (response) => {
          if (isSensitive) {
            const duration = Date.now() - startTime;
            this.logger.log({
              event: 'COMPLIANCE_REQUEST_COMPLETE',
              method,
              url,
              userId: user?.sub || 'anonymous',
              tenantId,
              duration,
              status: 'SUCCESS',
              timestamp: new Date().toISOString(),
            });
          }
        },
        error: (error) => {
          if (isSensitive) {
            const duration = Date.now() - startTime;
            this.logger.warn({
              event: 'COMPLIANCE_REQUEST_ERROR',
              method,
              url,
              userId: user?.sub || 'anonymous',
              tenantId,
              duration,
              status: 'ERROR',
              errorMessage: error.message,
              timestamp: new Date().toISOString(),
            });
          }
        },
      }),
    );
  }
}
