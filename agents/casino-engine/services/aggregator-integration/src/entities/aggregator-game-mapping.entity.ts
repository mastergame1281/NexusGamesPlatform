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

  @Column({ name: 'external_id', length: 255 })
  @Index()
  externalId: string; // GSC game_code

  @Column({ name: 'internal_game_id', type: 'uuid' })
  @Index()
  internalGameId: string; // Reference to games table

  @Column({ name: 'product_code', nullable: true })
  productCode: number;

  @Column({ name: 'provider_code', length: 255, nullable: true })
  providerCode: string; // EVOLUTION, PRAGMATIC, etc.

  @Column({ name: 'game_type', length: 50, nullable: true })
  gameType: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
