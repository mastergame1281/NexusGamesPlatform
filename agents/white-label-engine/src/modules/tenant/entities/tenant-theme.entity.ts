import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToOne, JoinColumn } from 'typeorm';
import { Tenant } from './tenant.entity';

@Entity('tenant_themes')
export class TenantTheme {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', unique: true })
  tenantId: string;

  @Column({ name: 'brand_name' })
  brandName: string;

  @Column({ nullable: true })
  tagline: string;

  // Logo assets
  @Column({ name: 'logo_url', nullable: true })
  logoUrl: string;

  @Column({ name: 'logo_dark_url', nullable: true })
  logoDarkUrl: string;

  @Column({ name: 'favicon_url', nullable: true })
  faviconUrl: string;

  @Column({ name: 'banner_url', nullable: true })
  bannerUrl: string;

  // Color scheme
  @Column({ type: 'jsonb', name: 'colors' })
  colors: {
    primary: string;
    primaryHover: string;
    secondary: string;
    accent: string;
    background: string;
    surface: string;
    text: string;
    textSecondary: string;
    border: string;
    success: string;
    warning: string;
    error: string;
    info: string;
  };

  // Typography
  @Column({ type: 'jsonb', name: 'typography' })
  typography: {
    fontFamily: string;
    fontFamilyHeading: string;
    fontSize: {
      base: string;
      sm: string;
      lg: string;
      xl: string;
    };
    fontWeight: {
      normal: number;
      medium: number;
      bold: number;
    };
  };

  // Layout
  @Column({ type: 'jsonb', name: 'layout' })
  layout: {
    borderRadius: string;
    spacing: string;
    containerMaxWidth: string;
    headerHeight: string;
    sidebarWidth: string;
  };

  // Custom CSS
  @Column({ type: 'text', nullable: true, name: 'custom_css' })
  customCss: string;

  // Email branding
  @Column({ type: 'jsonb', name: 'email_template' })
  emailTemplate: {
    headerColor: string;
    footerColor: string;
    buttonColor: string;
    footerText: string;
    socialLinks: {
      facebook?: string;
      twitter?: string;
      instagram?: string;
      linkedin?: string;
    };
  };

  // SMS branding
  @Column({ type: 'jsonb', name: 'sms_template' })
  smsTemplate: {
    senderName: string;
    signature: string;
  };

  // SEO
  @Column({ type: 'jsonb', nullable: true })
  seo: {
    title: string;
    description: string;
    keywords: string[];
    ogImage: string;
  };

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToOne(() => Tenant, tenant => tenant.theme)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;
}
