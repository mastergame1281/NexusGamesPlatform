import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique
} from 'typeorm';

@Entity('aggregator_game_mappings')
@Unique(['aggregator', 'externalId'])
export class AggregatorGameMapping {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  @Index()
  aggregator: string; // 'GSC'

  @Column({ length: 255 })
  @Index()
  externalId: string; // GSC game_code

  @Column('uuid')
  @Index()
  internalGameId: string; // Reference to games table

  @Column({ nullable: true })
  productCode: number;

  @Column({ length: 255, nullable: true })
  providerCode: string; // EVOLUTION, PRAGMATIC, etc.

  @Column({ length: 50, nullable: true })
  gameType: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
