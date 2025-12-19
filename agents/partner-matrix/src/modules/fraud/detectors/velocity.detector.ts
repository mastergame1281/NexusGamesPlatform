import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

export interface VelocityDetectionResult {
  isFraud: boolean;
  riskScore: number;
  reason?: string;
  details?: any;
}

@Injectable()
export class VelocityDetector {
  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  /**
   * Detect excessive click velocity per affiliate
   */
  async detectClickVelocity(affiliateId: string, ipAddress?: string): Promise<VelocityDetectionResult> {
    const timeWindow = this.config.get('fraud.velocity.timeWindowMinutes', 60); // 60 minutes
    const threshold = this.config.get('fraud.velocity.clickThreshold', 1000); // 1000 clicks per hour

    const windowStart = new Date(Date.now() - timeWindow * 60 * 1000);

    const where: any = {
      affiliateId,
      timestamp: { gte: windowStart },
    };

    if (ipAddress) {
      where.ipAddress = ipAddress;
    }

    const clickCount = await this.prisma.trackingClick.count({ where });

    if (clickCount > threshold) {
      const clicksPerMinute = clickCount / timeWindow;
      const riskScore = Math.min(100, 70 + (clickCount - threshold) / 10);

      return {
        isFraud: true,
        riskScore: Math.round(riskScore),
        reason: `Excessive click velocity: ${clickCount} clicks in ${timeWindow} minutes`,
        details: {
          clickCount,
          timeWindowMinutes: timeWindow,
          clicksPerMinute: Math.round(clicksPerMinute * 100) / 100,
          threshold,
        },
      };
    }

    return {
      isFraud: false,
      riskScore: Math.min(50, (clickCount / threshold) * 50),
    };
  }

  /**
   * Detect rapid conversion velocity (suspicious when too many conversions in short time)
   */
  async detectConversionVelocity(affiliateId: string): Promise<VelocityDetectionResult> {
    const timeWindow = this.config.get('fraud.velocity.conversionTimeWindowMinutes', 60);
    const threshold = this.config.get('fraud.velocity.conversionThreshold', 50);

    const windowStart = new Date(Date.now() - timeWindow * 60 * 1000);

    const conversionCount = await this.prisma.trackingClick.count({
      where: {
        affiliateId,
        converted: true,
        convertedAt: { gte: windowStart },
      },
    });

    if (conversionCount > threshold) {
      const riskScore = Math.min(100, 75 + (conversionCount - threshold) / 2);

      return {
        isFraud: true,
        riskScore: Math.round(riskScore),
        reason: `Suspicious conversion velocity: ${conversionCount} conversions in ${timeWindow} minutes`,
        details: {
          conversionCount,
          timeWindowMinutes: timeWindow,
          threshold,
        },
      };
    }

    return {
      isFraud: false,
      riskScore: Math.min(40, (conversionCount / threshold) * 40),
    };
  }

  /**
   * Detect registration velocity from same affiliate
   */
  async detectRegistrationVelocity(affiliateId: string): Promise<VelocityDetectionResult> {
    const timeWindow = this.config.get('fraud.velocity.registrationTimeWindowHours', 24);
    const threshold = this.config.get('fraud.velocity.registrationThreshold', 100);

    const windowStart = new Date(Date.now() - timeWindow * 60 * 60 * 1000);

    const registrationCount = await this.prisma.playerAttribution.count({
      where: {
        affiliateId,
        registrationDate: { gte: windowStart },
      },
    });

    if (registrationCount > threshold) {
      const riskScore = Math.min(100, 70 + (registrationCount - threshold) / 5);

      return {
        isFraud: true,
        riskScore: Math.round(riskScore),
        reason: `Excessive registration velocity: ${registrationCount} registrations in ${timeWindow} hours`,
        details: {
          registrationCount,
          timeWindowHours: timeWindow,
          threshold,
        },
      };
    }

    return {
      isFraud: false,
      riskScore: Math.min(35, (registrationCount / threshold) * 35),
    };
  }
}
