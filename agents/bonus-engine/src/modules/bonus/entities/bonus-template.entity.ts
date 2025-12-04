import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';
import { BonusType } from './bonus.entity';

export enum TemplateCategory {
  WELCOME = 'WELCOME',
  RETENTION = 'RETENTION',
  VIP = 'VIP',
  SEASONAL = 'SEASONAL',
  PROMOTIONAL = 'PROMOTIONAL',
}

registerEnumType(TemplateCategory, { name: 'TemplateCategory' });

@Entity('bonus_templates')
@ObjectType()
export class BonusTemplate {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  name: string;

  @Column({ type: 'text' })
  @Field()
  description: string;

  @Column({ type: 'enum', enum: TemplateCategory })
  @Field(() => TemplateCategory)
  category: TemplateCategory;

  @Column({ type: 'enum', enum: BonusType })
  @Field(() => BonusType)
  bonusType: BonusType;

  @Column({ type: 'jsonb' })
  @Field(() => String)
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
  @Field({ nullable: true })
  termsTemplate: string;

  @Column({ nullable: true })
  @Field({ nullable: true })
  iconUrl: string;

  @Column({ default: true })
  @Field()
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  @Field()
  usageCount: number;

  @CreateDateColumn()
  @Field()
  createdAt: Date;

  @UpdateDateColumn()
  @Field()
  updatedAt: Date;
}
