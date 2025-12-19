import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

export interface AttributionData {
  clickId?: string;
  cookies?: any;
  ip: string;
  device?: string;
  referrer?: string;
}

export interface AttributionResult {
  affiliateId: string | null;
  clickId: string | null;
  source: string;
  subAffiliates: string[];
  campaign?: string;
  landingPage?: string;
}

@Injectable()
export class AttributionService {
  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  async determine(data: AttributionData): Promise<AttributionResult> {
    // Priority 1: Direct click ID
    if (data.clickId) {
      const click = await this.findClick(data.clickId);
      if (click && this.isWithinAttributionWindow(click.timestamp)) {
        return {
          affiliateId: click.affiliateId,
          clickId: data.clickId,
          source: 'CLICK',
          subAffiliates: await this.getSubAffiliates(click.affiliateId),
          campaign: click.campaignId || undefined,
          landingPage: click.landingPage,
        };
      }
    }

    // Priority 2: Cookie-based attribution
    if (data.cookies?.affiliateClick) {
      const click = await this.findClick(data.cookies.affiliateClick);
      if (click && this.isWithinAttributionWindow(click.timestamp)) {
        return {
          affiliateId: click.affiliateId,
          clickId: click.clickId,
          source: 'COOKIE',
          subAffiliates: await this.getSubAffiliates(click.affiliateId),
          campaign: click.campaignId || undefined,
        };
      }
    }

    // Priority 3: Device fingerprint
    if (data.device) {
      const recentClick = await this.findRecentClickByDevice(data.device);
      if (recentClick && this.isWithinAttributionWindow(recentClick.timestamp)) {
        return {
          affiliateId: recentClick.affiliateId,
          clickId: recentClick.clickId,
          source: 'DEVICE',
          subAffiliates: await this.getSubAffiliates(recentClick.affiliateId),
        };
      }
    }

    // Priority 4: IP-based (short window only)
    const ipClick = await this.findRecentClickByIp(data.ip);
    if (ipClick && this.isWithinShortWindow(ipClick.timestamp)) {
      return {
        affiliateId: ipClick.affiliateId,
        clickId: ipClick.clickId,
        source: 'IP',
        subAffiliates: await this.getSubAffiliates(ipClick.affiliateId),
      };
    }

    // No attribution found
    return {
      affiliateId: null,
      clickId: null,
      source: 'ORGANIC',
      subAffiliates: [],
    };
  }

  private async findClick(clickId: string) {
    return this.prisma.trackingClick.findUnique({
      where: { clickId },
    });
  }

  private async findRecentClickByDevice(deviceFingerprint: string) {
    const clicks = await this.prisma.trackingClick.findMany({
      where: { deviceFingerprint },
      orderBy: { timestamp: 'desc' },
      take: 1,
    });

    return clicks[0] || null;
  }

  private async findRecentClickByIp(ip: string) {
    const clicks = await this.prisma.trackingClick.findMany({
      where: { ipAddress: ip },
      orderBy: { timestamp: 'desc' },
      take: 1,
    });

    return clicks[0] || null;
  }

  private isWithinAttributionWindow(timestamp: Date): boolean {
    const windowSeconds = this.config.get<number>('tracking.attributionWindow') || 2592000; // 30 days
    const now = new Date();
    const diffSeconds = (now.getTime() - timestamp.getTime()) / 1000;
    return diffSeconds <= windowSeconds;
  }

  private isWithinShortWindow(timestamp: Date): boolean {
    const now = new Date();
    const diffMinutes = (now.getTime() - timestamp.getTime()) / 1000 / 60;
    return diffMinutes <= 30; // 30 minutes for IP-based
  }

  private async getSubAffiliates(affiliateId: string): Promise<string[]> {
    const subAffiliates: string[] = [];
    let current = await this.prisma.affiliate.findUnique({
      where: { id: affiliateId },
      select: { parentId: true },
    });

    while (current?.parentId) {
      subAffiliates.push(current.parentId);
      current = await this.prisma.affiliate.findUnique({
        where: { id: current.parentId },
        select: { parentId: true },
      });
    }

    return subAffiliates;
  }

  async getPlayerAttribution(tenantId: string, playerId: string) {
    return this.prisma.playerAttribution.findFirst({
      where: { playerId, tenantId },
      include: {
        affiliate: {
          select: {
            id: true,
            code: true,
            companyName: true,
            type: true,
          },
        },
      },
    });
  }

  async updateAttribution(playerId: string, data: Partial<any>) {
    return this.prisma.playerAttribution.update({
      where: { playerId },
      data,
    });
  }
}
