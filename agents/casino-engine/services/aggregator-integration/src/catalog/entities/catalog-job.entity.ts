import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum CatalogJobStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
}

export enum CatalogJobType {
  FULL_SYNC = 'FULL_SYNC',
  PROVIDER_SYNC = 'PROVIDER_SYNC',
  GAME_UPDATE = 'GAME_UPDATE',
}

@Entity('catalog_jobs')
@Index(['status', 'createdAt'])
export class CatalogJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'enum',
    enum: CatalogJobType,
  })
  type: CatalogJobType;

  @Column({
    type: 'enum',
    enum: CatalogJobStatus,
    default: CatalogJobStatus.PENDING,
  })
  status: CatalogJobStatus;

  @Column({ name: 'provider_code', type: 'varchar', nullable: true })
  providerCode: string | null;

  @Column({ name: 'initiated_by', type: 'varchar', nullable: true })
  initiatedBy: string | null;

  // Progress tracking
  @Column({ name: 'total_items', default: 0 })
  totalItems: number;

  @Column({ name: 'processed_items', default: 0 })
  processedItems: number;

  @Column({ name: 'created_items', default: 0 })
  createdItems: number;

  @Column({ name: 'updated_items', default: 0 })
  updatedItems: number;

  @Column({ name: 'skipped_items', default: 0 })
  skippedItems: number;

  @Column({ name: 'failed_items', default: 0 })
  failedItems: number;

  // Results
  @Column({ type: 'jsonb', nullable: true })
  result: {
    providersCreated?: number;
    providersUpdated?: number;
    gamesCreated?: number;
    gamesUpdated?: number;
    gamesSkipped?: number;
    errors?: Array<{ gameCode: string; providerCode: string; error: string }>;
    duration?: number;
  } | null;

  @Column({ name: 'error', type: 'text', nullable: true })
  error: string | null;

  // Bull job reference
  @Column({ name: 'bull_job_id', type: 'varchar', nullable: true })
  bullJobId: string | null;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date | null;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Computed progress percentage
  get progress(): number {
    if (this.totalItems === 0) return 0;
    return Math.round((this.processedItems / this.totalItems) * 100);
  }
}
