import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LinkGeneratorService } from './link-generator.service';

@Injectable()
export class LandingPageService {
  constructor(
    private prisma: PrismaService,
    private linkGenerator: LinkGeneratorService,
  ) {}

  async createLandingPage(tenantId: string, data: {
    affiliateId: string;
    name: string;
    template: string;
    content: any;
  }) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const trackingLink = await this.linkGenerator.generateTrackingUrl({
      tenantId,
      affiliateId: data.affiliateId,
      materialType: 'LANDING_PAGE',
    });

    return this.prisma.marketingMaterial.create({
      data: {
        tenantId,
        affiliateId: data.affiliateId,
        type: 'LANDING_PAGE',
        name: data.name,
        trackingUrl: trackingLink.url,
        embedCode: JSON.stringify(data.content),
      },
    });
  }
}
