import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { ObjectType, Field, ID } from '@nestjs/graphql';

@Entity('loyalty_tiers')
@ObjectType()
export class LoyaltyTier {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  name: string;

  @Column({ type: 'int', unique: true })
  @Field()
  level: number;

  @Column({ type: 'bigint' })
  @Field()
  pointsRequired: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  @Field()
  cashbackRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  @Field()
  pointsMultiplier: number;

  @Column({ type: 'jsonb' })
  @Field(() => String)
  benefits: {
    monthlyBonus?: number;
    birthdayBonus?: number;
    dedicatedManager?: boolean;
    fasterWithdrawals?: boolean;
    exclusiveEvents?: boolean;
    customLimits?: boolean;
  };

  @Column({ nullable: true })
  @Field({ nullable: true })
  color: string;

  @Column({ nullable: true })
  @Field({ nullable: true })
  iconUrl: string;

  @CreateDateColumn()
  @Field()
  createdAt: Date;

  @UpdateDateColumn()
  @Field()
  updatedAt: Date;
}
