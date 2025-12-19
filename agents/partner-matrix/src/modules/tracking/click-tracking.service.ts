import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import UAParser from 'ua-parser-js';
import * as geoip from 'geoip-lite';

@Injectable()
export class ClickTrackingService {
  constructor(private prisma: PrismaService) {}

  async processClick(tenantId: string, data: {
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
        tenantId,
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

  async getClickDetails(tenantId: string, clickId: string) {
    return this.prisma.trackingClick.findFirst({
      where: { clickId, tenantId },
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
    tenantId: string,
    affiliateId: string,
    startDate: Date,
    endDate: Date,
  ) {
    return this.prisma.trackingClick.findMany({
      where: {
        tenantId,
        affiliateId,
        timestamp: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: { timestamp: 'desc' },
    });
  }

  async getClickAnalytics(tenantId: string, affiliateId: string, period: string) {
    const { startDate, endDate } = this.getPeriodDates(period);

    const [totalClicks, uniqueIps, conversions, registrations, deposits] = await Promise.all([
      this.prisma.trackingClick.count({
        where: { tenantId, affiliateId, timestamp: { gte: startDate, lte: endDate } },
      }),
      this.prisma.trackingClick.findMany({
        where: { tenantId, affiliateId, timestamp: { gte: startDate, lte: endDate } },
        select: { ipAddress: true },
        distinct: ['ipAddress'],
      }),
      this.prisma.trackingClick.count({
        where: { tenantId, affiliateId, converted: true, timestamp: { gte: startDate, lte: endDate } },
      }),
      this.prisma.playerAttribution.count({
        where: { tenantId, affiliateId, registrationDate: { gte: startDate, lte: endDate } },
      }),
      this.prisma.playerAttribution.count({
        where: { tenantId, affiliateId, firstDepositDate: { gte: startDate, lte: endDate } },
      }),
    ]);

    // By source distribution
    const sourceData = await this.prisma.trackingClick.groupBy({
      by: ['source'],
      where: { tenantId, affiliateId, timestamp: { gte: startDate, lte: endDate } },
      _count: { source: true },
    });

    const bySource: Record<string, number> = {};
    sourceData.forEach((s: any) => {
      bySource[s.source || 'direct'] = s._count.source;
    });

    // By day data
    const clicksByDay = await this.prisma.trackingClick.groupBy({
      by: ['timestamp'],
      where: { tenantId, affiliateId, timestamp: { gte: startDate, lte: endDate } },
      _count: true,
    });

    // Group by date (simplified)
    const byDay: Array<{ date: string; clicks: number; conversions: number }> = [];
    const dateMap = new Map<string, { clicks: number; conversions: number }>();

    clicksByDay.forEach((c: any) => {
      const date = new Date(c.timestamp).toISOString().split('T')[0];
      const existing = dateMap.get(date) || { clicks: 0, conversions: 0 };
      existing.clicks += c._count;
      dateMap.set(date, existing);
    });

    dateMap.forEach((value, key) => {
      byDay.push({ date: key, clicks: value.clicks, conversions: value.conversions });
    });

    return {
      totalClicks,
      uniqueClicks: uniqueIps.length,
      conversions,
      conversionRate: totalClicks > 0 ? parseFloat(((conversions / totalClicks) * 100).toFixed(2)) : 0,
      registrations,
      deposits,
      bySource,
      byDay: byDay.sort((a, b) => a.date.localeCompare(b.date)),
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
