import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';
import { FraudService } from './fraud.service';
import { VelocityDetector } from './detectors/velocity.detector';
import { GeoAnomalyDetector } from './detectors/geo-anomaly.detector';
import { DuplicateDeviceDetector } from './detectors/duplicate-device.detector';
import { ConversionRatioDetector } from './detectors/conversion-ratio.detector';
import { ConfigService } from '@nestjs/config';

interface FraudCheckResult {
  isFraud: boolean;
  overallRiskScore: number;
  detections: Array<{
    detector: string;
    isFraud: boolean;
    riskScore: number;
    reason?: string;
    details?: any;
  }>;
  action: 'ALLOW' | 'FLAG' | 'BLOCK';
  shouldBlockAffiliate: boolean;
}

@Injectable()
export class FraudOrchestrator {
  private readonly logger = new Logger(FraudOrchestrator.name);

  constructor(
    private prisma: PrismaService,
    private fraudService: FraudService,
    private eventEmitter: EventEmitter2,
    private velocityDetector: VelocityDetector,
    private geoAnomalyDetector: GeoAnomalyDetector,
    private duplicateDeviceDetector: DuplicateDeviceDetector,
    private conversionRatioDetector: ConversionRatioDetector,
    private config: ConfigService,
  ) {}

  /**
   * Run comprehensive fraud checks on a click event
   */
  async checkClickFraud(data: {
    affiliateId: string;
    clickId: string;
    ipAddress: string;
    deviceFingerprint?: string;
    country?: string;
  }): Promise<FraudCheckResult> {
    const detections = [];

    // 1. Velocity checks
    const velocityCheck = await this.velocityDetector.detectClickVelocity(
      data.affiliateId,
      data.ipAddress,
    );
    detections.push({
      detector: 'VelocityDetector',
      ...velocityCheck,
    });

    // 2. Device duplication checks
    if (data.deviceFingerprint) {
      const deviceCheck = await this.duplicateDeviceDetector.detectCrossAffiliateDevice(
        data.deviceFingerprint,
        data.affiliateId,
      );
      detections.push({
        detector: 'DuplicateDeviceDetector',
        ...deviceCheck,
      });

      const deviceReuseCheck = await this.duplicateDeviceDetector.detectDeviceReuse(
        data.deviceFingerprint,
        data.affiliateId,
      );
      detections.push({
        detector: 'DeviceReuseDetector',
        ...deviceReuseCheck,
      });
    }

    // 3. Geo checks
    if (data.country) {
      const impossibleTravelCheck = await this.geoAnomalyDetector.detectImpossibleTravel(
        data.ipAddress,
        data.country,
      );
      detections.push({
        detector: 'ImpossibleTravelDetector',
        ...impossibleTravelCheck,
      });
    }

    // Calculate overall risk score (weighted average)
    const weights = {
      VelocityDetector: 0.3,
      DuplicateDeviceDetector: 0.25,
      DeviceReuseDetector: 0.2,
      ImpossibleTravelDetector: 0.25,
    };

    let overallRiskScore = 0;
    let totalWeight = 0;

    detections.forEach((det) => {
      const weight = weights[det.detector as keyof typeof weights] || 0.1;
      overallRiskScore += det.riskScore * weight;
      totalWeight += weight;
    });

    overallRiskScore = Math.round(overallRiskScore / totalWeight);

    // Determine action based on risk score
    const blockThreshold = this.config.get('fraud.blockThreshold', 90);
    const flagThreshold = this.config.get('fraud.flagThreshold', 70);

    let action: 'ALLOW' | 'FLAG' | 'BLOCK' = 'ALLOW';
    let shouldBlockAffiliate = false;

    if (overallRiskScore >= blockThreshold) {
      action = 'BLOCK';
      shouldBlockAffiliate = true;
    } else if (overallRiskScore >= flagThreshold) {
      action = 'FLAG';
    }

    const isFraud = detections.some((d) => d.isFraud);

    // Log fraud if detected
    if (isFraud) {
      await this.logFraudDetection('CLICK_FRAUD', data.affiliateId, overallRiskScore, detections);
    }

    // Auto-block affiliate if risk is critical
    if (shouldBlockAffiliate) {
      await this.blockAffiliate(data.affiliateId, overallRiskScore, detections);
    }

    return {
      isFraud,
      overallRiskScore,
      detections,
      action,
      shouldBlockAffiliate,
    };
  }

