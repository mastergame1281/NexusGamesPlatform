import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('loyalty_tiers')
export class LoyaltyTier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'int', unique: true })
  level: number;

  @Column({ type: 'bigint' })
  pointsRequired: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  cashbackRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  pointsMultiplier: number;

  @Column({ type: 'jsonb' })
  benefits: {
    monthlyBonus?: number;
    birthdayBonus?: number;
    dedicatedManager?: boolean;
    fasterWithdrawals?: boolean;
    exclusiveEvents?: boolean;
    customLimits?: boolean;
  };

  @Column({ nullable: true })
  color: string;

  @Column({ nullable: true })
  iconUrl: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
