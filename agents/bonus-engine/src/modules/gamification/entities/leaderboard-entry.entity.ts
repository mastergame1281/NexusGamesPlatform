import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('leaderboard_entries')
@Index('idx_leaderboard_entry_tenant', ['tenantId'])
@Index(['tenantId', 'leaderboardId', 'playerId'], { unique: true })
@Index(['tenantId', 'leaderboardId', 'score'])
export class LeaderboardEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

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
