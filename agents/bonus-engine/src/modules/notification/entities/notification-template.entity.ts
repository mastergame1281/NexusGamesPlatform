import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum NotificationChannel {
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  PUSH = 'PUSH',
  IN_APP = 'IN_APP',
}

export enum NotificationType {
  BONUS_CLAIMED = 'BONUS_CLAIMED',
  BONUS_EXPIRING = 'BONUS_EXPIRING',
  BONUS_EXPIRED = 'BONUS_EXPIRED',
  WAGERING_PROGRESS = 'WAGERING_PROGRESS',
  WAGERING_COMPLETED = 'WAGERING_COMPLETED',
  ACHIEVEMENT_UNLOCKED = 'ACHIEVEMENT_UNLOCKED',
  LEVEL_UP = 'LEVEL_UP',
  TIER_UPGRADED = 'TIER_UPGRADED',
  CASHBACK_AVAILABLE = 'CASHBACK_AVAILABLE',
  CAMPAIGN_OFFER = 'CAMPAIGN_OFFER',
}

@Entity('notification_templates')
@Index('idx_notification_template_tenant', ['tenantId'])
export class NotificationTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: NotificationType })
  type: NotificationType;

  @Column({ type: 'enum', enum: NotificationChannel })
  channel: NotificationChannel;

  @Column({ nullable: true })
  subject: string;

  @Column({ type: 'text' })
  template: string;

  @Column({ type: 'jsonb', nullable: true })
  variables: string[];

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
