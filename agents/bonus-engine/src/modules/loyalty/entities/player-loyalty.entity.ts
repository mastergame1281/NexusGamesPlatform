import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, ManyToOne, JoinColumn } from 'typeorm';
import { ObjectType, Field, ID } from '@nestjs/graphql';
import { LoyaltyTier } from './loyalty-tier.entity';

@Entity('player_loyalty')
@Index(['playerId'], { unique: true })
@ObjectType()
export class PlayerLoyalty {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  playerId: string;

  @Column()
  @Field()
  tierId: string;

  @ManyToOne(() => LoyaltyTier)
  @JoinColumn({ name: 'tierId' })
  tier: LoyaltyTier;

  @Column({ type: 'bigint', default: 0 })
  @Field()
  loyaltyPoints: number;

  @Column({ type: 'bigint', default: 0 })
  @Field()
  lifetimePoints: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  @Field()
  cashbackEarned: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  @Field()
  cashbackRedeemed: number;

  @Column({ type: 'timestamp', nullable: true })
  @Field({ nullable: true })
  lastTierUpgrade: Date;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => String, { nullable: true })
  statistics: {
    totalWagering?: number;
    totalDeposits?: number;
    daysActive?: number;
  };

  @CreateDateColumn()
  @Field()
  createdAt: Date;

  @UpdateDateColumn()
  @Field()
  updatedAt: Date;
}
