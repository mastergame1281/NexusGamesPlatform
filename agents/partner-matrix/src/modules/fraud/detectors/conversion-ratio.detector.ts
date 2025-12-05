import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

export interface ConversionRatioResult {
  isFraud: boolean;
  riskScore: number;
  reason?: string;
  details?: any;
}

@Injectable()
export class ConversionRatioDetector {
  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  /**
   * Detect unusually high conversion rate for an affiliate
   */
  async detectHighConversionRate(affiliateId: string): Promise<ConversionRatioResult> {
    const last30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const suspiciousThreshold = this.config.get('fraud.conversionRate.suspiciousThreshold', 50); // 50%

    // Get click and conversion stats
    const [totalClicks, conversions] = await Promise.all([
      this.prisma.trackingClick.count({
        where: {
          affiliateId,
          timestamp: { gte: last30Days },
        },
      }),
      this.prisma.trackingClick.count({
        where: {
          affiliateId,
          timestamp: { gte: last30Days },
          converted: true,
        },
      }),
    ]);

    // Need minimum data to make determination
    if (totalClicks < 50) {
      return {
        isFraud: false,
        riskScore: 0,
        reason: 'Insufficient data for conversion analysis',
        details: {
          totalClicks,
          conversions,
        },
      };
    }

    const conversionRate = (conversions / totalClicks) * 100;

    // Industry average is typically 2-5%, anything above 50% is highly suspicious
    if (conversionRate > suspiciousThreshold) {
      const excessRate = conversionRate - suspiciousThreshold;
      const riskScore = Math.min(100, 70 + excessRate);

      return {
        isFraud: true,
        riskScore: Math.round(riskScore),
        reason: `Unusually high conversion rate: ${conversionRate.toFixed(1)}%`,
        details: {
          conversionRate: Math.round(conversionRate * 10) / 10,
          totalClicks,
          conversions,
          threshold: suspiciousThreshold,
          industryAverage: '2-5%',
        },
      };
    }

    return {
      isFraud: false,
      riskScore: Math.min(50, (conversionRate / suspiciousThreshold) * 50),
      details: {
        conversionRate: Math.round(conversionRate * 10) / 10,
        totalClicks,
        conversions,
      },
    };
  }

  /**
   * Detect suspicious FTD (First Time Deposit) conversion rate
   */
  async detectHighFTDRate(affiliateId: string): Promise<ConversionRatioResult> {
    const last30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // Get registration and FTD stats
    const [totalRegistrations, ftdCount] = await Promise.all([
      this.prisma.playerAttribution.count({
        where: {
          affiliateId,
          registrationDate: { gte: last30Days },
        },
      }),
      this.prisma.playerAttribution.count({
        where: {
          affiliateId,
          registrationDate: { gte: last30Days },
          firstDepositDate: { not: null },
        },
      }),
    ]);

    if (totalRegistrations < 20) {
      return {
        isFraud: false,
        riskScore: 0,
        reason: 'Insufficient registration data',
      };
    }

    const ftdRate = (ftdCount / totalRegistrations) * 100;

    // Typical FTD rate is 20-40%, anything above 70% is suspicious
    if (ftdRate > 70) {
      const riskScore = Math.min(100, 60 + (ftdRate - 70) * 2);

      return {
        isFraud: true,
        riskScore: Math.round(riskScore),
        reason: `Unusually high FTD rate: ${ftdRate.toFixed(1)}%`,
        details: {
          ftdRate: Math.round(ftdRate * 10) / 10,
          totalRegistrations,
          ftdCount,
          threshold: 70,
        },
      };
    }

    return {
      isFraud: false,
      riskScore: Math.min(40, (ftdRate / 70) * 40),
      details: {
        ftdRate: Math.round(ftdRate * 10) / 10,
        totalRegistrations,
        ftdCount,
      },
    };
  }

