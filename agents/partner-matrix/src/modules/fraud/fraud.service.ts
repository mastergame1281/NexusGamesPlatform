import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class FraudService {
  private readonly logger = new Logger(FraudService.name);

  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  async logFraud(data: {
    type: string;
    severity: string;
    affiliateId?: string;
    playerId?: string;
    ipAddress: string;
    description: string;
    data: any;
    actionTaken?: string;
  }) {
    return this.prisma.fraudLog.create({ data });
  }

  async getFraudLogs(filters?: {
    affiliateId?: string;
    type?: string;
    startDate?: Date;
    endDate?: Date;
  }) {
    return this.prisma.fraudLog.findMany({
      where: {
        affiliateId: filters?.affiliateId,
        type: filters?.type,
        createdAt: {
          gte: filters?.startDate,
          lte: filters?.endDate,
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  /**
   * Check bet patterns for potential fraud
   */
  async checkBetPattern(
    playerId: string,
    betData: { betAmount: number; gameId: string; timestamp: Date },
  ): Promise<void> {
    // Get player attribution to find affiliate
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId },
    });

    if (!attribution) {
      return;
    }

    // Check for unusual betting patterns
    const patterns = await this.detectBetPatterns(playerId, betData);

    if (patterns.suspicious) {
      await this.logFraud({
        type: patterns.type || 'UNUSUAL_PATTERN',
        severity: patterns.severity || 'MEDIUM',
        affiliateId: attribution.affiliateId,
        playerId,
        ipAddress: '',
        description: patterns.description || 'Suspicious betting pattern detected',
        data: {
          betAmount: betData.betAmount,
          gameId: betData.gameId,
          timestamp: betData.timestamp,
          patterns: patterns.details,
        },
      });

      await this.eventEmitter.emitAsync('fraud.detected', {
        affiliateId: attribution.affiliateId,
        playerId,
        type: patterns.type,
        severity: patterns.severity,
      });
    }
  }

  private async detectBetPatterns(
    playerId: string,
    betData: { betAmount: number; gameId: string; timestamp: Date },
  ): Promise<{
    suspicious: boolean;
    type?: string;
    severity?: string;
    description?: string;
    details?: any;
  }> {
    // Get recent betting activity
    const recentActivity = await this.prisma.playerActivity.findMany({
      where: { playerId },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    // Pattern detection logic
    // 1. Check for extremely high bet amounts
    if (betData.betAmount > 10000) {
      return {
        suspicious: true,
        type: 'HIGH_STAKE',
        severity: 'HIGH',
        description: `Unusually high bet amount: ${betData.betAmount}`,
        details: { betAmount: betData.betAmount },
      };
    }

    // 2. Check for rapid-fire betting (would need more context)
    const recentBets = recentActivity.filter(
      (a) => new Date(a.createdAt).getTime() > Date.now() - 5 * 60 * 1000,
    );

    if (recentBets.length > 100) {
      return {
        suspicious: true,
        type: 'RAPID_BETTING',
        severity: 'MEDIUM',
        description: 'Unusually high betting frequency detected',
        details: { betCount: recentBets.length, timeWindow: '5 minutes' },
      };
    }

    return { suspicious: false };
  }
}
