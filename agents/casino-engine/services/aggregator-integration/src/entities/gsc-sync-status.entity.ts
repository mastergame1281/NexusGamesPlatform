import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique
} from 'typeorm';

export enum SyncStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed'
}

@Entity('gsc_sync_status')
@Unique(['productCode'])
export class GscSyncStatus {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'product_code' })
  productCode: number;

  @Column({ name: 'product_name', length: 255, nullable: true })
  productName: string;

  @Column({ name: 'games_total', default: 0 })
  gamesTotal: number;

  @Column({ name: 'games_active', default: 0 })
  gamesActive: number;

  @Column({ name: 'last_sync_at', type: 'timestamp', nullable: true })
  lastSyncAt: Date | null;

  @Column({
    name: 'sync_status',
    type: 'enum',
    enum: SyncStatus,
    default: SyncStatus.PENDING
  })
  syncStatus: SyncStatus;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
