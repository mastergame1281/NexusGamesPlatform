import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToMany, Index } from 'typeorm';
import { CampaignVariant } from './campaign-variant.entity';

export enum CampaignStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED',
  ARCHIVED = 'ARCHIVED',
}

export enum CampaignType {
  PROMOTIONAL = 'PROMOTIONAL',
  RETENTION = 'RETENTION',
  REACTIVATION = 'REACTIVATION',
  VIP = 'VIP',
  SEASONAL = 'SEASONAL',
}

@Entity('campaigns')
@Index('idx_campaign_tenant', ['tenantId'])
@Index('idx_campaign_tenant_status', ['tenantId', 'status'])
export class Campaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: CampaignType })
  type: CampaignType;

  @Column({ type: 'enum', enum: CampaignStatus, default: CampaignStatus.DRAFT })
  status: CampaignStatus;

  @Column({ type: 'timestamp' })
  startDate: Date;

  @Column({ type: 'timestamp' })
  endDate: Date;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  budget: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  spent: number;

  @Column({ type: 'jsonb' })
  targetAudience: {
    countries?: string[];
    playerSegments?: string[];
    vipLevels?: string[];
    minAge?: number;
    maxAge?: number;
    registeredAfter?: Date;
    registeredBefore?: Date;
    lastActivityDays?: number;
  };

  @Column({ default: false })
  enableABTesting: boolean;

  @OneToMany(() => CampaignVariant, variant => variant.campaign, { cascade: true })
  variants: CampaignVariant[];

  @Column({ type: 'int', default: 0 })
  totalImpressions: number;

  @Column({ type: 'int', default: 0 })
  totalClicks: number;

  @Column({ type: 'int', default: 0 })
  totalConversions: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  conversionRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  roi: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
