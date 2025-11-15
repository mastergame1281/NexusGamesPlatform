import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum LeaderboardType {
  WAGERING = 'WAGERING',
  WINS = 'WINS',
  POINTS = 'POINTS',
  TOURNAMENT = 'TOURNAMENT',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  CUSTOM = 'CUSTOM',
}

export enum LeaderboardStatus {
  UPCOMING = 'UPCOMING',
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

@Entity('leaderboards')
@Index(['tenantId', 'status'])
@Index(['startDate', 'endDate'])
export class Leaderboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: LeaderboardType, name: 'leaderboard_type' })
  leaderboardType: LeaderboardType;

  @Column({ type: 'enum', enum: LeaderboardStatus, default: LeaderboardStatus.UPCOMING })
  status: LeaderboardStatus;

  @Column({ type: 'timestamp', name: 'start_date' })
  startDate: Date;

  @Column({ type: 'timestamp', name: 'end_date' })
  endDate: Date;

  // Prize pool
  @Column({ type: 'jsonb', name: 'prize_pool' })
  prizePool: Array<{
    rank: number;
    rankTo?: number;
    prize: {
      type: 'cash' | 'bonus' | 'free_spins' | 'points';
      amount: number;
      bonusTemplateId?: string;
    };
  }>;

  // Eligibility
  @Column({ type: 'jsonb', nullable: true, name: 'eligibility_criteria' })
  eligibilityCriteria: {
    vipTiers?: string[];
    countries?: string[];
    minDeposit?: number;
    gameIds?: string[];
  };

  // Scoring
  @Column({ type: 'jsonb', name: 'scoring_rules' })
  scoringRules: {
    metric: 'wagering' | 'wins' | 'points' | 'multiplier';
    multiplier?: number;
    minBet?: number;
    gameWeights?: Record<string, number>;
  };

  @Column({ type: 'jsonb', default: [], name: 'current_standings' })
  currentStandings: Array<{
    rank: number;
    playerId: string;
    username: string;
    score: number;
    updatedAt: Date;
  }>;

  @Column({ type: 'integer', default: 0 })
  participants: number;

  @Column({ type: 'boolean', default: true, name: 'is_public' })
  isPublic: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
