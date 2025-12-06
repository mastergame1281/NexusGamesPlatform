import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

export interface DuplicateDeviceResult {
  isFraud: boolean;
  riskScore: number;
  reason?: string;
  details?: any;
}

@Injectable()
export class DuplicateDeviceDetector {
  constructor(private prisma: PrismaService) {}

  /**
   * Detect same device fingerprint used across multiple affiliates
   */
  async detectCrossAffiliateDevice(
    deviceFingerprint: string,
    currentAffiliateId: string,
  ): Promise<DuplicateDeviceResult> {
    if (!deviceFingerprint) {
      return {
        isFraud: false,
        riskScore: 0,
        reason: 'No device fingerprint available',
      };
    }

    const last30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // Find all clicks with this device fingerprint
    const clicks = await this.prisma.trackingClick.findMany({
      where: {
        deviceFingerprint,
        timestamp: { gte: last30Days },
      },
      select: {
        affiliateId: true,
        timestamp: true,
        converted: true,
      },
      orderBy: {
        timestamp: 'desc',
      },
    });

    if (clicks.length < 2) {
      return {
        isFraud: false,
        riskScore: 0,
      };
    }

    // Count unique affiliates
    const affiliateIds = new Set(clicks.map((c) => c.affiliateId));
    const uniqueAffiliates = affiliateIds.size;

    if (uniqueAffiliates > 1) {
      // Count conversions
      const conversions = clicks.filter((c) => c.converted).length;
      const conversionRate = (conversions / clicks.length) * 100;

      // Higher risk if device is used by many affiliates with conversions
      let riskScore = 40 + uniqueAffiliates * 10;

      if (conversions > 0) {
        riskScore += 20;
      }

      if (conversionRate > 50) {
        riskScore += 20;
      }

      riskScore = Math.min(100, riskScore);

      return {
        isFraud: true,
        riskScore,
        reason: `Device fingerprint shared across ${uniqueAffiliates} affiliates`,
        details: {
          deviceFingerprint: deviceFingerprint.slice(0, 16) + '...',
          uniqueAffiliates,
          totalClicks: clicks.length,
          conversions,
          conversionRate: Math.round(conversionRate * 10) / 10,
          affiliateIds: Array.from(affiliateIds),
        },
      };
    }

    return {
      isFraud: false,
      riskScore: 0,
    };
  }

  /**
   * Detect device reuse pattern within single affiliate (cookie stuffing)
   */
  async detectDeviceReuse(deviceFingerprint: string, affiliateId: string): Promise<DuplicateDeviceResult> {
    if (!deviceFingerprint) {
      return {
        isFraud: false,
        riskScore: 0,
      };
    }

    const last7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    // Count clicks from this device for this affiliate
    const clickCount = await this.prisma.trackingClick.count({
      where: {
        deviceFingerprint,
        affiliateId,
        timestamp: { gte: last7Days },
      },
    });

    // Excessive clicks from same device is suspicious
    if (clickCount > 100) {
      const riskScore = Math.min(100, 50 + clickCount / 10);

      return {
        isFraud: true,
        riskScore: Math.round(riskScore),
        reason: `Excessive clicks from same device: ${clickCount} clicks in 7 days`,
        details: {
          deviceFingerprint: deviceFingerprint.slice(0, 16) + '...',
          clickCount,
          timeWindowDays: 7,
        },
      };
    }

    return {
      isFraud: false,
      riskScore: Math.min(30, clickCount / 5),
    };
  }

  /**
   * Detect same device used for multiple player registrations
   */
  async detectMultiAccountDevice(deviceFingerprint: string): Promise<DuplicateDeviceResult> {
    if (!deviceFingerprint) {
      return {
        isFraud: false,
        riskScore: 0,
      };
    }

    // Find clicks with this fingerprint that converted
    const clicks = await this.prisma.trackingClick.findMany({
      where: {
        deviceFingerprint,
        converted: true,
      },
      select: {
        clickId: true,
        affiliateId: true,
        timestamp: true,
      },
    });

    if (clicks.length < 2) {
      return {
        isFraud: false,
        riskScore: 0,
      };
    }

    // Get player attributions for these clicks
    const playerCount = await this.prisma.playerAttribution.count({
      where: {
        clickId: {
          in: clicks.map((c) => c.clickId),
        },
      },
    });

    // Multiple players from same device is suspicious
    if (playerCount > 1) {
      // Check if registrations happened close together
      const timestamps = clicks.map((c) => new Date(c.timestamp).getTime());
      const minTime = Math.min(...timestamps);
      const maxTime = Math.max(...timestamps);
      const daysBetween = (maxTime - minTime) / (1000 * 60 * 60 * 24);

      let riskScore = 50 + playerCount * 10;

      // Higher risk if accounts created within short timeframe
      if (daysBetween < 1) {
        riskScore += 30;
      } else if (daysBetween < 7) {
        riskScore += 20;
      }

      riskScore = Math.min(100, riskScore);

      return {
        isFraud: true,
        riskScore: Math.round(riskScore),
        reason: `${playerCount} player accounts registered from same device`,
        details: {
          deviceFingerprint: deviceFingerprint.slice(0, 16) + '...',
          playerCount,
          daysBetween: Math.round(daysBetween * 10) / 10,
          affiliates: [...new Set(clicks.map((c) => c.affiliateId))],
        },
      };
    }

    return {
      isFraud: false,
      riskScore: 0,
    };
  }
}
