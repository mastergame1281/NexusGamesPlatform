import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DocumentType {
  PASSPORT = 'PASSPORT',
  DRIVERS_LICENSE = 'DRIVERS_LICENSE',
  NATIONAL_ID = 'NATIONAL_ID',
  RESIDENCE_PERMIT = 'RESIDENCE_PERMIT',
  UTILITY_BILL = 'UTILITY_BILL',
  BANK_STATEMENT = 'BANK_STATEMENT',
  TAX_DOCUMENT = 'TAX_DOCUMENT',
  SELFIE = 'SELFIE',
  LIVENESS_VIDEO = 'LIVENESS_VIDEO',
  OTHER = 'OTHER',
}

export enum DocumentStatus {
  UPLOADED = 'UPLOADED',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

/**
 * KYC Document Entity
 * NEVER stores actual document content - only metadata and provider references
 * Actual documents are stored securely in provider's system or encrypted S3
 */
@Entity('kyc_documents')
@Index(['playerId', 'tenantId'])
@Index(['verificationId'])
@Index(['tenantId', 'documentType'])
export class KycDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  playerId: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  tenantId: string;

  @Column({ type: 'uuid' })
  verificationId: string;

  @Column({
    type: 'enum',
    enum: DocumentType,
  })
  documentType: DocumentType;

  @Column({
    type: 'enum',
    enum: DocumentStatus,
    default: DocumentStatus.UPLOADED,
  })
  status: DocumentStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  provider: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  providerDocumentId: string;

  // Document metadata (NOT the actual document)
  @Column({ type: 'varchar', length: 255, nullable: true })
  fileName: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  mimeType: string;

  @Column({ type: 'bigint', nullable: true })
  fileSize: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  fileHash: string; // SHA-256 hash for integrity verification

  // Extracted document information
  @Column({ type: 'varchar', length: 255, nullable: true })
  documentNumber: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  issuingCountry: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  issuingAuthority: string;

  @Column({ type: 'date', nullable: true })
  issueDate: Date;

  @Column({ type: 'date', nullable: true })
  expiryDate: Date;

  @Column({ type: 'varchar', length: 255, nullable: true })
  documentHolderName: string;

  @Column({ type: 'date', nullable: true })
  documentHolderDob: Date;

  // Verification results
  @Column({ type: 'boolean', nullable: true })
  isAuthentic: boolean;

  @Column({ type: 'boolean', nullable: true })
  isExpired: boolean;

  @Column({ type: 'boolean', nullable: true })
  isReadable: boolean;

  @Column({ type: 'int', nullable: true })
  qualityScore: number;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  @Column({ type: 'jsonb', nullable: true })
  extractedData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  verificationResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  verifiedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  verifiedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
