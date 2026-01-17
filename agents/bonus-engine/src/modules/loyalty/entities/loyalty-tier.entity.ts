import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('loyalty_tiers')
@Index('idx_loyalty_tier_tenant', ['tenantId'])
@Index(['tenantId', 'level'], { unique: true })
export class LoyaltyTier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'int' })
  level: number;

  @Column({ type: 'bigint' })
  pointsRequired: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  cashbackRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  pointsMultiplier: number;

  @Column({ type: 'jsonb', default: () => "'{}'" })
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
