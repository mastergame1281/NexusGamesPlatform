import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import {
  GamstopExclusionStatus,
  GamstopCheckReason,
} from '../types/gamstop.types';

/**
 * GAMSTOP Check Entity
 * Audit trail for all GAMSTOP registry checks
 *
 * GLI-19 §2.10 Audit Logging Requirements
 */
@Entity('gamstop_checks')
@Index(['playerId', 'tenantId'])
@Index(['checkId'], { unique: true })
@Index(['createdAt'])
export class GamstopCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  checkId: string;

  @Column()
  playerId: string;

  @Column()
  tenantId: string;

  @Column({
    type: 'enum',
    enum: GamstopCheckReason,
  })
  reason: GamstopCheckReason;

  @Column({
    type: 'enum',
    enum: GamstopExclusionStatus,
  })
  status: GamstopExclusionStatus;

  @Column()
  isExcluded: boolean;

  @Column({ type: 'timestamp', nullable: true })
  exclusionEndDate: Date | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  matchConfidence: number | null;

  @Column({ type: 'jsonb' })
  requestData: {
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    postcode: string;
    email?: string;
  };

  @Column({ type: 'jsonb' })
  responseData: Record<string, any>;

  @Column({ type: 'varchar', nullable: true })
  errorMessage: string | null;

  @Column({ type: 'inet', nullable: true })
  ipAddress: string | null;

  @Column({ type: 'varchar', nullable: true })
  userAgent: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