  /**
   * Run comprehensive fraud checks on a conversion event
   */
  async checkConversionFraud(data: {
    affiliateId: string;
    playerId: string;
    registrationCountry?: string;
  }): Promise<FraudCheckResult> {
    const detections = [];

    // 1. Conversion velocity
    const conversionVelocityCheck = await this.velocityDetector.detectConversionVelocity(
      data.affiliateId,
    );
    detections.push({
      detector: 'ConversionVelocityDetector',
      ...conversionVelocityCheck,
    });

    // 2. Geo mismatch
    if (data.registrationCountry) {
      const geoMismatchCheck = await this.geoAnomalyDetector.detectGeoMismatch(
        data.playerId,
        data.registrationCountry,
      );
      detections.push({
        detector: 'GeoMismatchDetector',
        ...geoMismatchCheck,
      });
    }

    // Calculate risk score
    const weights = {
      ConversionVelocityDetector: 0.5,
      GeoMismatchDetector: 0.5,
    };

    let overallRiskScore = 0;
    let totalWeight = 0;

    detections.forEach((det) => {
      const weight = weights[det.detector as keyof typeof weights] || 0.1;
      overallRiskScore += det.riskScore * weight;
      totalWeight += weight;
    });

    overallRiskScore = Math.round(overallRiskScore / totalWeight);

    const blockThreshold = this.config.get('fraud.blockThreshold', 90);
    const flagThreshold = this.config.get('fraud.flagThreshold', 70);

    let action: 'ALLOW' | 'FLAG' | 'BLOCK' = 'ALLOW';
    let shouldBlockAffiliate = false;

    if (overallRiskScore >= blockThreshold) {
      action = 'BLOCK';
      shouldBlockAffiliate = true;
    } else if (overallRiskScore >= flagThreshold) {
      action = 'FLAG';
    }

    const isFraud = detections.some((d) => d.isFraud);

    if (isFraud) {
      await this.logFraudDetection('CONVERSION_FRAUD', data.affiliateId, overallRiskScore, detections);
    }

    if (shouldBlockAffiliate) {
      await this.blockAffiliate(data.affiliateId, overallRiskScore, detections);
    }

    return {
      isFraud,
      overallRiskScore,
      detections,
      action,
      shouldBlockAffiliate,
    };
  }

  /**
   * Run periodic fraud analysis on affiliate
   */
  async analyzeAffiliatePattern(affiliateId: string): Promise<FraudCheckResult> {
    const detections = [];

    // 1. Conversion rate checks
    const conversionRateCheck = await this.conversionRatioDetector.detectHighConversionRate(
      affiliateId,
    );
    detections.push({
      detector: 'ConversionRateDetector',
      ...conversionRateCheck,
    });

    const ftdRateCheck = await this.conversionRatioDetector.detectHighFTDRate(affiliateId);
    detections.push({
      detector: 'FTDRateDetector',
      ...ftdRateCheck,
    });

    const clickToRegCheck = await this.conversionRatioDetector.detectLowClickToRegRatio(affiliateId);
    detections.push({
      detector: 'ClickToRegRatioDetector',
      ...clickToRegCheck,
    });

    const spikeCheck = await this.conversionRatioDetector.detectConversionRateSpike(affiliateId);
    detections.push({
      detector: 'ConversionSpikeDetector',
      ...spikeCheck,
    });

    // 2. Registration velocity
    const regVelocityCheck = await this.velocityDetector.detectRegistrationVelocity(affiliateId);
    detections.push({
      detector: 'RegistrationVelocityDetector',
      ...regVelocityCheck,
    });

    // 3. Geo distribution
    const geoDistributionCheck = await this.geoAnomalyDetector.detectSuspiciousGeoDistribution(
      affiliateId,
    );
    detections.push({
      detector: 'GeoDistributionDetector',
      ...geoDistributionCheck,
    });

    // Calculate weighted risk score
    const weights = {
      ConversionRateDetector: 0.25,
      FTDRateDetector: 0.2,
      ClickToRegRatioDetector: 0.15,
      ConversionSpikeDetector: 0.15,
      RegistrationVelocityDetector: 0.15,
      GeoDistributionDetector: 0.1,
    };

    let overallRiskScore = 0;
    let totalWeight = 0;

    detections.forEach((det) => {
      const weight = weights[det.detector as keyof typeof weights] || 0.1;
      overallRiskScore += det.riskScore * weight;
      totalWeight += weight;
    });

    overallRiskScore = Math.round(overallRiskScore / totalWeight);

    const blockThreshold = this.config.get('fraud.blockThreshold', 90);
    const flagThreshold = this.config.get('fraud.flagThreshold', 70);

    let action: 'ALLOW' | 'FLAG' | 'BLOCK' = 'ALLOW';
    let shouldBlockAffiliate = false;

    if (overallRiskScore >= blockThreshold) {
      action = 'BLOCK';
      shouldBlockAffiliate = true;
    } else if (overallRiskScore >= flagThreshold) {
      action = 'FLAG';
    }

    const isFraud = detections.some((d) => d.isFraud);

    if (isFraud) {
      await this.logFraudDetection('SUSPICIOUS_PATTERN', affiliateId, overallRiskScore, detections);
    }

    if (shouldBlockAffiliate) {
      await this.blockAffiliate(affiliateId, overallRiskScore, detections);
    }

    return {
      isFraud,
      overallRiskScore,
      detections,
      action,
      shouldBlockAffiliate,
    };
  }

