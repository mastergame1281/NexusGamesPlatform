import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum ApiKeyStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  REVOKED = 'REVOKED',
  EXPIRED = 'EXPIRED',
}

export enum ApiKeyScope {
  READ = 'READ',
  WRITE = 'WRITE',
  FULL = 'FULL',
}

@Entity('tenant_api_keys')
@Index(['tenantId', 'key'], { unique: true })
@Index(['key'])
export class TenantApiKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ unique: true })
  key: string;

  @Column({ select: false })
  secret: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ApiKeyStatus, default: ApiKeyStatus.ACTIVE })
  status: ApiKeyStatus;

  @Column({ type: 'enum', enum: ApiKeyScope, default: ApiKeyScope.READ })
  scope: ApiKeyScope;

  // Rate limiting
  @Column({ type: 'int', name: 'rate_limit_per_minute', default: 60 })
  rateLimitPerMinute: number;

  @Column({ type: 'int', name: 'rate_limit_per_hour', default: 1000 })
  rateLimitPerHour: number;

  @Column({ type: 'int', name: 'rate_limit_per_day', default: 10000 })
  rateLimitPerDay: number;

  // Usage tracking
  @Column({ type: 'bigint', name: 'total_requests', default: 0 })
  totalRequests: number;

  @Column({ type: 'timestamp', nullable: true, name: 'last_used_at' })
  lastUsedAt: Date;

  @Column({ type: 'inet', nullable: true, name: 'last_used_ip' })
  lastUsedIp: string;

  // IP whitelisting
  @Column({ type: 'jsonb', nullable: true, name: 'allowed_ips' })
  allowedIps: string[];

  // Webhook endpoints
  @Column({ type: 'jsonb', nullable: true, name: 'webhook_urls' })
  webhookUrls: {
    url: string;
    events: string[];
    secret: string;
  }[];

  // Permissions
  @Column({ type: 'jsonb', name: 'permissions' })
  permissions: {
    endpoints: string[];
    methods: string[];
    resources: string[];
  };

  // Expiration
  @Column({ type: 'timestamp', nullable: true, name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'revoked_at' })
  revokedAt: Date;
}
