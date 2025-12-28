import { SecurityEventType, ThreatLevel, RemediationStatus } from '../enums/security-event-type.enum';
import {
  CreateSecurityAuditDto,
  QuerySecurityAuditDto,
  UpdateRemediationDto,
  SecurityAuditLogResponse,
} from '../dto/create-security-audit.dto';

/**
 * Interface for SecurityAuditService
 * Implementations should be ORM-specific (Prisma, TypeORM, etc.)
 */
export interface ISecurityAuditService {
  /**
   * Log a security event
   */
  log(data: CreateSecurityAuditDto): Promise<SecurityAuditLogResponse>;

  /**
   * Quick log helper for common security events
   */
  logAuthFailure(
    tenantId: string,
    userId: string | undefined,
    ipAddress: string,
    reason: string,
    metadata?: Record<string, any>,
  ): Promise<SecurityAuditLogResponse>;

  logUnauthorizedAccess(
    tenantId: string,
    userId: string | undefined,
    resource: string,
    ipAddress: string,
    metadata?: Record<string, any>,
  ): Promise<SecurityAuditLogResponse>;

  logSuspiciousActivity(
    tenantId: string,
    userId: string | undefined,
    description: string,
    threatLevel: ThreatLevel,
    metadata?: Record<string, any>,
  ): Promise<SecurityAuditLogResponse>;

  logBruteForceAttempt(
    tenantId: string,
    ipAddress: string,
    failedAttempts: number,
    isBlocked: boolean,
    blockDuration?: number,
  ): Promise<SecurityAuditLogResponse>;

  logCrossTenantAttempt(
    tenantId: string,
    userId: string,
    targetTenantId: string,
    resource: string,
    ipAddress: string,
  ): Promise<SecurityAuditLogResponse>;

  /**
   * Query security audit logs
   */
  findAll(query: QuerySecurityAuditDto): Promise<{
    data: SecurityAuditLogResponse[];
    total: number;
    limit: number;
    offset: number;
  }>;

  /**
   * Get a single security audit log by ID
   */
  findOne(tenantId: string, id: string): Promise<SecurityAuditLogResponse | null>;

  /**
   * Update remediation status
   */
  updateRemediation(
    tenantId: string,
    id: string,
    data: UpdateRemediationDto,
  ): Promise<SecurityAuditLogResponse>;

  /**
   * Get security statistics for a tenant
   */
  getStats(
    tenantId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<{
    totalEvents: number;
    byEventType: Record<SecurityEventType, number>;
    byThreatLevel: Record<ThreatLevel, number>;
    byRemediationStatus: Record<RemediationStatus, number>;
    blockedIps: number;
    topAttackers: Array<{ ipAddress: string; count: number }>;
  }>;

  /**
   * Get recent critical events for alerting
   */
  getRecentCriticalEvents(
    tenantId: string,
    limit?: number,
  ): Promise<SecurityAuditLogResponse[]>;

  /**
   * Check if an IP is currently blocked
   */
  isIpBlocked(tenantId: string, ipAddress: string): Promise<boolean>;

  /**
   * Get failed attempt count for rate limiting
   */
  getFailedAttemptCount(
    tenantId: string,
    identifier: string, // IP or userId
    eventType: SecurityEventType,
    windowMinutes: number,
  ): Promise<number>;
}

/**
 * Token for dependency injection
 */
export const SECURITY_AUDIT_SERVICE = 'SECURITY_AUDIT_SERVICE';
