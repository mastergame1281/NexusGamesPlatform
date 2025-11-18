import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { ObjectType, Field, ID } from '@nestjs/graphql';
import { Achievement } from './achievement.entity';

@Entity('player_achievements')
@Index(['playerId', 'achievementId'], { unique: true })
@ObjectType()
export class PlayerAchievement {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  playerId: string;

  @Column()
  @Field()
  achievementId: string;

  @ManyToOne(() => Achievement)
  @JoinColumn({ name: 'achievementId' })
  achievement: Achievement;

  @Column({ type: 'int' })
  @Field()
  progress: number;

  @Column({ default: false })
  @Field()
  isCompleted: boolean;

  @Column({ type: 'timestamp', nullable: true })
  @Field({ nullable: true })
  completedAt: Date;

  @CreateDateColumn()
  @Field()
  createdAt: Date;
}
