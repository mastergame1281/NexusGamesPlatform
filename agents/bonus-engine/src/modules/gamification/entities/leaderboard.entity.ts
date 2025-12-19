import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

export enum LeaderboardType {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  ALL_TIME = 'ALL_TIME',
}

export enum LeaderboardMetric {
  WAGERING = 'WAGERING',
  WINS = 'WINS',
  POINTS = 'POINTS',
  ACHIEVEMENTS = 'ACHIEVEMENTS',
}

@Entity('leaderboards')
@Index('idx_leaderboard_tenant', ['tenantId'])
@Index(['tenantId', 'type', 'metric', 'period'], { unique: true })
export class Leaderboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: LeaderboardType })
  type: LeaderboardType;

  @Column({ type: 'enum', enum: LeaderboardMetric })
  metric: LeaderboardMetric;

  @Column()
  period: string;

  @Column({ type: 'timestamp' })
  startDate: Date;

  @Column({ type: 'timestamp' })
  endDate: Date;

  @Column({ type: 'jsonb' })
  prizes: Array<{ rank: number; reward: string; amount: number }>;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
