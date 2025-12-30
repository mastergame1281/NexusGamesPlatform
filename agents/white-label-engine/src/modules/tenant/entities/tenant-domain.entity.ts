import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, ManyToOne, JoinColumn } from 'typeorm';
import { Tenant } from './tenant.entity';

export enum DomainStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  FAILED = 'FAILED',
  SUSPENDED = 'SUSPENDED',
}

export enum SslStatus {
  NONE = 'NONE',
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  FAILED = 'FAILED',
}

export enum PortalType {
  PLAYER = 'player',
  AFFILIATE = 'affiliate',
  ADMIN = 'admin',
}

@Entity('tenant_domains')
@Index(['domain'], { unique: true })
@Index(['tenantId', 'isPrimary'])
export class TenantDomain {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ unique: true })
  domain: string;

  @Column({ name: 'is_primary', default: false })
  isPrimary: boolean;

  @Column({ name: 'is_subdomain', default: true })
  isSubdomain: boolean;

  @Column({
    type: 'enum',
    enum: PortalType,
    default: PortalType.PLAYER,
    name: 'portal_type',
  })
  portalType: PortalType;

  @Column({ type: 'enum', enum: DomainStatus, default: DomainStatus.PENDING })
  status: DomainStatus;

  @Column({ type: 'enum', enum: SslStatus, default: SslStatus.NONE, name: 'ssl_status' })
  sslStatus: SslStatus;

  @Column({ type: 'text', nullable: true, name: 'ssl_certificate' })
  sslCertificate: string;

  @Column({ type: 'text', nullable: true, name: 'ssl_private_key' })
  sslPrivateKey: string;

  @Column({ type: 'timestamp', nullable: true, name: 'ssl_expires_at' })
  sslExpiresAt: Date;

  @Column({ type: 'text', nullable: true, name: 'ssl_issuer' })
  sslIssuer: string;

  @Column({ type: 'jsonb', nullable: true, name: 'dns_records' })
  dnsRecords: {
    type: string;
    name: string;
    value: string;
    verified: boolean;
  }[];

  @Column({ name: 'dns_verified', default: false })
  dnsVerified: boolean;

  @Column({ type: 'timestamp', nullable: true, name: 'verified_at' })
  verifiedAt: Date;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => Tenant, tenant => tenant.domains)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;
}
