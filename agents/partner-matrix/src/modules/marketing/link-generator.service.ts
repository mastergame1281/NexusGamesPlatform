import { Injectable } from '@nestjs/common';
import { nanoid } from 'nanoid';
import { ConfigService } from '@nestjs/config';

export interface GeneratedLink {
  url: string;
  shortUrl: string;
  qrCode: string;
}

@Injectable()
export class LinkGeneratorService {
  constructor(private config: ConfigService) {}

  async generateTrackingUrl(params: {
    tenantId?: string; // Optional for backward compatibility
    affiliateId: string;
    campaignId?: string;
    campaign?: string;
    source?: string;
    medium?: string;
    landingPage?: string;
    materialType?: string;
    customParams?: Record<string, string>;
  }): Promise<GeneratedLink> {
    const baseUrl = this.config.get('TRACKING_BASE_URL') || 'https://nexusgames.xyz';
    const shortDomain = this.config.get('SHORT_URL_DOMAIN') || 'https://nxg.xyz';
    const shortCode = nanoid(8);

    const url = new URL(`${baseUrl}/ref/${params.affiliateId}`);

    if (params.campaignId || params.campaign) {
      url.searchParams.set('c', params.campaignId || params.campaign || '');
    }
    if (params.source) {
      url.searchParams.set('s', params.source);
    }
    if (params.medium) {
      url.searchParams.set('m', params.medium);
    }
    if (params.landingPage) {
      url.searchParams.set('lp', params.landingPage);
    }
    if (params.materialType) {
      url.searchParams.set('type', params.materialType);
    }
    if (params.customParams) {
      Object.entries(params.customParams).forEach(([key, value]) => {
        url.searchParams.set(key, value);
      });
    }

    const fullUrl = url.toString();
    const shortUrl = `${shortDomain}/r/${shortCode}`;

    // Generate QR code as base64 (simple placeholder - in production use qrcode library)
    const qrCode = this.generateQrCodeBase64(fullUrl);

    return {
      url: fullUrl,
      shortUrl,
      qrCode,
    };
  }

  private generateQrCodeBase64(url: string): string {
    // Placeholder - in production integrate with qrcode library
    // Returns a simple SVG QR code placeholder encoded as base64
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">
      <rect width="200" height="200" fill="white"/>
      <text x="100" y="100" text-anchor="middle" font-size="12">QR: ${url.slice(0, 30)}...</text>
    </svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  }

  generateDeepLink(params: {
    affiliateId: string;
    targetUrl: string;
    campaignId?: string;
  }): string {
    const trackingParams = `?aff=${params.affiliateId}&cid=${nanoid(16)}${
      params.campaignId ? `&campaign=${params.campaignId}` : ''
    }`;

    return `${params.targetUrl}${trackingParams}`;
  }
}
