import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Campaign } from './campaign.entity';

@Entity('campaign_variants')
export class CampaignVariant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  campaignId: string;

  @ManyToOne(() => Campaign, campaign => campaign.variants)
  @JoinColumn({ name: 'campaignId' })
  campaign: Campaign;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'int', default: 50 })
  trafficPercentage: number;

  @Column({ nullable: true })
  bonusId: string;

  @Column({ type: 'jsonb', nullable: true })
  content: {
    title?: string;
    message?: string;
    imageUrl?: string;
    ctaText?: string;
    ctaUrl?: string;
  };

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  impressions: number;

  @Column({ type: 'int', default: 0 })
  clicks: number;

  @Column({ type: 'int', default: 0 })
  conversions: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  ctr: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  conversionRate: number;

  @CreateDateColumn()
  createdAt: Date;
}
