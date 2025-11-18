import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, OneToMany } from 'typeorm';
import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';
import { PlayerBonus } from './player-bonus.entity';

export enum BonusType {
  WELCOME = 'WELCOME',
  DEPOSIT = 'DEPOSIT',
  NO_DEPOSIT = 'NO_DEPOSIT',
  FREE_SPINS = 'FREE_SPINS',
  FREE_BETS = 'FREE_BETS',
  CASHBACK = 'CASHBACK',
  RELOAD = 'RELOAD',
  VIP = 'VIP',
  REFERRAL = 'REFERRAL',
  LOYALTY = 'LOYALTY',
}

export enum BonusStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  EXPIRED = 'EXPIRED',
  DRAFT = 'DRAFT',
}

registerEnumType(BonusType, { name: 'BonusType' });
registerEnumType(BonusStatus, { name: 'BonusStatus' });

@Entity('bonuses')
@ObjectType()
export class Bonus {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  name: string;

  @Column({ type: 'text', nullable: true })
  @Field({ nullable: true })
  description: string;

  @Column({ type: 'enum', enum: BonusType })
  @Field(() => BonusType)
  type: BonusType;

  @Column({ type: 'enum', enum: BonusStatus, default: BonusStatus.DRAFT })
  @Field(() => BonusStatus)
  status: BonusStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  @Field({ nullable: true })
  amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  @Field({ nullable: true })
  percentage: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  @Field({ nullable: true })
  minDeposit: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  @Field({ nullable: true })
  maxBonus: number;

  @Column({ type: 'int', default: 1 })
  @Field()
  wageringMultiplier: number;

  @Column({ type: 'int', default: 30 })
  @Field()
  validityDays: number;

  @Column({ type: 'int', nullable: true })
  @Field({ nullable: true })
  freeSpinsCount: number;

  @Column({ nullable: true })
  @Field({ nullable: true })
  freeSpinsGame: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  @Field({ nullable: true })
  freeBetAmount: number;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => Object, { nullable: true })
  eligibilityCriteria: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => Object, { nullable: true })
  gameContributions: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => Object, { nullable: true })
  termsAndConditions: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  @Field()
  priority: number;

  @Column({ default: true })
  @Field()
  isAutoClaim: boolean;

  @Column({ default: false })
  @Field()
  requiresCode: boolean;

  @Column({ nullable: true })
  @Field({ nullable: true })
  bonusCode: string;

  @Column({ type: 'timestamp', nullable: true })
  @Field({ nullable: true })
  startDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  @Field({ nullable: true })
  endDate: Date;

  @Column({ nullable: true })
  @Field({ nullable: true })
  campaignId: string;

  @OneToMany(() => PlayerBonus, playerBonus => playerBonus.bonus)
  playerBonuses: PlayerBonus[];

  @CreateDateColumn()
  @Field()
  createdAt: Date;

  @UpdateDateColumn()
  @Field()
  updatedAt: Date;
}
