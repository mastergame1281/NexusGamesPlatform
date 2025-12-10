import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class MarketingService {
  constructor(private prisma: PrismaService) {}

  async getMaterials(tenantId: string, affiliateId: string, type?: string) {
    return this.prisma.marketingMaterial.findMany({
      where: {
        tenantId,
        affiliateId,
        type: type as any,
        isActive: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getMaterialPerformance(tenantId: string, materialId: string) {
    const material = await this.prisma.marketingMaterial.findFirst({
      where: { id: materialId, tenantId },
    });

    if (!material) {
      throw new Error('Marketing material not found');
    }

    const ctr = material.clicks > 0
      ? (material.clicks / material.impressions) * 100
      : 0;

    const conversionRate = material.clicks > 0
      ? (material.conversions / material.clicks) * 100
      : 0;

    return {
      impressions: material.impressions,
      clicks: material.clicks,
      conversions: material.conversions,
      ctr,
      conversionRate,
    };
  }
}
