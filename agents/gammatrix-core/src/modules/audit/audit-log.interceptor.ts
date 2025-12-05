import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { AuditService } from './audit.service';
import { AuditAction, AuditLevel } from './entities/audit-log.entity';
import { Reflector } from '@nestjs/core';

// Decorator to skip audit logging for specific endpoints
export const SKIP_AUDIT_KEY = 'skipAudit';
export const SkipAudit = () => (target: any, key?: string, descriptor?: PropertyDescriptor) => {
  Reflect.defineMetadata(SKIP_AUDIT_KEY, true, descriptor?.value || target);
};

// Decorator to specify custom audit action
export const AUDIT_ACTION_KEY = 'auditAction';
export const AuditActionType = (action: AuditAction) =>
  (target: any, key?: string, descriptor?: PropertyDescriptor) => {
    Reflect.defineMetadata(AUDIT_ACTION_KEY, action, descriptor?.value || target);
  };

// Interface for authenticated request
interface AuthenticatedRequest {
  method: string;
  url: string;
  body: any;
  ip: string;
  headers: Record<string, string>;
  admin?: {
    id: string;
    email: string;
    tenantId: string;
  };
  user?: {
    sub: string;
    tenantId: string;
  };
  params?: Record<string, string>;
}

// Paths to skip from auditing
const SKIP_PATHS = [
  '/health',
  '/metrics',
  '/api/v1/auth/refresh',
  '/api/v1/admin/audit-logs',
  '/swagger',
  '/api-docs',
];

