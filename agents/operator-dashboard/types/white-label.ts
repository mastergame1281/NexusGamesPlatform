export interface BrandConfig {
  logo?: string;
  favicon?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontFamily: string;
  fontUrl?: string;
}

export interface SiteConfig {
  domain: string;
  title: string;
  description: string;
  keywords: string[];
  sslEnabled: boolean;
  sslCertificate?: string;
}

export interface CustomCSS {
  id: string;
  name: string;
  css: string;
  enabled: boolean;
}

export interface WhiteLabelConfig {
  brand: BrandConfig;
  site: SiteConfig;
  customCSS: CustomCSS[];
}
