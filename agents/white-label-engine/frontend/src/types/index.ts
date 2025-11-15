export enum TenantStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  PENDING = 'PENDING',
  TRIAL = 'TRIAL',
  CANCELLED = 'CANCELLED',
}

export enum TenantTier {
  FREE = 'FREE',
  STARTER = 'STARTER',
  PROFESSIONAL = 'PROFESSIONAL',
  ENTERPRISE = 'ENTERPRISE',
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  subdomain: string;
  status: TenantStatus;
  tier: TenantTier;
  ownerEmail: string;
  ownerName: string;
  companyName?: string;
  country?: string;
  description?: string;
  resourceLimits: ResourceLimits;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceLimits {
  maxPlayers?: number;
  maxApiCallsPerDay?: number;
  maxStorageMB?: number;
  maxCustomDomains?: number;
  maxAdminUsers?: number;
  features?: string[];
}

export interface TenantTheme {
  id: string;
  tenantId: string;
  brandName: string;
  tagline?: string;
  logoUrl?: string;
  logoDarkUrl?: string;
  faviconUrl?: string;
  bannerUrl?: string;
  colors: ColorScheme;
  typography: Typography;
  layout: Layout;
  customCss?: string;
  seo?: SEO;
}

export interface ColorScheme {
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
}

export interface Typography {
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
}

export interface Layout {
  borderRadius: string;
  spacing: string;
  containerMaxWidth: string;
  headerHeight: string;
  sidebarWidth: string;
}

export interface SEO {
  title: string;
  description: string;
  keywords: string[];
  ogImage: string;
}

export interface TenantAsset {
  id: string;
  tenantId: string;
  key: string;
  type: string;
  filename: string;
  originalFilename: string;
  mimeType: string;
  size: number;
  url: string;
  width?: number;
  height?: number;
  metadata?: any;
  createdAt: string;
}

export interface ApiKey {
  id: string;
  tenantId: string;
  key: string;
  name: string;
  description?: string;
  status: string;
  scope: string;
  rateLimitPerMinute: number;
  rateLimitPerHour: number;
  rateLimitPerDay: number;
  totalRequests: number;
  lastUsedAt?: string;
  createdAt: string;
}

export interface ApiUsageStats {
  totalRequests: number;
  avgResponseTime: number;
  successRate: number;
  byEndpoint: Record<string, number>;
  byDate: Record<string, number>;
}
