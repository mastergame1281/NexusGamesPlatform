import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum CampaignType {
  BONUS = 'BONUS',
  PROMOTION = 'PROMOTION',
  TOURNAMENT = 'TOURNAMENT',
  MISSION = 'MISSION',
  EMAIL = 'EMAIL',
  PUSH = 'PUSH',
  IN_APP = 'IN_APP',
}

export enum CampaignStatus {
  DRAFT = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

@Entity('campaigns')
@Index(['tenantId', 'status'])
@Index(['startDate', 'endDate'])
export class Campaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: CampaignType, name: 'campaign_type' })
  campaignType: CampaignType;

  @Column({ type: 'enum', enum: CampaignStatus, default: CampaignStatus.DRAFT })
  status: CampaignStatus;

  // Target audience
  @Column({ type: 'jsonb', name: 'target_audience' })
  targetAudience: {
    segments?: string[];
    vipTiers?: string[];
    countries?: string[];
    excludedCountries?: string[];
    minAge?: number;
    registrationDateFrom?: string;
    registrationDateTo?: string;
    lastLoginDaysAgo?: number;
    depositRange?: { min?: number; max?: number };
    activePlayersOnly?: boolean;
    customFilters?: Record<string, any>;
  };

  // A/B Testing
  @Column({ type: 'jsonb', nullable: true, name: 'ab_test_config' })
  abTestConfig: {
    enabled: boolean;
    variants: Array<{
      id: string;
      name: string;
      weight: number;
      bonusTemplateId?: string;
      config?: Record<string, any>;
    }>;
  };

  // Associated bonuses/content
  @Column({ type: 'jsonb', nullable: true, name: 'bonus_templates' })
  bonusTemplates: string[];

  // Budget and limits
  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  budget: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  spent: number;

  @Column({ type: 'integer', nullable: true, name: 'max_participants' })
  maxParticipants: number;

  @Column({ type: 'integer', default: 0 })
  participants: number;

  // Schedule
  @Column({ type: 'timestamp', name: 'start_date' })
  startDate: Date;

  @Column({ type: 'timestamp', name: 'end_date' })
  endDate: Date;

  // Notifications
  @Column({ type: 'jsonb', nullable: true, name: 'notification_config' })
  notificationConfig: {
    channels?: ('email' | 'sms' | 'push' | 'in_app')[];
    template?: string;
    scheduleType?: 'immediate' | 'scheduled';
    scheduledTime?: string;
  };

  // Analytics
  @Column({ type: 'jsonb', default: {}, name: 'analytics' })
  analytics: {
    impressions?: number;
    clicks?: number;
    conversions?: number;
    revenue?: number;
    roi?: number;
    variantStats?: Record<string, any>;
  };

  @Column({ type: 'integer', default: 0 })
  priority: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'deleted_at' })
  deletedAt: Date;
}