  /**
   * Log fraud detection
   */
  private async logFraudDetection(
    type: string,
    affiliateId: string,
    riskScore: number,
    detections: any[],
  ) {
    const fraudReasons = detections.filter((d) => d.isFraud).map((d) => d.reason);

    // Map type string to FraudAlertType enum
    const alertTypeMap: Record<string, any> = {
      'CLICK_FRAUD': 'CLICK_FRAUD',
      'CONVERSION_FRAUD': 'SUSPICIOUS_PATTERN',
      'SUSPICIOUS_PATTERN': 'SUSPICIOUS_PATTERN',
      'VELOCITY': 'VELOCITY',
      'UNUSUAL_PATTERN': 'UNUSUAL_PATTERN',
    };

    const fraudAlertType = alertTypeMap[type] || 'SUSPICIOUS_PATTERN';

    // Map severity level
    const severityLevel = riskScore >= 90 ? 'CRITICAL' : riskScore >= 70 ? 'HIGH' : 'MEDIUM';

    await this.fraudService.createAlert({
      type: fraudAlertType as any,
      severity: severityLevel as any,
      affiliateId,
      ipAddress: '',
      description: fraudReasons.join('; ') || 'Fraud detected',
      data: { detections },
      riskScore,
    });

    // Emit real-time alert
    await this.eventEmitter.emitAsync('fraud.alert.created', {
      type,
      affiliateId,
      riskScore,
      detections,
    });

    this.logger.warn(`Fraud detected for affiliate ${affiliateId}: Risk score ${riskScore}`);
  }

  /**
   * Auto-block affiliate if risk score exceeds threshold
   */
  private async blockAffiliate(affiliateId: string, riskScore: number, detections: any[]) {
    try {
      await this.prisma.affiliate.update({
        where: { id: affiliateId },
        data: {
          status: 'SUSPENDED',
          metadata: {
            suspensionReason: 'Automatic fraud detection',
            riskScore,
            suspendedAt: new Date().toISOString(),
            detections: detections.filter((d) => d.isFraud),
          },
        },
      });

      await this.eventEmitter.emitAsync('affiliate.blocked', {
        affiliateId,
        reason: 'Fraud detection',
        riskScore,
      });

      this.logger.warn(`Affiliate ${affiliateId} auto-blocked due to fraud (risk score: ${riskScore})`);
    } catch (error) {
      this.logger.error(`Failed to block affiliate ${affiliateId}:`, error);
    }
  }

  /**
   * Event listener for click tracking
   */
  @OnEvent('tracking.click')
  async handleClickEvent(event: any) {
    const autoCheckEnabled = this.config.get('fraud.autoCheckClicks', true);
    if (!autoCheckEnabled) return;

    try {
      await this.checkClickFraud({
        affiliateId: event.affiliateId,
        clickId: event.clickId,
        ipAddress: event.ipAddress,
        deviceFingerprint: event.deviceFingerprint,
        country: event.country,
      });
    } catch (error) {
      this.logger.error('Error checking click fraud:', error);
    }
  }

  /**
   * Event listener for player registration
   */
  @OnEvent('player.registered')
  async handleRegistrationEvent(event: any) {
    const autoCheckEnabled = this.config.get('fraud.autoCheckConversions', true);
    if (!autoCheckEnabled) return;

    try {
      await this.checkConversionFraud({
        affiliateId: event.affiliateId,
        playerId: event.playerId,
        registrationCountry: event.country,
      });
    } catch (error) {
      this.logger.error('Error checking conversion fraud:', error);
    }
  }
}
