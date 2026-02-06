import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum FeedProviderStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
}

@Entity('feed_providers')
@Index('idx_feed_provider_tenant', ['tenant_id'])
@Index('idx_feed_provider_active', ['tenant_id', 'is_active'])
export class FeedProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenant_id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 500 })
  api_url: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  api_key: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 1 })
  priority: number; // Lower = higher priority

  @Column({
    type: 'enum',
    enum: FeedProviderStatus,
    default: FeedProviderStatus.ACTIVE,
  })
  status: FeedProviderStatus;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, unknown>; // Provider-specific config

  @Column({ type: 'jsonb', nullable: true })
  supported_sports: string[]; // Sport slugs supported by this provider

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_sync_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
