import { SecurityEventType, ThreatLevel, RemediationStatus } from '../enums/security-event-type.enum';

/**
 * DTO for creating a security audit log entry
 * Used across all services for consistent security event logging
 */
export interface CreateSecurityAuditDto {
  // Required fields
  tenantId: string;
  eventType: SecurityEventType;

  // Threat classification
  threatLevel?: ThreatLevel;

  // Actor information
  userId?: string;
  affiliateId?: string;
  actorType?: 'user' | 'admin' | 'affiliate' | 'system' | 'api' | 'unknown';

  // Target information
  targetResource?: string;
  targetEntityType?: string;
  targetEntityId?: string;

  // Request context
  ipAddress?: string;
  userAgent?: string;
  country?: string;
  city?: string;
  requestId?: string;
  sessionId?: string;

  // Security details
  attackSignature?: string;
  failedAttempts?: number;
  isBlocked?: boolean;
  blockDuration?: number; // in seconds

  // Evidence
  rawPayload?: string;
  headers?: Record<string, any>;
  metadata?: Record<string, any>;

  // Description
  description?: string;

  // Service origin
  serviceName?: string;
}

/**
 * DTO for querying security audit logs
 */
export interface QuerySecurityAuditDto {
  tenantId: string;
  eventType?: SecurityEventType;
  threatLevel?: ThreatLevel;
  remediationStatus?: RemediationStatus;
  userId?: string;
  affiliateId?: string;
  ipAddress?: string;
  isBlocked?: boolean;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
  orderBy?: 'createdAt' | 'threatLevel';
  orderDirection?: 'asc' | 'desc';
}

/**
 * DTO for updating remediation status
 */
export interface UpdateRemediationDto {
  remediationStatus: RemediationStatus;
  resolvedBy?: string;
  resolution?: string;
}

/**
 * Response DTO for security audit log
 */
export interface SecurityAuditLogResponse {
  id: string;
  tenantId: string;
  eventType: SecurityEventType;
  threatLevel: ThreatLevel;
  userId?: string;
  affiliateId?: string;
  actorType?: string;
  targetResource?: string;
  targetEntityType?: string;
  targetEntityId?: string;
  ipAddress?: string;
  userAgent?: string;
  country?: string;
  city?: string;
  requestId?: string;
  sessionId?: string;
  attackSignature?: string;
  failedAttempts: number;
  isBlocked: boolean;
  blockDuration?: number;
  rawPayload?: string;
  headers?: Record<string, any>;
  metadata?: Record<string, any>;
  remediationStatus: RemediationStatus;
  resolvedBy?: string;
  resolvedAt?: Date;
  resolution?: string;
  description?: string;
  serviceName?: string;
  createdAt: Date;
  updatedAt: Date;
}
