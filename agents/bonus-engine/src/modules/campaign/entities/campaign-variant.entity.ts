import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { ObjectType, Field, ID } from '@nestjs/graphql';
import { Campaign } from './campaign.entity';

@Entity('campaign_variants')
@ObjectType()
export class CampaignVariant {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  campaignId: string;

  @ManyToOne(() => Campaign, campaign => campaign.variants)
  @JoinColumn({ name: 'campaignId' })
  campaign: Campaign;

  @Column()
  @Field()
  name: string;

  @Column({ type: 'text', nullable: true })
  @Field({ nullable: true })
  description: string;

  @Column({ type: 'int', default: 50 })
  @Field()
  trafficPercentage: number;

  @Column({ nullable: true })
  @Field({ nullable: true })
  bonusId: string;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => String, { nullable: true })
  content: {
    title?: string;
    message?: string;
    imageUrl?: string;
    ctaText?: string;
    ctaUrl?: string;
  };

  @Column({ default: true })
  @Field()
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  @Field()
  impressions: number;

  @Column({ type: 'int', default: 0 })
  @Field()
  clicks: number;

  @Column({ type: 'int', default: 0 })
  @Field()
  conversions: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  @Field()
  ctr: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  @Field()
  conversionRate: number;

  @CreateDateColumn()
  @Field()
  createdAt: Date;
}
