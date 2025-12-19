import {
  Entity,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { Dispute } from './dispute.entity';

export enum EvidenceType {
  SCREENSHOT = 'SCREENSHOT',
  DOCUMENT = 'DOCUMENT',
  EMAIL = 'EMAIL',
  CHAT_LOG = 'CHAT_LOG',
  TRANSACTION_RECORD = 'TRANSACTION_RECORD',
  BANK_STATEMENT = 'BANK_STATEMENT',
  ID_DOCUMENT = 'ID_DOCUMENT',
  RECEIPT = 'RECEIPT',
  VIDEO = 'VIDEO',
  OTHER = 'OTHER',
}

export enum EvidenceSource {
  PLAYER = 'PLAYER',
  PLATFORM = 'PLATFORM',
  PROVIDER = 'PROVIDER',
  SYSTEM = 'SYSTEM',
}

@Entity('dispute_evidence')
@Index(['disputeId', 'type'])
export class DisputeEvidence extends BaseEntity {
  @Column({ name: 'dispute_id' })
  disputeId: string;

  @ManyToOne(() => Dispute, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dispute_id' })
  dispute: Dispute;

  @Column({ name: 'evidence_reference', unique: true })
  evidenceReference: string;

  @Column({
    type: 'enum',
    enum: EvidenceType,
    default: EvidenceType.DOCUMENT,
  })
  type: EvidenceType;

  @Column({
    type: 'enum',
    enum: EvidenceSource,
    default: EvidenceSource.PLAYER,
  })
  source: EvidenceSource;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ name: 'file_name', nullable: true })
  fileName: string;

  @Column({ name: 'file_path', nullable: true })
  filePath: string;

  @Column({ name: 'file_size', nullable: true })
  fileSize: number;

  @Column({ name: 'mime_type', nullable: true })
  mimeType: string;

  @Column({ name: 'file_url', nullable: true })
  fileUrl: string;

  @Column({ name: 'uploaded_by' })
  uploadedBy: string;

  @Column({ name: 'uploaded_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  uploadedAt: Date;

  @Column({ name: 'is_verified', default: false })
  isVerified: boolean;

  @Column({ name: 'verified_by', nullable: true })
  verifiedBy: string;

  @Column({ name: 'verified_at', type: 'timestamp', nullable: true })
  verifiedAt: Date;

  @Column({ name: 'verification_notes', type: 'text', nullable: true })
  verificationNotes: string;

  @Column({ name: 'is_confidential', default: false })
  isConfidential: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  content: string; // For text-based evidence like emails, chat logs
}
