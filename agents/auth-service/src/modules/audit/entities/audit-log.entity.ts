import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

/**
 * GLI-19 §2.10 Compliant Audit Events for Authentication Service
 */
export enum AuthAuditAction {
  // Authentication Events
  LOGIN_SUCCESS = 'LOGIN_SUCCESS',
  LOGIN_FAILURE = 'LOGIN_FAILURE',
  LOGOUT = 'LOGOUT',
  TOKEN_REFRESHED = 'TOKEN_REFRESHED',
  TOKEN_REVOKED = 'TOKEN_REVOKED',
  SESSION_EXPIRED = 'SESSION_EXPIRED',
  SESSION_TERMINATED = 'SESSION_TERMINATED',

  // MFA Events
  MFA_ENABLED = 'MFA_ENABLED',
  MFA_DISABLED = 'MFA_DISABLED',
  MFA_VERIFIED = 'MFA_VERIFIED',
  MFA_FAILED = 'MFA_FAILED',
  MFA_RECOVERY_USED = 'MFA_RECOVERY_USED',

  // Password Events
  PASSWORD_CHANGED = 'PASSWORD_CHANGED',
  PASSWORD_RESET_REQUESTED = 'PASSWORD_RESET_REQUESTED',
  PASSWORD_RESET_COMPLETED = 'PASSWORD_RESET_COMPLETED',

  // Account Events
  ACCOUNT_CREATED = 'ACCOUNT_CREATED',
  ACCOUNT_UPDATED = 'ACCOUNT_UPDATED',
  ACCOUNT_SUSPENDED = 'ACCOUNT_SUSPENDED',
  ACCOUNT_REACTIVATED = 'ACCOUNT_REACTIVATED',
  ACCOUNT_DELETED = 'ACCOUNT_DELETED',

  // KYC Events
  KYC_INITIATED = 'KYC_INITIATED',
  KYC_DOCUMENT_UPLOADED = 'KYC_DOCUMENT_UPLOADED',
  KYC_VERIFIED = 'KYC_VERIFIED',
  KYC_REJECTED = 'KYC_REJECTED',
  KYC_EXPIRED = 'KYC_EXPIRED',

  // RBAC Events
  ROLE_ASSIGNED = 'ROLE_ASSIGNED',
  ROLE_REVOKED = 'ROLE_REVOKED',
  PERMISSION_GRANTED = 'PERMISSION_GRANTED',
  PERMISSION_REVOKED = 'PERMISSION_REVOKED',

  // OAuth Events
  OAUTH_LINKED = 'OAUTH_LINKED',
  OAUTH_UNLINKED = 'OAUTH_UNLINKED',

  // Security Events
  SUSPICIOUS_LOGIN = 'SUSPICIOUS_LOGIN',
  BRUTE_FORCE_DETECTED = 'BRUTE_FORCE_DETECTED',
  IP_BLOCKED = 'IP_BLOCKED',
  DEVICE_TRUSTED = 'DEVICE_TRUSTED',
  DEVICE_REVOKED = 'DEVICE_REVOKED',

  // Admin Events
  ADMIN_LOGIN = 'ADMIN_LOGIN',
  ADMIN_ACTION = 'ADMIN_ACTION',
  SYSTEM_CONFIG_CHANGED = 'SYSTEM_CONFIG_CHANGED',
}

export enum AuditLevel {
  INFO = 'INFO',
  WARNING = 'WARNING',
  ERROR = 'ERROR',
  CRITICAL = 'CRITICAL',
}

/**
 * GLI-19 §2.10 Compliant Audit Log Entity
 * All significant events must be logged with full context for regulatory compliance
 */
@Entity('auth_audit_logs')
@Index(['tenantId', 'createdAt'])
@Index(['userId', 'createdAt'])
@Index(['action', 'createdAt'])
@Index(['requestId'])
@Index(['ipAddress', 'createdAt'])
export class AuthAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ type: 'enum', enum: AuthAuditAction })
  action: AuthAuditAction;

  @Column({ type: 'enum', enum: AuditLevel, default: AuditLevel.INFO })
  level: AuditLevel;

  @Column({ name: 'user_id', nullable: true })
  @Index()
  userId: string;

  @Column({ name: 'user_type', nullable: true })
  userType: string; // 'player', 'admin', 'affiliate', 'system'

  @Column({ name: 'target_user_id', nullable: true })
  targetUserId: string; // For admin actions on other users

  @Column({ name: 'request_id', nullable: true })
  requestId: string; // For tracing across services

  @Column({ name: 'session_id', nullable: true })
  sessionId: string;

  @Column({ type: 'inet', name: 'ip_address', nullable: true })
  ipAddress: string;

  @Column({ name: 'user_agent', nullable: true, type: 'text' })
  userAgent: string;

  @Column({ nullable: true })
  country: string;

  @Column({ nullable: true })
  city: string;

  @Column({ type: 'jsonb', nullable: true, name: 'previous_state' })
  previousState: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true, name: 'new_state' })
  newState: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true, type: 'text' })
  description: string;

  @Column({ name: 'error_code', nullable: true })
  errorCode: string;

  @Column({ name: 'error_message', nullable: true, type: 'text' })
  errorMessage: string;

  @Column({ name: 'success', default: true })
  success: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
