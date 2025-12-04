import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { BonusType } from './bonus.entity';

export enum TemplateCategory {
  WELCOME = 'WELCOME',
  RETENTION = 'RETENTION',
  VIP = 'VIP',
  SEASONAL = 'SEASONAL',
  PROMOTIONAL = 'PROMOTIONAL',
}

@Entity('bonus_templates')
export class BonusTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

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
