import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SOFStatus {
  NOT_REQUIRED = 'NOT_REQUIRED',
  PENDING = 'PENDING',
  DOCUMENTS_REQUESTED = 'DOCUMENTS_REQUESTED',
  DOCUMENTS_SUBMITTED = 'DOCUMENTS_SUBMITTED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  ADDITIONAL_INFO_REQUIRED = 'ADDITIONAL_INFO_REQUIRED',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

export enum SOFSource {
  EMPLOYMENT = 'EMPLOYMENT',
  SELF_EMPLOYMENT = 'SELF_EMPLOYMENT',
  BUSINESS_OWNERSHIP = 'BUSINESS_OWNERSHIP',
  INHERITANCE = 'INHERITANCE',
  INVESTMENTS = 'INVESTMENTS',
  PROPERTY_SALE = 'PROPERTY_SALE',
  LOTTERY_GAMBLING = 'LOTTERY_GAMBLING',
  PENSION = 'PENSION',
  SAVINGS = 'SAVINGS',
  GIFT = 'GIFT',
  LOAN = 'LOAN',
  OTHER = 'OTHER',
}

export interface SOFDocument {
  documentId: string;
  documentType: string;
  fileName: string;
  uploadedAt: Date;
  status: 'pending' | 'approved' | 'rejected';
  reviewNotes?: string;
}

@Entity('sof_verifications')
@Index(['tenantId', 'playerId', 'status'])
@Index(['status', 'createdAt'])
export class SOFVerification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  tenantId: string;

  @Column()
  @Index()
  playerId: string;

  @Column({
    type: 'enum',
    enum: SOFStatus,
    default: SOFStatus.PENDING,
  })
  status: SOFStatus;

  @Column({ type: 'text' })
  triggerReason: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  triggerAmount: number;

  @Column({ length: 3 })
  triggerCurrency: string;

  @Column({ nullable: true })
  jurisdiction: string;

  @Column({
    type: 'enum',
    enum: SOFSource,
    nullable: true,
  })
  declaredSource: SOFSource;

  @Column({ type: 'text', nullable: true })
  declaredSourceDetails: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  declaredAnnualIncome: number;

  @Column({ length: 3, nullable: true })
  declaredIncomeCurrency: string;

  @Column({ type: 'jsonb', default: [] })
  documents: SOFDocument[];

  @Column({ type: 'jsonb', nullable: true })
  additionalInfo: Record<string, any>;

  @Column({ nullable: true })
  requestedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  requestedAt: Date;

  @Column({ nullable: true })
  reviewedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ type: 'jsonb', nullable: true })
  auditTrail: Array<{
    action: string;
    performedBy: string;
    timestamp: Date;
    notes?: string;
    previousStatus?: string;
    newStatus?: string;
  }>;

  @Column({ type: 'timestamp', nullable: true })
  deadlineAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Index()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  verifiedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date; // When re-verification is required
}
