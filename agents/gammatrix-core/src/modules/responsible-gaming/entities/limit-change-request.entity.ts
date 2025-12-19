import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { LimitType } from './player-limit.entity';

/**
 * GLI-19 §2.5 Limit Change Request Entity
 * Tracks pending limit increases during cooling off period
 *
 * Cooling Off Period Requirements:
 * - Limit increases must have a configurable cooling off period (24-72 hours per tenant)
 * - During cooling off, the old limit remains in effect
 * - Player can cancel the increase request during cooling off
 * - After cooling off expires, limit automatically updates
 *
 * Limit decreases do NOT require cooling off and take effect immediately
 */

export enum RequestStatus {
  PENDING = 'PENDING', // Waiting for cooling off period
  APPROVED = 'APPROVED', // Cooling off completed, limit updated
  CANCELLED = 'CANCELLED', // Player cancelled during cooling off
  EXPIRED = 'EXPIRED', // Request expired (edge case)
}

export enum RequestType {
  INCREASE = 'INCREASE',
  DECREASE = 'DECREASE',
  REMOVE = 'REMOVE', // Remove limit entirely
}

@Entity('limit_change_requests')
@Index(['playerId', 'tenantId'])
@Index(['status', 'effectiveAt'])
@Index(['requestedAt'])
export class LimitChangeRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  playerId: string;

  @Column()
  @Index()
  tenantId: string;

  @Column({
    type: 'enum',
    enum: LimitType,
  })
  limitType: LimitType;

  @Column({
    type: 'enum',
    enum: RequestType,
  })
  requestType: RequestType;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: 'Current/old limit amount',
  })
  currentAmount: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: 'Requested new limit amount',
  })
  requestedAmount: number;

  @Column({
    type: 'enum',
    enum: RequestStatus,
    default: RequestStatus.PENDING,
  })
  status: RequestStatus;

  @Column({
    type: 'timestamp',
    comment: 'When the limit change was requested',
  })
  requestedAt: Date;

  @Column({
    type: 'timestamp',
    comment: 'When the new limit becomes effective (after cooling off)',
  })
  effectiveAt: Date;

  @Column({
    type: 'int',
    comment: 'Cooling off period in hours (tenant-specific)',
  })
  coolingOffHours: number;

  @Column({
    type: 'timestamp',
    nullable: true,
    comment: 'When the request was processed/approved',
  })
  processedAt: Date | null;

  @Column({
    type: 'varchar',
    nullable: true,
    comment: 'Admin ID if request was processed by admin',
  })
  processedByAdminId: string | null;

  @Column({
    type: 'varchar',
    nullable: true,
    comment: 'ID of the PlayerLimit entity that will be updated',
  })
  playerLimitId: string | null;

  @Column({
    type: 'text',
    nullable: true,
    comment: 'Cancellation or rejection reason',
  })
  cancellationReason: string | null;

  @Column({
    type: 'jsonb',
    nullable: true,
    comment: 'Additional metadata',
  })
  metadata: Record<string, any>;

  @Column({
    type: 'inet',
    nullable: true,
    comment: 'IP address when request was made',
  })
  ipAddress: string | null;

  @Column({
    type: 'varchar',
    nullable: true,
    comment: 'User agent when request was made',
  })
  userAgent: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
