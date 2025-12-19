import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LinkGeneratorService } from './link-generator.service';

@Injectable()
export class BannerService {
  constructor(
    private prisma: PrismaService,
    private linkGenerator: LinkGeneratorService,
  ) {}

  async createBanner(tenantId: string, data: {
    affiliateId: string;
    name: string;
    width: number;
    height: number;
    imageUrl: string;
    campaignId?: string;
  }) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const trackingLink = await this.linkGenerator.generateTrackingUrl({
      tenantId,
      affiliateId: data.affiliateId,
      campaignId: data.campaignId,
      materialType: 'BANNER',
    });

    const embedCode = this.generateEmbedCode({
      imageUrl: data.imageUrl,
      trackingUrl: trackingLink.url,
      width: data.width,
      height: data.height,
      alt: data.name,
    });

    return this.prisma.marketingMaterial.create({
      data: {
        tenantId,
        affiliateId: data.affiliateId,
        type: 'BANNER',
        name: data.name,
        trackingUrl: trackingLink.url,
        embedCode,
        imageUrl: data.imageUrl,
        width: data.width,
        height: data.height,
      },
    });
  }

  private generateEmbedCode(params: {
    imageUrl: string;
    trackingUrl: string;
    width: number;
    height: number;
    alt: string;
  }): string {
    return `<a href="${params.trackingUrl}" target="_blank">
  <img src="${params.imageUrl}" width="${params.width}" height="${params.height}" alt="${params.alt}" />
</a>`;
  }
}
