import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';
import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';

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

registerEnumType(LeaderboardType, { name: 'LeaderboardType' });
registerEnumType(LeaderboardMetric, { name: 'LeaderboardMetric' });

@Entity('leaderboards')
@Index(['type', 'metric', 'period'], { unique: true })
@ObjectType()
export class Leaderboard {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  name: string;

  @Column({ type: 'enum', enum: LeaderboardType })
  @Field(() => LeaderboardType)
  type: LeaderboardType;

  @Column({ type: 'enum', enum: LeaderboardMetric })
  @Field(() => LeaderboardMetric)
  metric: LeaderboardMetric;

  @Column()
  @Field()
  period: string;

  @Column({ type: 'timestamp' })
  @Field()
  startDate: Date;

  @Column({ type: 'timestamp' })
  @Field()
  endDate: Date;

  @Column({ type: 'jsonb' })
  @Field(() => String)
  prizes: Array<{ rank: number; reward: string; amount: number }>;

  @Column({ default: true })
  @Field()
  isActive: boolean;

  @CreateDateColumn()
  @Field()
  createdAt: Date;
}
