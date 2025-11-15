import { Injectable } from '@nestjs/common';
import { nanoid } from 'nanoid';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class LinkGeneratorService {
  constructor(private config: ConfigService) {}

  async generateTrackingUrl(params: {
    affiliateId: string;
    campaignId?: string;
    materialType?: string;
    customParams?: Record<string, string>;
  }): Promise<string> {
    const baseUrl = this.config.get('tracking.baseUrl') || 'https://example.com';
    const clickId = nanoid(16);

    const url = new URL(`${baseUrl}/track/click`);
    url.searchParams.set('aff', params.affiliateId);
    url.searchParams.set('cid', clickId);

    if (params.campaignId) {
      url.searchParams.set('campaign', params.campaignId);
    }

    if (params.materialType) {
      url.searchParams.set('type', params.materialType);
    }

    if (params.customParams) {
      Object.entries(params.customParams).forEach(([key, value]) => {
        url.searchParams.set(key, value);
      });
    }

    return url.toString();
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
