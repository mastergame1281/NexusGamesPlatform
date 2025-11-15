import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum FraudCheckResult {
  PASS = 'pass',
  FAIL = 'fail',
  REVIEW = 'review'
}

@Entity('fraud_checks')
@Index(['transactionId'])
@Index(['userId', 'createdAt'])
export class FraudCheck extends BaseEntity {
  @Column({ name: 'transaction_id' })
  transactionId: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'risk_score', type: 'int' })
  riskScore: number;

  @Column({
    type: 'enum',
    enum: FraudCheckResult
  })
  result: FraudCheckResult;

  @Column({ type: 'jsonb' })
  checks: {
    velocityCheck: { passed: boolean; score: number; details: any };
    deviceFingerprint: { passed: boolean; score: number; details: any };
    ipAnalysis: { passed: boolean; score: number; details: any };
    behavioralAnalysis: { passed: boolean; score: number; details: any };
    blacklistCheck: { passed: boolean; score: number; details: any };
    amountAnalysis: { passed: boolean; score: number; details: any };
  };

  @Column({ type: 'simple-array', nullable: true })
  flags: string[];

  @Column({ type: 'jsonb', nullable: true })
  deviceData: {
    fingerprint: string;
    os: string;
    browser: string;
    ipAddress: string;
    location: any;
  };

  @Column({ name: 'ml_model_version', nullable: true })
  mlModelVersion: string;

  @Column({ name: 'ml_prediction', type: 'decimal', precision: 5, scale: 4, nullable: true })
  mlPrediction: string;

  @Column({ name: 'review_required', default: false })
  reviewRequired: boolean;

  @Column({ name: 'reviewed_by', nullable: true })
  reviewedBy: string;

  @Column({ name: 'reviewed_at', nullable: true })
  reviewedAt: Date;

  @Column({ name: 'review_notes', nullable: true })
  reviewNotes: string;
}
