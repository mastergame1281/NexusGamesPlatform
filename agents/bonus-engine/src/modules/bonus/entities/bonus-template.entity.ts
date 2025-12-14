import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { BonusType } from './bonus.entity';

export enum TemplateCategory {
  WELCOME = 'WELCOME',
  RETENTION = 'RETENTION',
  VIP = 'VIP',
  SEASONAL = 'SEASONAL',
  PROMOTIONAL = 'PROMOTIONAL',
}

@Entity('bonus_templates')
@Index('idx_bonus_template_tenant', ['tenantId'])
export class BonusTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: TemplateCategory })
  category: TemplateCategory;

  @Column({ type: 'enum', enum: BonusType })
  bonusType: BonusType;

  @Column({ type: 'jsonb' })
  defaultConfig: {
    percentage?: number;
    amount?: number;
    minDeposit?: number;
    maxBonus?: number;
    wageringMultiplier: number;
    validityDays: number;
    freeSpinsCount?: number;
    gameContributions?: Record<string, number>;
  };

  @Column({ type: 'text', nullable: true })
  termsTemplate: string;

  @Column({ nullable: true })
  iconUrl: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
