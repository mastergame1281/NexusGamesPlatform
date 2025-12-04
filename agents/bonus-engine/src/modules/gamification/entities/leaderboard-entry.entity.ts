import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('leaderboard_entries')
@Index(['leaderboardId', 'playerId'], { unique: true })
@Index(['leaderboardId', 'score'])
export class LeaderboardEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  leaderboardId: string;

  @Column()
  playerId: string;

  @Column()
  playerName: string;

  @Column({ type: 'bigint', default: 0 })
  score: number;

  @Column({ type: 'int', default: 0 })
  rank: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
