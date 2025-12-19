import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * PCI DSS Requirement 10: Track and monitor all access to cardholder data
 * Immutable audit log for cardholder data access
 */
@Entity('pci_access_logs')
@Index(['userId', 'accessedAt'])
@Index(['dataType', 'accessedAt'])
@Index(['tenantId', 'accessedAt'])
export class PCIAccessLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'user_email', nullable: true })
  userEmail: string;

  @Column({ name: 'data_type' })
  dataType: string; // 'PAN', 'CVV', 'CARD_TOKEN', etc.

  @Column({ name: 'action' })
  action: string; // 'VIEW', 'TOKENIZE', 'DETOKENIZE', 'MASK'

  @Column({ name: 'resource_id', nullable: true })
  resourceId: string; // Transaction ID, Payment ID, etc.

  @Column({ name: 'masked_value', nullable: true })
  maskedValue: string; // Store masked version for audit trail

  @Column({ name: 'ip_address' })
  ipAddress: string;

  @Column({ name: 'user_agent', nullable: true })
  userAgent: string;

  @Column({ name: 'request_id', nullable: true })
  requestId: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'access_granted', default: true })
  accessGranted: boolean;

  @Column({ name: 'denial_reason', nullable: true })
  denialReason: string;

  @CreateDateColumn({ name: 'accessed_at' })
  accessedAt: Date;

  // PCI DSS Requirement: Logs must be tamper-evident
  // No update or delete timestamps - logs are immutable
}
