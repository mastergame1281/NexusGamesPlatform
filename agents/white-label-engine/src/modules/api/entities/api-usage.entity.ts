import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

@Entity('api_usage')
@Index(['tenantId', 'createdAt'])
@Index(['apiKeyId', 'createdAt'])
export class ApiUsage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'api_key_id' })
  @Index()
  apiKeyId: string;

  @Column()
  endpoint: string;

  @Column()
  method: string;

  @Column({ name: 'status_code' })
  statusCode: number;

  @Column({ type: 'int', name: 'response_time_ms' })
  responseTimeMs: number;

  @Column({ type: 'inet', nullable: true, name: 'ip_address' })
  ipAddress: string;

  @Column({ name: 'user_agent', nullable: true })
  userAgent: string;

  @Column({ type: 'jsonb', nullable: true, name: 'request_headers' })
  requestHeaders: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true, name: 'request_params' })
  requestParams: Record<string, any>;

  @Column({ type: 'text', nullable: true, name: 'error_message' })
  errorMessage: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