  /**
   * Detect suspiciously low click-to-registration ratio
   */
  async detectLowClickToRegRatio(affiliateId: string): Promise<ConversionRatioResult> {
    const last30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [totalClicks, registrations] = await Promise.all([
      this.prisma.trackingClick.count({
        where: {
          affiliateId,
          timestamp: { gte: last30Days },
        },
      }),
      this.prisma.playerAttribution.count({
        where: {
          affiliateId,
          registrationDate: { gte: last30Days },
        },
      }),
    ]);

    if (totalClicks < 100) {
      return {
        isFraud: false,
        riskScore: 0,
        reason: 'Insufficient click data',
      };
    }

    const regRate = (registrations / totalClicks) * 100;

    // Normal rate is 1-10%, if it's very low (<0.1%) or very high (>30%), it's suspicious
    if (regRate < 0.1 && totalClicks > 1000) {
      return {
        isFraud: true,
        riskScore: 65,
        reason: `Suspiciously low registration rate: ${regRate.toFixed(3)}%`,
        details: {
          registrationRate: Math.round(regRate * 1000) / 1000,
          totalClicks,
          registrations,
          possibleCause: 'Click fraud or bot traffic',
        },
      };
    }

    if (regRate > 30) {
      return {
        isFraud: true,
        riskScore: 75,
        reason: `Suspiciously high registration rate: ${regRate.toFixed(1)}%`,
        details: {
          registrationRate: Math.round(regRate * 10) / 10,
          totalClicks,
          registrations,
          possibleCause: 'Cookie stuffing or incentivized traffic',
        },
      };
    }

    return {
      isFraud: false,
      riskScore: 0,
      details: {
        registrationRate: Math.round(regRate * 10) / 10,
        totalClicks,
        registrations,
      },
    };
  }

  /**
   * Detect sudden spike in conversion rate
   */
  async detectConversionRateSpike(affiliateId: string): Promise<ConversionRatioResult> {
    const today = new Date();
    const last7Days = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    const previous30Days = new Date(today.getTime() - 37 * 24 * 60 * 60 * 1000);

    // Get recent 7-day conversion rate
    const [recentClicks, recentConversions] = await Promise.all([
      this.prisma.trackingClick.count({
        where: {
          affiliateId,
          timestamp: { gte: last7Days },
        },
      }),
      this.prisma.trackingClick.count({
        where: {
          affiliateId,
          timestamp: { gte: last7Days },
          converted: true,
        },
      }),
    ]);

    // Get historical 30-day conversion rate
    const [historicalClicks, historicalConversions] = await Promise.all([
      this.prisma.trackingClick.count({
        where: {
          affiliateId,
          timestamp: { gte: previous30Days, lt: last7Days },
        },
      }),
      this.prisma.trackingClick.count({
        where: {
          affiliateId,
          timestamp: { gte: previous30Days, lt: last7Days },
          converted: true,
        },
      }),
    ]);

    if (historicalClicks < 50 || recentClicks < 50) {
      return {
        isFraud: false,
        riskScore: 0,
        reason: 'Insufficient data for trend analysis',
      };
    }

    const recentRate = (recentConversions / recentClicks) * 100;
    const historicalRate = (historicalConversions / historicalClicks) * 100;

    // Check for spike (3x increase or more)
    if (recentRate > historicalRate * 3 && recentRate > 10) {
      const riskScore = Math.min(100, 70 + (recentRate / historicalRate) * 5);

      return {
        isFraud: true,
        riskScore: Math.round(riskScore),
        reason: `Sudden conversion rate spike: ${historicalRate.toFixed(1)}% → ${recentRate.toFixed(1)}%`,
        details: {
          recentRate: Math.round(recentRate * 10) / 10,
          historicalRate: Math.round(historicalRate * 10) / 10,
          increaseMultiplier: Math.round((recentRate / historicalRate) * 10) / 10,
          recentClicks,
          recentConversions,
        },
      };
    }

    return {
      isFraud: false,
      riskScore: 0,
      details: {
        recentRate: Math.round(recentRate * 10) / 10,
        historicalRate: Math.round(historicalRate * 10) / 10,
      },
    };
  }
}
