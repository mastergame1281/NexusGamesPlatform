import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { FraudService } from './fraud.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class FraudDetectionService {
  constructor(
    private prisma: PrismaService,
    private fraudService: FraudService,
    private config: ConfigService,
  ) {}

  async detectClickFraud(data: {
    affiliateId: string;
    ipAddress: string;
  }): Promise<{ isFraud: boolean; reason?: string }> {
    const oneHourAgo = new Date(Date.now() - 3600000);

    const recentClicks = await this.prisma.trackingClick.count({
      where: {
        affiliateId: data.affiliateId,
        ipAddress: data.ipAddress,
        timestamp: { gte: oneHourAgo },
      },
    });

    const maxClicksPerHour = this.config.get('fraud.maxClicksPerHour') || 1000;

    if (recentClicks > maxClicksPerHour) {
      await this.fraudService.logFraud({
        type: 'CLICK_FRAUD',
        severity: 'HIGH',
        affiliateId: data.affiliateId,
        ipAddress: data.ipAddress,
        description: `Excessive clicks from IP: ${recentClicks} in last hour`,
        data: { clickCount: recentClicks },
        actionTaken: 'BLOCKED',
      });

      return { isFraud: true, reason: 'Excessive clicks from IP' };
    }

    return { isFraud: false };
  }

  async detectConversionFraud(data: {
    affiliateId: string;
    playerId: string;
  }): Promise<{ isFraud: boolean; reason?: string }> {
    const existing = await this.prisma.playerAttribution.findUnique({
      where: { playerId: data.playerId },
    });

    if (existing && existing.affiliateId !== data.affiliateId) {
      return { isFraud: true, reason: 'Player already attributed to another affiliate' };
    }

    return { isFraud: false };
  }
}
