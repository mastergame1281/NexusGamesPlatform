import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import UAParser from 'ua-parser-js';
import * as geoip from 'geoip-lite';

@Injectable()
export class ClickTrackingService {
  constructor(private prisma: PrismaService) {}

  async processClick(data: {
    clickId: string;
    affiliateId: string;
    campaignId?: string;
    ip: string;
    userAgent: string;
    referrer?: string;
    landingPage: string;
    utmParams?: any;
  }) {
    // Parse user agent
    const ua = new UAParser(data.userAgent);
    const device = ua.getResult();

    // Get geo data
    const geo = geoip.lookup(data.ip);

    // Create device fingerprint
    const deviceFingerprint = this.createDeviceFingerprint({
      ip: data.ip,
      userAgent: data.userAgent,
      device,
    });

    // Store click
    const click = await this.prisma.trackingClick.create({
      data: {
        clickId: data.clickId,
        affiliateId: data.affiliateId,
        campaignId: data.campaignId,
        ipAddress: data.ip,
        userAgent: data.userAgent,
        deviceFingerprint,
        referrer: data.referrer,
        landingPage: data.landingPage,
        source: data.utmParams?.source,
        medium: data.utmParams?.medium,
        term: data.utmParams?.term,
        content: data.utmParams?.content,
        country: geo?.country,
        region: geo?.region,
        city: geo?.city,
      },
    });

    return click;
  }

  private createDeviceFingerprint(data: {
    ip: string;
    userAgent: string;
    device: any;
  }): string {
    const components = [
      data.ip,
      data.device.browser.name,
      data.device.browser.version,
      data.device.os.name,
      data.device.os.version,
    ];

    // Simple hash
    return Buffer.from(components.join('|')).toString('base64');
  }

  async getClickDetails(clickId: string) {
    return this.prisma.trackingClick.findUnique({
      where: { clickId },
      include: {
        affiliate: {
          select: {
            id: true,
            code: true,
            companyName: true,
          },
        },
        campaign: true,
      },
    });
  }

  async getClicksByAffiliate(
    affiliateId: string,
    startDate: Date,
    endDate: Date,
  ) {
    return this.prisma.trackingClick.findMany({
      where: {
        affiliateId,
        timestamp: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: { timestamp: 'desc' },
    });
  }

  async getClickAnalytics(affiliateId: string, period: string) {
    const { startDate, endDate } = this.getPeriodDates(period);

    const totalClicks = await this.prisma.trackingClick.count({
      where: {
        affiliateId,
        timestamp: { gte: startDate, lte: endDate },
      },
    });

    const uniqueIps = await this.prisma.trackingClick.findMany({
      where: {
        affiliateId,
        timestamp: { gte: startDate, lte: endDate },
      },
      select: { ipAddress: true },
      distinct: ['ipAddress'],
    });

    const conversions = await this.prisma.trackingClick.count({
      where: {
        affiliateId,
        converted: true,
        timestamp: { gte: startDate, lte: endDate },
      },
    });

    // Geographic distribution
    const geoDistribution = await this.prisma.$queryRaw`
      SELECT country, COUNT(*) as count
      FROM tracking_clicks
      WHERE affiliate_id = ${affiliateId}
        AND timestamp >= ${startDate}
        AND timestamp <= ${endDate}
      GROUP BY country
      ORDER BY count DESC
      LIMIT 10
    `;

    return {
      totalClicks,
      uniqueClicks: uniqueIps.length,
      conversions,
      conversionRate: totalClicks > 0 ? (conversions / totalClicks) * 100 : 0,
      geoDistribution,
    };
  }

  private getPeriodDates(period: string): { startDate: Date; endDate: Date } {
    const endDate = new Date();
    let startDate = new Date();

    switch (period) {
      case 'today':
        startDate.setHours(0, 0, 0, 0);
        break;
      case 'week':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case 'month':
        startDate.setMonth(startDate.getMonth() - 1);
        break;
      case 'year':
        startDate.setFullYear(startDate.getFullYear() - 1);
        break;
      default:
        startDate.setDate(startDate.getDate() - 30);
    }

    return { startDate, endDate };
  }
}
