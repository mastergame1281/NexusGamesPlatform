import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

export interface GeoAnomalyResult {
  isFraud: boolean;
  riskScore: number;
  reason?: string;
  details?: any;
}

@Injectable()
export class GeoAnomalyDetector {
  constructor(private prisma: PrismaService) {}

  /**
   * Detect geo mismatch between click location and registration location
   */
  async detectGeoMismatch(playerId: string, registrationCountry: string): Promise<GeoAnomalyResult> {
    // Get player attribution with click data
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId },
    });

    if (!attribution || !attribution.clickId) {
      return {
        isFraud: false,
        riskScore: 0,
        reason: 'No click data available for comparison',
      };
    }

    // Get click information
    const click = await this.prisma.trackingClick.findUnique({
      where: { clickId: attribution.clickId },
      select: {
        country: true,
        ipAddress: true,
        timestamp: true,
      },
    });

    if (!click || !click.country) {
      return {
        isFraud: false,
        riskScore: 10,
        reason: 'Click country data not available',
      };
    }

    // Check if countries match
    if (click.country !== registrationCountry) {
      // Calculate time between click and registration
      const clickTime = new Date(click.timestamp).getTime();
      const regTime = new Date(attribution.registrationDate).getTime();
      const hoursDiff = (regTime - clickTime) / (1000 * 60 * 60);

      // Higher risk if registration happens quickly after click with different country
      const timeBasedRisk = hoursDiff < 1 ? 30 : hoursDiff < 24 ? 20 : 10;
      const baseRisk = 50;
      const riskScore = Math.min(100, baseRisk + timeBasedRisk);

      return {
        isFraud: true,
        riskScore,
        reason: `Geo mismatch: Click from ${click.country}, registration from ${registrationCountry}`,
        details: {
          clickCountry: click.country,
          registrationCountry,
          hoursBetween: Math.round(hoursDiff * 10) / 10,
          clickIp: click.ipAddress,
        },
      };
    }

    return {
      isFraud: false,
      riskScore: 0,
      reason: 'Countries match',
    };
  }

  /**
   * Detect if affiliate has suspicious geographic distribution
   */
  async detectSuspiciousGeoDistribution(affiliateId: string): Promise<GeoAnomalyResult> {
    const last7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    // Get click country distribution
    const clicks = await this.prisma.trackingClick.findMany({
      where: {
        affiliateId,
        timestamp: { gte: last7Days },
      },
      select: {
        country: true,
      },
    });

    if (clicks.length < 100) {
      // Not enough data to make determination
      return {
        isFraud: false,
        riskScore: 0,
        reason: 'Insufficient data for geo analysis',
      };
    }

    // Count countries
    const countryCount = new Map<string, number>();
    clicks.forEach((click) => {
      if (click.country) {
        countryCount.set(click.country, (countryCount.get(click.country) || 0) + 1);
      }
    });

    const totalClicks = clicks.length;
    const uniqueCountries = countryCount.size;

    // Check for suspicious patterns
    // 1. Too many countries (potential bot network)
    if (uniqueCountries > 50 && totalClicks > 1000) {
      return {
        isFraud: true,
        riskScore: 75,
        reason: `Suspicious geo distribution: ${uniqueCountries} countries in 7 days`,
        details: {
          uniqueCountries,
          totalClicks,
          averageClicksPerCountry: Math.round(totalClicks / uniqueCountries),
        },
      };
    }

    // 2. Single country dominance (>95% from one country, suspicious for global offer)
    const maxCountryClicks = Math.max(...countryCount.values());
    const dominancePercentage = (maxCountryClicks / totalClicks) * 100;

    if (dominancePercentage > 95 && uniqueCountries > 1) {
      const dominantCountry = Array.from(countryCount.entries()).find(
        ([_, count]) => count === maxCountryClicks,
      )?.[0];

      return {
        isFraud: true,
        riskScore: 60,
        reason: `Single country dominance: ${dominancePercentage.toFixed(1)}% from ${dominantCountry}`,
        details: {
          dominantCountry,
          dominancePercentage: Math.round(dominancePercentage * 10) / 10,
          uniqueCountries,
        },
      };
    }

    return {
      isFraud: false,
      riskScore: 0,
      details: {
        uniqueCountries,
        totalClicks,
      },
    };
  }

  /**
   * Detect impossible travel (same user from different countries in short time)
   */
  async detectImpossibleTravel(ipAddress: string, currentCountry: string): Promise<GeoAnomalyResult> {
    const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Get recent clicks from same IP
    const recentClicks = await this.prisma.trackingClick.findMany({
      where: {
        ipAddress,
        timestamp: { gte: last24Hours },
      },
      select: {
        country: true,
        timestamp: true,
      },
      orderBy: {
        timestamp: 'desc',
      },
      take: 10,
    });

    if (recentClicks.length < 2) {
      return {
        isFraud: false,
        riskScore: 0,
      };
    }

    // Check for country changes
    const countries = new Set(recentClicks.map((c) => c.country).filter(Boolean));

    if (countries.size > 1) {
      // Calculate time between country changes
      let minHoursBetweenCountries = Infinity;
      for (let i = 0; i < recentClicks.length - 1; i++) {
        if (recentClicks[i].country !== recentClicks[i + 1].country) {
          const hoursDiff =
            (new Date(recentClicks[i].timestamp).getTime() -
              new Date(recentClicks[i + 1].timestamp).getTime()) /
            (1000 * 60 * 60);
          minHoursBetweenCountries = Math.min(minHoursBetweenCountries, hoursDiff);
        }
      }

      // If countries changed in less than 2 hours, it's suspicious
      if (minHoursBetweenCountries < 2) {
        return {
          isFraud: true,
          riskScore: 85,
          reason: `Impossible travel: ${countries.size} countries in ${Math.round(minHoursBetweenCountries * 10) / 10} hours`,
          details: {
            countries: Array.from(countries),
            minHoursBetweenCountries: Math.round(minHoursBetweenCountries * 10) / 10,
            ipAddress,
          },
        };
      }
    }

    return {
      isFraud: false,
      riskScore: countries.size > 1 ? 30 : 0,
    };
  }
}
