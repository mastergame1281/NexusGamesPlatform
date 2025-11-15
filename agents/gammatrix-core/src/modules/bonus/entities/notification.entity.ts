import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum NotificationChannel {
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  PUSH = 'PUSH',
  IN_APP = 'IN_APP',
}

export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  FAILED = 'FAILED',
  READ = 'READ',
}

export enum NotificationType {
  BONUS_AWARDED = 'BONUS_AWARDED',
  BONUS_EXPIRING = 'BONUS_EXPIRING',
  WAGERING_PROGRESS = 'WAGERING_PROGRESS',
  ACHIEVEMENT_UNLOCKED = 'ACHIEVEMENT_UNLOCKED',
  LEVEL_UP = 'LEVEL_UP',
  MISSION_AVAILABLE = 'MISSION_AVAILABLE',
  MISSION_COMPLETED = 'MISSION_COMPLETED',
  TOURNAMENT_STARTING = 'TOURNAMENT_STARTING',
  LEADERBOARD_POSITION = 'LEADERBOARD_POSITION',
  CAMPAIGN = 'CAMPAIGN',
  CUSTOM = 'CUSTOM',
}

@Entity('notifications')
@Index(['playerId', 'status'])
@Index(['channel', 'status'])
@Index(['scheduledFor'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ type: 'enum', enum: NotificationChannel })
  channel: NotificationChannel;

  @Column({ type: 'enum', enum: NotificationType, name: 'notification_type' })
  notificationType: NotificationType;

  @Column({ type: 'enum', enum: NotificationStatus, default: NotificationStatus.PENDING })
  status: NotificationStatus;

  @Column()
  subject: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>;

  @Column({ nullable: true, name: 'template_id' })
  templateId: string;

  @Column({ type: 'jsonb', nullable: true, name: 'template_variables' })
  templateVariables: Record<string, any>;

  @Column({ nullable: true, name: 'campaign_id' })
  campaignId: string;

  @Column({ nullable: true, name: 'related_entity_id' })
  relatedEntityId: string;

  @Column({ nullable: true, name: 'related_entity_type' })
  relatedEntityType: string;

  @Column({ type: 'timestamp', nullable: true, name: 'scheduled_for' })
  scheduledFor: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'sent_at' })
  sentAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'delivered_at' })
  deliveredAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'read_at' })
  readAt: Date;

  @Column({ type: 'text', nullable: true, name: 'error_message' })
  errorMessage: string;

  @Column({ type: 'integer', default: 0, name: 'retry_count' })
  retryCount: number;

  @Column({ type: 'integer', default: 0 })
  priority: number;

  @Column({ type: 'timestamp', nullable: true, name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