// Sensitive fields to redact from logs
const SENSITIVE_FIELDS = [
  'password',
  'token',
  'secret',
  'apiKey',
  'cardNumber',
  'cvv',
  'pin',
  'accessToken',
  'refreshToken',
  'authorization',
];

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditLogInterceptor.name);

  constructor(
    private readonly auditService: AuditService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const { method, url, body, headers } = request;

    // Skip GET requests (read-only)
    if (method === 'GET') {
      return next.handle();
    }

    // Skip excluded paths
    if (this.shouldSkip(url)) {
      return next.handle();
    }

    // Check for @SkipAudit decorator
    const handler = context.getHandler();
    const skipAudit = this.reflector.get<boolean>(SKIP_AUDIT_KEY, handler);
    if (skipAudit) {
      return next.handle();
    }

    const startTime = Date.now();
    const adminId = request.admin?.id || request.user?.sub;
    const tenantId = request.admin?.tenantId || request.user?.tenantId || 'default';

    // Get custom audit action if specified
    const customAction = this.reflector.get<AuditAction>(AUDIT_ACTION_KEY, handler);

    return next.handle().pipe(
      tap(async (result) => {
        // Log successful operation
        await this.logAudit({
          request,
          result,
          tenantId,
          adminId,
          startTime,
          customAction,
          level: AuditLevel.INFO,
        });
      }),
      catchError(async (error) => {
        // Log failed operation
        await this.logAudit({
          request,
          result: null,
          tenantId,
          adminId,
          startTime,
          customAction,
          level: AuditLevel.ERROR,
          error,
        });
        throw error;
      }),
    );
  }

  private shouldSkip(url: string): boolean {
    return SKIP_PATHS.some((path) => url.includes(path));
  }

  private async logAudit(params: {
    request: AuthenticatedRequest;
    result: any;
    tenantId: string;
    adminId?: string;
    startTime: number;
    customAction?: AuditAction;
    level: AuditLevel;
    error?: Error;
  }): Promise<void> {
    const { request, result, tenantId, adminId, startTime, customAction, level, error } = params;
    const { method, url, body, headers, params: routeParams } = request;

    try {
      const action = customAction || this.mapMethodToAction(method, url);
      const entityType = this.extractEntityType(url);
      const entityId = this.extractEntityId(url, routeParams, result);
      const playerId = this.extractPlayerId(url, routeParams, body, result);

      // Calculate changes (for updates)
      const changes = this.computeChanges(body, result);

      await this.auditService.log({
        tenantId,
        action,
        level,
        entityType,
        entityId: entityId || 'unknown',
        playerId: playerId || undefined,
        adminId,
        oldValues: null, // Would need to fetch before state for updates
        newValues: this.sanitizeData(result?.data || result),
        ipAddress: this.extractIp(request),
        userAgent: headers['user-agent'],
        description: error ? `Failed: ${error.message}` : undefined,
        metadata: {
          method,
          path: url,
          duration: Date.now() - startTime,
          requestBody: this.sanitizeData(body),
          statusCode: error ? (error as any).status || 500 : 200,
          ...(error && { error: error.message, stack: error.stack }),
        },
      });

      this.logger.debug(`Audit logged: ${action} on ${entityType}/${entityId}`);
    } catch (logError) {
      // Don't fail the request if audit logging fails
      this.logger.error(`Failed to write audit log: ${logError.message}`);
    }
  }

  private mapMethodToAction(method: string, url: string): AuditAction {
    const urlLower = url.toLowerCase();

    // Player-related actions
    if (urlLower.includes('/player')) {
      if (method === 'POST') return AuditAction.PLAYER_CREATED;
      if (method === 'PUT' || method === 'PATCH') return AuditAction.PLAYER_UPDATED;
      if (method === 'DELETE') return AuditAction.PLAYER_DELETED;
      if (urlLower.includes('suspend')) return AuditAction.PLAYER_SUSPENDED;
      if (urlLower.includes('reactivate')) return AuditAction.PLAYER_REACTIVATED;
    }

    // Auth actions
    if (urlLower.includes('/login')) return AuditAction.PLAYER_LOGIN;
    if (urlLower.includes('/logout')) return AuditAction.PLAYER_LOGOUT;

    // Wallet actions
    if (urlLower.includes('/wallet')) {
      if (method === 'POST') return AuditAction.WALLET_CREATED;
      if (urlLower.includes('credit') || urlLower.includes('debit')) {
        return AuditAction.WALLET_BALANCE_UPDATED;
      }
    }

    // Transaction actions
    if (urlLower.includes('/transaction')) {
      if (method === 'POST') return AuditAction.TRANSACTION_CREATED;
      if (urlLower.includes('complete')) return AuditAction.TRANSACTION_COMPLETED;
      if (urlLower.includes('fail')) return AuditAction.TRANSACTION_FAILED;
      if (urlLower.includes('reverse')) return AuditAction.TRANSACTION_REVERSED;
    }

    // KYC actions
    if (urlLower.includes('/kyc')) {
      if (urlLower.includes('upload')) return AuditAction.KYC_DOCUMENT_UPLOADED;
      if (urlLower.includes('verify') || urlLower.includes('approve')) return AuditAction.KYC_VERIFIED;
      if (urlLower.includes('reject')) return AuditAction.KYC_REJECTED;
    }

    // Default to admin action
    return AuditAction.ADMIN_ACTION;
  }

  private extractEntityType(url: string): string {
    const parts = url.split('/').filter(Boolean);

    // Skip common prefixes and find entity type
    const skipWords = ['api', 'v1', 'v2', 'admin', 'internal'];
    const entityPart = parts.find((p) =>
      !skipWords.includes(p.toLowerCase()) && !this.isUuid(p) && !this.isNumeric(p)
    );

    if (!entityPart) return 'UNKNOWN';

    // Convert plural to singular and uppercase
    return entityPart
      .replace(/s$/, '')
      .replace(/-/g, '_')
      .toUpperCase();
  }

  private extractEntityId(
    url: string,
    params?: Record<string, string>,
    result?: any,
  ): string | null {
    // Try to get from route params
    if (params?.id) return params.id;
    if (params?.playerId) return params.playerId;
    if (params?.walletId) return params.walletId;

    // Try to get from URL path
    const parts = url.split('/').filter(Boolean);
    const uuidPart = parts.find((p) => this.isUuid(p));
    if (uuidPart) return uuidPart;

    // Try to get from result
    return result?.data?.id || result?.id || null;
  }

  private extractPlayerId(
    url: string,
    params?: Record<string, string>,
    body?: any,
    result?: any,
  ): string | null {
    // Check if URL is player-related
    if (url.toLowerCase().includes('/player')) {
      return params?.playerId || params?.id || body?.playerId || result?.data?.id || null;
    }

    // Check body for playerId
    return body?.playerId || null;
  }

  private extractIp(request: AuthenticatedRequest): string {
    return (
      request.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      request.headers['x-real-ip'] ||
      request.ip ||
      'unknown'
    );
  }

  private sanitizeData(data: any): any {
    if (!data) return null;
    if (typeof data !== 'object') return data;

    const sanitized = Array.isArray(data) ? [...data] : { ...data };

    const sanitizeObject = (obj: any): any => {
      if (!obj || typeof obj !== 'object') return obj;

      const result = Array.isArray(obj) ? [] : {};

      for (const key in obj) {
        if (SENSITIVE_FIELDS.some((field) => key.toLowerCase().includes(field.toLowerCase()))) {
          (result as any)[key] = '[REDACTED]';
        } else if (typeof obj[key] === 'object' && obj[key] !== null) {
          (result as any)[key] = sanitizeObject(obj[key]);
        } else {
          (result as any)[key] = obj[key];
        }
      }

      return result;
    };

    return sanitizeObject(sanitized);
  }

  private computeChanges(before: any, after: any): Array<{ field: string; oldValue: any; newValue: any }> {
    if (!before || !after) return [];

    const changes: Array<{ field: string; oldValue: any; newValue: any }> = [];

    // Compare top-level fields
    for (const key in before) {
      if (before[key] !== after[key]) {
        changes.push({
          field: key,
          oldValue: before[key],
          newValue: after[key],
        });
      }
    }

    return changes;
  }

  private isUuid(str: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(str);
  }

  private isNumeric(str: string): boolean {
    return /^\d+$/.test(str);
  }
}
