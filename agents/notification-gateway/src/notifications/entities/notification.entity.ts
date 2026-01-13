import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum NotificationType {
  BONUS_CLAIMED = 'BONUS_CLAIMED',
  BONUS_COMPLETED = 'BONUS_COMPLETED',
  BONUS_EXPIRED = 'BONUS_EXPIRED',
  WAGERING_COMPLETED = 'WAGERING_COMPLETED',
  TIER_UPGRADED = 'TIER_UPGRADED',
  CASHBACK_AVAILABLE = 'CASHBACK_AVAILABLE',
  LEVEL_UP = 'LEVEL_UP',
  ACHIEVEMENT_UNLOCKED = 'ACHIEVEMENT_UNLOCKED',
  DEPOSIT_SUCCESS = 'DEPOSIT_SUCCESS',
  WITHDRAWAL_PENDING = 'WITHDRAWAL_PENDING',
  WITHDRAWAL_APPROVED = 'WITHDRAWAL_APPROVED',
  WITHDRAWAL_REJECTED = 'WITHDRAWAL_REJECTED',
  ACCOUNT_VERIFIED = 'ACCOUNT_VERIFIED',
  SYSTEM_ANNOUNCEMENT = 'SYSTEM_ANNOUNCEMENT',
  // Responsible Gaming types
  SESSION_REMINDER = 'SESSION_REMINDER',
  DEPOSIT_LIMIT_WARNING = 'DEPOSIT_LIMIT_WARNING',
  LOSS_LIMIT_WARNING = 'LOSS_LIMIT_WARNING',
  SELF_EXCLUSION_NOTICE = 'SELF_EXCLUSION_NOTICE',
  REALITY_CHECK = 'REALITY_CHECK',
}

export enum NotificationCategory {
  TRANSACTIONAL = 'transactional',
  MARKETING = 'marketing',
  RESPONSIBLE_GAMING = 'rg_communications',
  SYSTEM = 'system',
}

@Entity('notifications')
@Index(['playerId', 'createdAt'])
@Index(['playerId', 'isRead'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  playerId: string;

  @Column({
    type: 'varchar',
    length: 50,
    enum: NotificationType,
  })
  type: NotificationType;

  @Column({
    type: 'varchar',
    length: 50,
    enum: NotificationCategory,
    default: NotificationCategory.TRANSACTIONAL,
  })
  category: NotificationCategory;

  @Column({ length: 255 })
  title: string;

  @Column('text')
  message: string;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, unknown>;

  @Column({ default: false })
  isRead: boolean;

  @Column({ type: 'timestamp', nullable: true })
  readAt: Date | null;

  @Column({ default: false })
  isDeferred: boolean;

  @Column({ type: 'timestamp', nullable: true })
  deferredUntil: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
