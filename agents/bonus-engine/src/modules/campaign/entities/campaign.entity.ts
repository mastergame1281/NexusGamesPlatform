import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToMany } from 'typeorm';
import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';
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

registerEnumType(CampaignStatus, { name: 'CampaignStatus' });
registerEnumType(CampaignType, { name: 'CampaignType' });

@Entity('campaigns')
@ObjectType()
export class Campaign {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  name: string;

  @Column({ type: 'text', nullable: true })
  @Field({ nullable: true })
  description: string;

  @Column({ type: 'enum', enum: CampaignType })
  @Field(() => CampaignType)
  type: CampaignType;

  @Column({ type: 'enum', enum: CampaignStatus, default: CampaignStatus.DRAFT })
  @Field(() => CampaignStatus)
  status: CampaignStatus;

  @Column({ type: 'timestamp' })
  @Field()
  startDate: Date;

  @Column({ type: 'timestamp' })
  @Field()
  endDate: Date;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  @Field({ nullable: true })
  budget: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  @Field()
  spent: number;

  @Column({ type: 'jsonb' })
  @Field(() => String)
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
  @Field()
  enableABTesting: boolean;

  @OneToMany(() => CampaignVariant, variant => variant.campaign, { cascade: true })
  @Field(() => [CampaignVariant], { nullable: true })
  variants: CampaignVariant[];

  @Column({ type: 'int', default: 0 })
  @Field()
  totalImpressions: number;

  @Column({ type: 'int', default: 0 })
  @Field()
  totalClicks: number;

  @Column({ type: 'int', default: 0 })
  @Field()
  totalConversions: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  @Field()
  conversionRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  @Field()
  roi: number;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => String, { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Field()
  createdAt: Date;

  @UpdateDateColumn()
  @Field()
  updatedAt: Date;
}
