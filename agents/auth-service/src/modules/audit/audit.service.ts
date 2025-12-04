import { Injectable, Logger } from '@nestjs/common';

export interface AuditLogEntry {
  eventType: string;
  userId?: string;
  tenantId?: string;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, any>;
  timestamp: Date;
}

/**
 * Audit Service
 * Logs security-related events for compliance and monitoring
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  /**
   * Log security event
   */
  async logEvent(entry: AuditLogEntry): Promise<void> {
    // TODO: Store in database or send to logging service
    this.logger.log(
      `[AUDIT] ${entry.eventType} - User: ${entry.userId || 'N/A'} - Tenant: ${entry.tenantId || 'N/A'}`,
    );
  }

  /**
   * Log login attempt
   */
  async logLoginAttempt(
    userId: string,
    success: boolean,
    ip: string,
    userAgent: string,
  ): Promise<void> {
    await this.logEvent({
      eventType: success ? 'LOGIN_SUCCESS' : 'LOGIN_FAILURE',
      userId,
      ip,
      userAgent,
      timestamp: new Date(),
    });
  }

  /**
   * Log MFA event
   */
  async logMfaEvent(userId: string, eventType: 'ENROLL' | 'VERIFY' | 'DISABLE'): Promise<void> {
    await this.logEvent({
      eventType: `MFA_${eventType}`,
      userId,
      timestamp: new Date(),
    });
  }
}
