import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { Tenant } from './tenant.entity';

export enum AssetType {
  LOGO = 'LOGO',
  FAVICON = 'FAVICON',
  BANNER = 'BANNER',
  BACKGROUND = 'BACKGROUND',
  ICON = 'ICON',
  IMAGE = 'IMAGE',
  DOCUMENT = 'DOCUMENT',
  VIDEO = 'VIDEO',
  FONT = 'FONT',
  OTHER = 'OTHER',
}

@Entity('tenant_assets')
@Index(['tenantId', 'type'])
@Index(['tenantId', 'key'], { unique: true })
export class TenantAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column()
  key: string;

  @Column({ type: 'enum', enum: AssetType })
  type: AssetType;

  @Column()
  filename: string;

  @Column({ name: 'original_filename' })
  originalFilename: string;

  @Column({ name: 'mime_type' })
  mimeType: string;

  @Column({ type: 'bigint' })
  size: number;

  @Column()
  path: string;

  @Column()
  url: string;

  @Column({ nullable: true })
  alt: string;

  @Column({ type: 'int', nullable: true })
  width: number;

  @Column({ type: 'int', nullable: true })
  height: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    variations?: {
      thumbnail?: string;
      small?: string;
      medium?: string;
      large?: string;
    };
    optimized?: boolean;
    hash?: string;
  };

  @Column({ name: 'is_public', default: true })
  isPublic: boolean;

  @Column({ name: 'download_count', default: 0 })
  downloadCount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @ManyToOne(() => Tenant, tenant => tenant.assets)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;
}
