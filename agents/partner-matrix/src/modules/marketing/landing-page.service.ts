import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LinkGeneratorService } from './link-generator.service';

@Injectable()
export class LandingPageService {
  constructor(
    private prisma: PrismaService,
    private linkGenerator: LinkGeneratorService,
  ) {}

  async createLandingPage(data: {
    affiliateId: string;
    name: string;
    template: string;
    content: any;
  }) {
    const trackingLink = await this.linkGenerator.generateTrackingUrl({
      affiliateId: data.affiliateId,
      materialType: 'LANDING_PAGE',
    });

    return this.prisma.marketingMaterial.create({
      data: {
        affiliateId: data.affiliateId,
        type: 'LANDING_PAGE',
        name: data.name,
        trackingUrl: trackingLink.url,
        embedCode: JSON.stringify(data.content),
      },
    });
  }
}
