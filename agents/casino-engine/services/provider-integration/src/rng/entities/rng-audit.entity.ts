import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

/**
 * GLI-19 §3 Compliant RNG Audit Trail Entity
 * Maintains comprehensive audit log for all RNG operations
 */
@Entity('rng_audit_log')
@Index(['createdAt'])
@Index(['operation'])
export class RngAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'operation_type' })
  operation: string;

  @Column({ name: 'request_params', type: 'jsonb' })
  requestParams: Record<string, any>;

  @Column({ name: 'result_hash' })
  resultHash: string;

  @Column({ name: 'entropy_source' })
  entropySource: string;

  @Column({ name: 'seed_version', nullable: true })
  seedVersion: string;

  @Column({ name: 'execution_time_ms', type: 'int' })
  executionTimeMs: number;

  @Column({ name: 'user_id', nullable: true })
  userId: string;

  @Column({ name: 'session_id', nullable: true })
  sessionId: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
