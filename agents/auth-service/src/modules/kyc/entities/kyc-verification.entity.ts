import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum KycLevel {
  LEVEL_0 = 'LEVEL_0', // Unverified (limited deposits)
  LEVEL_1 = 'LEVEL_1', // Email + Phone verified
  LEVEL_2 = 'LEVEL_2', // ID verified (full access)
  LEVEL_3 = 'LEVEL_3', // Enhanced due diligence (high-value players)
}

export enum KycVerificationType {
  EMAIL = 'EMAIL',
  PHONE = 'PHONE',
  IDENTITY = 'IDENTITY',
  ADDRESS = 'ADDRESS',
  PEP_SCREENING = 'PEP_SCREENING',
  SANCTIONS_SCREENING = 'SANCTIONS_SCREENING',
  ENHANCED_DUE_DILIGENCE = 'ENHANCED_DUE_DILIGENCE',
}

export enum KycVerificationStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  SUBMITTED = 'SUBMITTED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

@Entity('kyc_verifications')
@Index(['playerId', 'tenantId'])
@Index(['tenantId', 'status'])
@Index(['tenantId', 'verificationType'])
export class KycVerification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  playerId: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  tenantId: string;

  @Column({
    type: 'enum',
    enum: KycVerificationType,
  })
  verificationType: KycVerificationType;

  @Column({
    type: 'enum',
    enum: KycVerificationStatus,
    default: KycVerificationStatus.PENDING,
  })
  status: KycVerificationStatus;

  @Column({
    type: 'enum',
    enum: KycLevel,
    nullable: true,
  })
  level: KycLevel;

  @Column({ type: 'varchar', length: 100, nullable: true })
  provider: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  providerVerificationId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  providerTransactionId: string;

  @Column({ type: 'jsonb', nullable: true })
  providerResponse: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  riskScore: number;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'varchar', length: 45, nullable: true })
  initiatedFromIp: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent: string;

  @Column({ type: 'timestamp', nullable: true })
  submittedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
