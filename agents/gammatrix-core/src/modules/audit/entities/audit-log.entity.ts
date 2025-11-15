import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

export enum AuditAction {
  // Player actions
  PLAYER_CREATED = 'PLAYER_CREATED',
  PLAYER_UPDATED = 'PLAYER_UPDATED',
  PLAYER_DELETED = 'PLAYER_DELETED',
  PLAYER_LOGIN = 'PLAYER_LOGIN',
  PLAYER_LOGOUT = 'PLAYER_LOGOUT',
  PLAYER_SUSPENDED = 'PLAYER_SUSPENDED',
  PLAYER_REACTIVATED = 'PLAYER_REACTIVATED',

  // Wallet actions
  WALLET_CREATED = 'WALLET_CREATED',
  WALLET_BALANCE_UPDATED = 'WALLET_BALANCE_UPDATED',

  // Transaction actions
  TRANSACTION_CREATED = 'TRANSACTION_CREATED',
  TRANSACTION_COMPLETED = 'TRANSACTION_COMPLETED',
  TRANSACTION_FAILED = 'TRANSACTION_FAILED',
  TRANSACTION_REVERSED = 'TRANSACTION_REVERSED',

  // KYC actions
  KYC_DOCUMENT_UPLOADED = 'KYC_DOCUMENT_UPLOADED',
  KYC_VERIFIED = 'KYC_VERIFIED',
  KYC_REJECTED = 'KYC_REJECTED',

  // Admin actions
  ADMIN_ACTION = 'ADMIN_ACTION',
  SYSTEM_ACTION = 'SYSTEM_ACTION',
}

export enum AuditLevel {
  INFO = 'INFO',
  WARNING = 'WARNING',
  ERROR = 'ERROR',
  CRITICAL = 'CRITICAL',
}

@Entity('audit_logs')
@Index(['entityType', 'entityId'])
@Index(['playerId'])
@Index(['action', 'createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ type: 'enum', enum: AuditAction })
  action: AuditAction;

  @Column({ type: 'enum', enum: AuditLevel, default: AuditLevel.INFO })
  level: AuditLevel;

  @Column({ name: 'entity_type' })
  entityType: string;

  @Column({ name: 'entity_id' })
  entityId: string;

  @Column({ name: 'player_id', nullable: true })
  playerId: string;

  @Column({ name: 'admin_id', nullable: true })
  adminId: string;

  @Column({ type: 'jsonb', nullable: true, name: 'old_values' })
  oldValues: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true, name: 'new_values' })
  newValues: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'inet', nullable: true, name: 'ip_address' })
  ipAddress: string;

  @Column({ name: 'user_agent', nullable: true })
  userAgent: string;

  @Column({ nullable: true })
  description: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
