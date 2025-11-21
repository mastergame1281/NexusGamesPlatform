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

  @Column()
  productCode: number;

  @Column({ length: 255, nullable: true })
  productName: string;

  @Column({ default: 0 })
  gamesTotal: number;

  @Column({ default: 0 })
  gamesActive: number;

  @Column('timestamp', { nullable: true })
  lastSyncAt: Date | null;

  @Column({
    type: 'enum',
    enum: SyncStatus,
    default: SyncStatus.PENDING
  })
  syncStatus: SyncStatus;

  @Column('text', { nullable: true })
  errorMessage: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
