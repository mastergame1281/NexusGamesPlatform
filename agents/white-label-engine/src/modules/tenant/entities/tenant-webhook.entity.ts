import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Tenant } from './tenant.entity';

export enum WebhookEvent {
  // Player events
  PLAYER_REGISTERED = 'player.registered',
  PLAYER_VERIFIED = 'player.verified',
  PLAYER_SUSPENDED = 'player.suspended',
  PLAYER_LOGIN = 'player.login',

  // Transaction events
  DEPOSIT_COMPLETED = 'deposit.completed',
  DEPOSIT_FAILED = 'deposit.failed',
  WITHDRAWAL_REQUESTED = 'withdrawal.requested',
  WITHDRAWAL_COMPLETED = 'withdrawal.completed',
  WITHDRAWAL_REJECTED = 'withdrawal.rejected',

  // Game events
  GAME_SESSION_START = 'game.session.start',
  GAME_SESSION_END = 'game.session.end',
  BIG_WIN = 'game.big_win',

  // Bonus events
  BONUS_CLAIMED = 'bonus.claimed',
  BONUS_EXPIRED = 'bonus.expired',
  BONUS_COMPLETED = 'bonus.completed',

  // KYC events
  KYC_SUBMITTED = 'kyc.submitted',
  KYC_APPROVED = 'kyc.approved',
  KYC_REJECTED = 'kyc.rejected',

  // Compliance events
  AML_ALERT = 'compliance.aml_alert',
  RG_LIMIT_TRIGGERED = 'compliance.rg_limit',
}

export enum WebhookStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  SUSPENDED = 'SUSPENDED',
}

@Entity('tenant_webhooks')
@Index('idx_webhook_tenant', ['tenantId'])
@Index(['tenantId', 'status'])
export class TenantWebhook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  tenantId: string;

  @ManyToOne(() => Tenant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant: Tenant;

  @Column()
  name: string;

  @Column()
  url: string;

  @Column({ type: 'simple-array' })
  events: WebhookEvent[];

  @Column({ type: 'enum', enum: WebhookStatus, default: WebhookStatus.ACTIVE })
  status: WebhookStatus;

  @Column({ nullable: true })
  secret: string;

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ default: 3 })
  retryAttempts: number;

  @Column({ default: 30000 })
  timeoutMs: number;

  @Column({ default: 0 })
  consecutiveFailures: number;

  @Column({ type: 'timestamp', nullable: true })
  lastTriggeredAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastSuccessAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastFailureAt: Date;

  @Column({ nullable: true })
  lastError: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
