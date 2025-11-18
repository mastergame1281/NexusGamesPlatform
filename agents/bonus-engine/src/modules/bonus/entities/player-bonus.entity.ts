import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';
import { Bonus } from './bonus.entity';

export enum PlayerBonusStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  WAGERING = 'WAGERING',
  COMPLETED = 'COMPLETED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
  FORFEITED = 'FORFEITED',
}

registerEnumType(PlayerBonusStatus, { name: 'PlayerBonusStatus' });

@Entity('player_bonuses')
@ObjectType()
export class PlayerBonus {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id: string;

  @Column()
  @Field()
  playerId: string;

  @Column()
  @Field()
  bonusId: string;

  @ManyToOne(() => Bonus, bonus => bonus.playerBonuses)
  @JoinColumn({ name: 'bonusId' })
  @Field(() => Bonus)
  bonus: Bonus;

  @Column({ type: 'enum', enum: PlayerBonusStatus, default: PlayerBonusStatus.PENDING })
  @Field(() => PlayerBonusStatus)
  status: PlayerBonusStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  @Field()
  bonusAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  @Field()
  wageringRequired: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  @Field()
  wageringCompleted: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  @Field()
  bonusBalance: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  @Field()
  withdrawableAmount: number;

  @Column({ type: 'int', nullable: true })
  @Field({ nullable: true })
  freeSpinsRemaining: number;

  @Column({ type: 'timestamp', nullable: true })
  @Field({ nullable: true })
  activatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  @Field({ nullable: true })
  expiresAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  @Field({ nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  @Field(() => Object, { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Field()
  createdAt: Date;

  @UpdateDateColumn()
  @Field()
  updatedAt: Date;
}
