import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { ObjectType, Field, ID } from '@nestjs/graphql';

@Entity('player_levels')
@Index(['playerId'], { unique: true })
@ObjectType()
export class PlayerLevel {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  playerId: string;

  @Column({ type: 'int', default: 1 })
  @Field()
  currentLevel: number;

  @Column({ type: 'bigint', default: 0 })
  @Field()
  totalPoints: number;

  @Column({ type: 'bigint', default: 0 })
  @Field()
  currentLevelPoints: number;

  @Column({ type: 'bigint' })
  @Field()
  pointsToNextLevel: number;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => String, { nullable: true })
  statistics: {
    totalBets?: number;
    totalWins?: number;
    totalDeposits?: number;
    achievementsUnlocked?: number;
  };

  @CreateDateColumn()
  @Field()
  createdAt: Date;

  @UpdateDateColumn()
  @Field()
  updatedAt: Date;
}
