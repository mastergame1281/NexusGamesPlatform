import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('player_levels')
@Index('idx_player_level_tenant', ['tenantId'])
@Index(['tenantId', 'playerId'], { unique: true })
export class PlayerLevel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  playerId: string;

  @Column({ type: 'int', default: 1 })
  currentLevel: number;

  @Column({ type: 'bigint', default: 0 })
  totalPoints: number;

  @Column({ type: 'bigint', default: 0 })
  currentLevelPoints: number;

  @Column({ type: 'bigint' })
  pointsToNextLevel: number;

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalBets?: number;
    totalWins?: number;
    totalDeposits?: number;
    achievementsUnlocked?: number;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
