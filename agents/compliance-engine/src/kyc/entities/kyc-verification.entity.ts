import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum KycStatus {
  NOT_STARTED = 'NOT_STARTED',
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  DOCUMENTS_REQUIRED = 'DOCUMENTS_REQUIRED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

export enum KycLevel {
  BASIC = 'BASIC',
  STANDARD = 'STANDARD',
  ENHANCED = 'ENHANCED',
}

export enum DocumentType {
  PASSPORT = 'PASSPORT',
  NATIONAL_ID = 'NATIONAL_ID',
  DRIVING_LICENSE = 'DRIVING_LICENSE',
  UTILITY_BILL = 'UTILITY_BILL',
  BANK_STATEMENT = 'BANK_STATEMENT',
  TAX_DOCUMENT = 'TAX_DOCUMENT',
  SELFIE = 'SELFIE',
  OTHER = 'OTHER',
}

export enum DocumentStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

export interface KycDocument {
  documentId: string;
  type: DocumentType;
  fileName: string;
  mimeType: string;
  uploadedAt: Date;
  status: DocumentStatus;
  reviewedAt?: Date;
  reviewedBy?: string;
  rejectionReason?: string;
  expiryDate?: Date;
  extractedData?: Record<string, any>;
}

@Entity('kyc_verifications')
@Index(['tenantId', 'playerId'])
@Index(['status', 'createdAt'])
export class KycVerification {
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
    enum: KycStatus,
    default: KycStatus.NOT_STARTED,
  })
  status: KycStatus;

  @Column({
    type: 'enum',
    enum: KycLevel,
    default: KycLevel.BASIC,
  })
  level: KycLevel;

  @Column({ nullable: true })
  provider: string; // 'jumio', 'onfido', 'sumsub', 'mock'

  @Column({ nullable: true })
  providerReferenceId: string;

  @Column({ type: 'jsonb', nullable: true })
  providerResponse: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  playerData: {
    firstName?: string;
    lastName?: string;
    dateOfBirth?: string;
    nationality?: string;
    address?: {
      street?: string;
      city?: string;
      postcode?: string;
      country?: string;
    };
    email?: string;
    phone?: string;
  };

  @Column({ type: 'jsonb', default: [] })
  documents: KycDocument[];

  @Column({ type: 'jsonb', nullable: true })
  verificationResults: {
    identityVerified?: boolean;
    ageVerified?: boolean;
    addressVerified?: boolean;
    livenessChecked?: boolean;
    facialMatch?: boolean;
    documentAuthenticity?: boolean;
    amlScreening?: string;
    pepScreening?: string;
    riskScore?: number;
  };

  @Column({ nullable: true })
  jurisdiction: string;

  @Column({ nullable: true })
  reviewedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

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
  deadlineAt: Date; // Jurisdiction-specific deadline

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
  expiresAt: Date;
}
