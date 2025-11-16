import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';

export enum AchievementType {
  FIRST_DEPOSIT = 'FIRST_DEPOSIT',
  FIRST_WIN = 'FIRST_WIN',
  STREAK = 'STREAK',
  WAGERING = 'WAGERING',
  GAME_SPECIFIC = 'GAME_SPECIFIC',
  SOCIAL = 'SOCIAL',
  LOYALTY = 'LOYALTY',
}

export enum AchievementRarity {
  COMMON = 'COMMON',
  RARE = 'RARE',
  EPIC = 'EPIC',
  LEGENDARY = 'LEGENDARY',
}

registerEnumType(AchievementType, { name: 'AchievementType' });
registerEnumType(AchievementRarity, { name: 'AchievementRarity' });

@Entity('achievements')
@ObjectType()
export class Achievement {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  name: string;

  @Column({ type: 'text' })
  @Field()
  description: string;

  @Column({ type: 'enum', enum: AchievementType })
  @Field(() => AchievementType)
  type: AchievementType;

  @Column({ type: 'enum', enum: AchievementRarity, default: AchievementRarity.COMMON })
  @Field(() => AchievementRarity)
  rarity: AchievementRarity;

  @Column({ nullable: true })
  @Field({ nullable: true })
  iconUrl: string;

  @Column({ type: 'int' })
  @Field()
  pointsReward: number;

  @Column({ type: 'jsonb' })
  @Field(() => String)
  criteria: {
    metric: string;
    threshold: number;
    gameId?: string;
    timeframe?: string;
  };

  @Column({ default: true })
  @Field()
  isActive: boolean;

  @CreateDateColumn()
  @Field()
  createdAt: Date;

  @UpdateDateColumn()
  @Field()
  updatedAt: Date;
}
