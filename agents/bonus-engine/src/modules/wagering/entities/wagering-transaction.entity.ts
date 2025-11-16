import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';
import { ObjectType, Field, ID } from '@nestjs/graphql';

@Entity('wagering_transactions')
@Index(['playerBonusId', 'createdAt'])
@ObjectType()
export class WageringTransaction {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  playerBonusId: string;

  @Column()
  @Field()
  playerId: string;

  @Column()
  @Field()
  gameId: string;

  @Column()
  @Field()
  gameName: string;

  @Column()
  @Field()
  gameCategory: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  @Field()
  betAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  @Field()
  winAmount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  @Field()
  contributionRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  @Field()
  wageringContribution: number;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => String, { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Field()
  createdAt: Date;
}
