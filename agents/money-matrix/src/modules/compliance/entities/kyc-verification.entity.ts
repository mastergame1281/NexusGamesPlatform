import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum KYCStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  PENDING_REVIEW = 'pending_review',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  EXPIRED = 'expired'
}

export enum KYCLevel {
  BASIC = 'basic',
  INTERMEDIATE = 'intermediate',
  ADVANCED = 'advanced'
}

@Entity('kyc_verifications')
@Index(['userId', 'status'])
export class KYCVerification extends BaseEntity {
  @Column({ name: 'user_id' })
  @Index()
  userId: string;

  @Column({
    type: 'enum',
    enum: KYCStatus,
    default: KYCStatus.NOT_STARTED
  })
  status: KYCStatus;

  @Column({
    type: 'enum',
    enum: KYCLevel,
    default: KYCLevel.BASIC
  })
  level: KYCLevel;

  @Column({ name: 'first_name', nullable: true })
  firstName: string;

  @Column({ name: 'last_name', nullable: true })
  lastName: string;

  @Column({ name: 'date_of_birth', nullable: true })
  dateOfBirth: Date;

  @Column({ nullable: true })
  nationality: string;

  @Column({ name: 'id_number', nullable: true })
  idNumber: string;

  @Column({ name: 'id_type', nullable: true })
  idType: string;

  @Column({ name: 'id_expiry_date', nullable: true })
  idExpiryDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  documents: Array<{
    type: string;
    url: string;
    uploadedAt: Date;
    verified: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  address: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };

  @Column({ name: 'pep_check', default: false })
  pepCheck: boolean;

  @Column({ name: 'is_pep', default: false })
  isPep: boolean;

  @Column({ name: 'sanctions_check', default: false })
  sanctionsCheck: boolean;

  @Column({ name: 'on_sanctions_list', default: false })
  onSanctionsList: boolean;

  @Column({ name: 'aml_check', default: false })
  amlCheck: boolean;

  @Column({ name: 'aml_risk_score', type: 'int', nullable: true })
  amlRiskScore: number;

  @Column({ name: 'verification_score', type: 'int', nullable: true })
  verificationScore: number;

  @Column({ name: 'verified_by', nullable: true })
  verifiedBy: string;

  @Column({ name: 'verified_at', nullable: true })
  verifiedAt: Date;

  @Column({ name: 'rejection_reason', nullable: true })
  rejectionReason: string;

  @Column({ name: 'expires_at', nullable: true })
  expiresAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
