import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { nanoid } from 'nanoid';

export interface TrackingEvent {
  type: 'CLICK' | 'IMPRESSION' | 'REGISTRATION' | 'DEPOSIT' | 'CONVERSION';
  tenantId: string;
  affiliateId: string;
  campaignId?: string;
  playerId?: string;
  clickId?: string;
  ip: string;
  userAgent: string;
  referrer?: string;
  landingPage?: string;
  data?: any;
}

@Injectable()
export class TrackingService {
  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
    @InjectQueue('tracking') private trackingQueue: Queue,
  ) {}

  async track(tenantId: string, eventData: Omit<TrackingEvent, 'tenantId'>): Promise<any> {
    const event: TrackingEvent = { ...eventData, tenantId };

    // Validate tracking
    const validation = await this.validateTracking(event);
    if (!validation.valid) {
      await this.logInvalidTracking(event, validation.reason || 'Validation failed');
      return { success: false, reason: validation.reason };
    }

    // Queue for async processing
    await this.trackingQueue.add('process-event', event);

    // Process based on type
    switch (event.type) {
      case 'CLICK':
        return this.trackClick(event);
      case 'IMPRESSION':
        return this.trackImpression(event);
      case 'REGISTRATION':
        return this.trackRegistration(event);
      case 'DEPOSIT':
        return this.trackDeposit(event);
      case 'CONVERSION':
        return this.trackConversion(event);
    }
  }

  private async trackClick(event: TrackingEvent) {
    const clickId = nanoid(32);

    const click = await this.prisma.trackingClick.create({
      data: {
        tenantId: event.tenantId,
        clickId,
        affiliateId: event.affiliateId,
        campaignId: event.campaignId,
        ipAddress: event.ip,
        userAgent: event.userAgent,
        referrer: event.referrer,
        landingPage: event.landingPage || '',
        deviceFingerprint: event.data?.deviceFingerprint,
        country: event.data?.country,
        region: event.data?.region,
        city: event.data?.city,
        source: event.data?.source,
        medium: event.data?.medium,
        term: event.data?.term,
        content: event.data?.content,
      },
    });

    // Update campaign stats
    if (event.campaignId) {
      await this.prisma.campaign.update({
        where: { id: event.campaignId },
        data: { clicks: { increment: 1 } },
      });
    }

    await this.eventEmitter.emitAsync('tracking.click', click);

    return { clickId, success: true };
  }

  private async trackImpression(event: TrackingEvent) {
    await this.prisma.trackingImpression.create({
      data: {
        tenantId: event.tenantId,
        affiliateId: event.affiliateId,
        campaignId: event.campaignId,
        materialId: event.data?.materialId,
        ipAddress: event.ip,
        userAgent: event.userAgent,
      },
    });

    // Update stats
    if (event.campaignId) {
      await this.prisma.campaign.update({
        where: { id: event.campaignId },
        data: { impressions: { increment: 1 } },
      });
    }

    if (event.data?.materialId) {
      await this.prisma.marketingMaterial.update({
        where: { id: event.data.materialId },
        data: { impressions: { increment: 1 } },
      });
    }

    await this.eventEmitter.emitAsync('tracking.impression', event);

    return { success: true };
  }

  private async trackRegistration(event: TrackingEvent) {
    if (!event.playerId || !event.clickId) {
      return { success: false, reason: 'Missing playerId or clickId' };
    }

    // Find the click
    const click = await this.prisma.trackingClick.findFirst({
      where: { clickId: event.clickId, tenantId: event.tenantId },
    });

    if (!click) {
      return { success: false, reason: 'Click not found' };
    }

    // Create attribution
    const attribution = await this.prisma.playerAttribution.create({
      data: {
        tenantId: event.tenantId,
        playerId: event.playerId,
        affiliateId: click.affiliateId,
        clickId: event.clickId,
        attributionType: 'LAST_CLICK',
        registrationDate: new Date(),
        source: click.source,
        medium: click.medium,
        campaign: click.campaignId,
        attributionChain: await this.buildAttributionChain(event.tenantId, click.affiliateId),
      },
    });

    // Mark click as converted
    await this.prisma.trackingClick.update({
      where: { clickId: event.clickId },
      data: {
        converted: true,
        convertedAt: new Date(),
      },
    });

    await this.eventEmitter.emitAsync('tracking.registration', attribution);

    return { success: true, attribution };
  }

  private async trackDeposit(event: TrackingEvent) {
    if (!event.playerId) {
      return { success: false, reason: 'Missing playerId' };
    }

    // Find attribution
    const attribution = await this.prisma.playerAttribution.findFirst({
      where: { playerId: event.playerId, tenantId: event.tenantId },
    });

    if (!attribution) {
      return { success: false, reason: 'No attribution found' };
    }

    // Update first deposit if not set
    if (!attribution.firstDepositDate) {
      await this.prisma.playerAttribution.update({
        where: { playerId: event.playerId },
        data: { firstDepositDate: new Date() },
      });

      // Update campaign conversion
      if (attribution.campaign) {
        await this.prisma.campaign.update({
          where: { id: attribution.campaign },
          data: { conversions: { increment: 1 } },
        });
      }
    }

    await this.eventEmitter.emitAsync('tracking.deposit', {
      ...event,
      attribution,
    });

    return { success: true };
  }

  private async trackConversion(event: TrackingEvent) {
    // Similar to deposit tracking
    return this.trackDeposit(event);
  }

  private async validateTracking(event: TrackingEvent): Promise<{
    valid: boolean;
    reason?: string;
  }> {
    // Check if affiliate exists and is active
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: event.affiliateId, tenantId: event.tenantId },
    });

    if (!affiliate) {
      return { valid: false, reason: 'Affiliate not found' };
    }

    if (affiliate.status !== 'ACTIVE') {
      return { valid: false, reason: 'Affiliate not active' };
    }

    // Basic fraud checks would go here
    return { valid: true };
  }

  private async logInvalidTracking(event: TrackingEvent, reason: string) {
    // Log to fraud detection system
    await this.eventEmitter.emitAsync('tracking.invalid', {
      event,
      reason,
      timestamp: new Date(),
    });
  }

  private async buildAttributionChain(tenantId: string, affiliateId: string): Promise<any> {
    const chain = [];
    let currentId: string | null = affiliateId;

    while (currentId) {
      const affiliate: any = await this.prisma.affiliate.findFirst({
        where: { id: currentId, tenantId },
        select: {
          id: true,
          code: true,
          companyName: true,
          type: true,
          tierLevel: true,
          parentId: true,
        },
      });

      if (!affiliate) break;

      chain.push({
        affiliateId: affiliate.id,
        code: affiliate.code,
        type: affiliate.type,
        level: affiliate.tierLevel,
      });

      currentId = affiliate.parentId;
    }

    return chain;
  }

  // Alias method for Kafka consumer compatibility
  async trackEvent(event: TrackingEvent): Promise<any> {
    return this.track(event.tenantId, event);
  }

  async getClickStats(tenantId: string, affiliateId: string, startDate: Date, endDate: Date) {
    const clicks = await this.prisma.trackingClick.count({
      where: {
        tenantId,
        affiliateId,
        timestamp: {
          gte: startDate,
          lte: endDate,
        },
      },
    });

    const conversions = await this.prisma.trackingClick.count({
      where: {
        tenantId,
        affiliateId,
        converted: true,
        timestamp: {
          gte: startDate,
          lte: endDate,
        },
      },
    });

    return {
      clicks,
      conversions,
      conversionRate: clicks > 0 ? (conversions / clicks) * 100 : 0,
    };
  }
}
