import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { ObjectType, Field, ID } from '@nestjs/graphql';

@Entity('leaderboard_entries')
@Index(['leaderboardId', 'playerId'], { unique: true })
@Index(['leaderboardId', 'score'])
@ObjectType()
export class LeaderboardEntry {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  leaderboardId: string;

  @Column()
  @Field()
  playerId: string;

  @Column()
  @Field()
  playerName: string;

  @Column({ type: 'bigint', default: 0 })
  @Field()
  score: number;

  @Column({ type: 'int', default: 0 })
  @Field()
  rank: number;

  @CreateDateColumn()
  @Field()
  createdAt: Date;

  @UpdateDateColumn()
  @Field()
  updatedAt: Date;
}
