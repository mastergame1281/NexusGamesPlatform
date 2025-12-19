import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum SARStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  ACKNOWLEDGED = 'acknowledged',
}

@Entity('sar_reports')
@Index(['playerId', 'tenantId'])
@Index(['tenantId', 'status'])
export class SARReport extends BaseEntity {
  @Column({ name: 'player_id' })
  @Index()
  playerId: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'report_number', unique: true })
  reportNumber: string;

  @Column({
    type: 'enum',
    enum: SARStatus,
    default: SARStatus.DRAFT,
  })
  status: SARStatus;

  @Column({ type: 'jsonb' })
  content: {
    playerInfo: {
      playerId: string;
      email?: string;
      kycLevel?: number;
      registrationDate?: Date;
      firstName?: string;
      lastName?: string;
      dateOfBirth?: Date;
      nationality?: string;
    };
    suspiciousActivity: string;
    transactions: Array<{
      transactionId: string;
      type: string;
      amount: number;
      currency: string;
      timestamp: Date;
      paymentMethod?: string;
    }>;
    alertsTriggered: Array<{
      code: string;
      name: string;
      description: string;
      severity: string;
      triggeredAt: Date;
    }>;
    supportingDocuments: string[];
    investigatorNotes?: string;
  };

  @Column({ name: 'generated_at' })
  generatedAt: Date;

  @Column({ name: 'submitted_at', nullable: true })
  submittedAt?: Date;

  @Column({ name: 'acknowledged_at', nullable: true })
  acknowledgedAt?: Date;

  @Column({ name: 'generated_by', nullable: true })
  generatedBy?: string;

  @Column({ name: 'submitted_by', nullable: true })
  submittedBy?: string;

  @Column({ name: 'submission_reference', nullable: true })
  submissionReference?: string;
}
