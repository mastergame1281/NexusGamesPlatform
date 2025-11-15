import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ImpressionTrackingService {
  constructor(private prisma: PrismaService) {}

  async trackImpression(data: {
    affiliateId: string;
    campaignId?: string;
    materialId?: string;
    ip: string;
    userAgent: string;
  }) {
    return this.prisma.trackingImpression.create({
      data: {
        affiliateId: data.affiliateId,
        campaignId: data.campaignId,
        materialId: data.materialId,
        ipAddress: data.ip,
        userAgent: data.userAgent,
      },
    });
  }

  async getImpressionStats(
    affiliateId: string,
    startDate: Date,
    endDate: Date,
  ) {
    const total = await this.prisma.trackingImpression.count({
      where: {
        affiliateId,
        timestamp: {
          gte: startDate,
          lte: endDate,
        },
      },
    });

    const byMaterial = await this.prisma.$queryRaw`
      SELECT material_id, COUNT(*) as count
      FROM tracking_impressions
      WHERE affiliate_id = ${affiliateId}
        AND timestamp >= ${startDate}
        AND timestamp <= ${endDate}
        AND material_id IS NOT NULL
      GROUP BY material_id
      ORDER BY count DESC
    `;

    return {
      total,
      byMaterial,
    };
  }
}
