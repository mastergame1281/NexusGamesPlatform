import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Consumer, EachMessagePayload, SASLOptions } from 'kafkajs';
import { PrismaService } from '../../prisma/prisma.service';
import { TrackingService } from '../../modules/tracking/tracking.service';
import { CommissionService } from '../../modules/commission/commission.service';
import { FraudService } from '../../modules/fraud/fraud.service';
import {
  PlayerRegisteredEvent,
  WalletCreditedEvent,
  WalletDebitedEvent,
  BetPlacedEvent,
  GameRoundCompletedEvent,
  BonusClaimedEvent,
} from './events';

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private kafka: Kafka | null = null;
  private consumer: Consumer | null = null;
  private isConnected = false;
  private isEnabled = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private brokers: string[] = [];
  private sslEnabled = false;

  private readonly TOPICS = [
    'gammatrix.player.registered',
    'gammatrix.wallet.credited',
    'gammatrix.wallet.debited',
    'game.bet.placed',          // casino-engine: authoritative bet amounts
    'gammatrix.round.settled',  // gammatrix-core: authoritative win amounts (totalWinAmount)
    'bonus.bonus.claimed',      // bonus-engine: bonus amounts for deduction tracking
    // NOTE: gammatrix.bet.placed and game.round.completed REMOVED to prevent double-counting.
    // Both casino-engine and gammatrix-core fire events for the same bets/rounds.
    // We use game.bet.placed for bets (accurate amounts) and gammatrix.round.settled for wins.
  ];

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
    private trackingService: TrackingService,
    private commissionService: CommissionService,
    private fraudService: FraudService,
  ) {
    const brokersConfig = this.configService.get<string>('KAFKA_BROKERS', '');
    const enabled = this.configService.get<string>('KAFKA_ENABLED', 'false') === 'true';

    // Skip Kafka initialization if not configured or disabled
    if (!enabled || !brokersConfig || brokersConfig === 'localhost:9092') {
      this.logger.warn('Kafka consumer is disabled (KAFKA_ENABLED not set or KAFKA_BROKERS not configured)');
      return;
    }

    this.isEnabled = true;
    this.brokers = brokersConfig.split(',');
    this.sslEnabled = this.configService.get<string>('KAFKA_SSL', 'false') === 'true';

    this.createKafkaClient();
    this.setupConsumerEventHandlers();
  }

  private createKafkaClient(): void {
    this.kafka = new Kafka({
      clientId: 'partner-matrix-consumer',
      brokers: this.brokers,
      ssl: this.sslEnabled,
      sasl: this.getSaslConfig(),
      retry: {
        initialRetryTime: 100,
        retries: 8,
      },
    });

    this.consumer = this.kafka.consumer({
      groupId: 'partner-matrix-group',
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
  }

  private setupConsumerEventHandlers(): void {
    if (!this.consumer) return;

    this.consumer.on('consumer.disconnect', () => {
      this.logger.warn('Kafka consumer disconnected, scheduling reconnect');
      this.isConnected = false;
      this.scheduleReconnect();
    });

    this.consumer.on('consumer.crash', (event) => {
      this.logger.error(`Kafka consumer crashed: ${event.payload.error.message}`);
      this.isConnected = false;
      this.scheduleReconnect();
    });
  }

  private getSaslConfig(): SASLOptions | undefined {
    const mechanism = this.configService.get<string>('KAFKA_SASL_MECHANISM');
    const username = this.configService.get<string>('KAFKA_SASL_USERNAME');
    const password = this.configService.get<string>('KAFKA_SASL_PASSWORD');

    if (mechanism && username && password) {
      if (mechanism === 'plain') {
        return { mechanism: 'plain', username, password };
      } else if (mechanism === 'scram-sha-256') {
        return { mechanism: 'scram-sha-256', username, password };
      } else if (mechanism === 'scram-sha-512') {
        return { mechanism: 'scram-sha-512', username, password };
      }
    }
    return undefined;
  }

  async onModuleInit() {
    if (!this.isEnabled || !this.consumer) {
      return;
    }

    await this.connectWithRetry();
  }

  private async connectWithRetry(maxRetries = 5) {
    const consumer = this.consumer!;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        if (!this.isConnected) {
          await consumer.connect();
          this.isConnected = true;
          this.logger.log('Kafka consumer connected');
        }

        await consumer.subscribe({
          topics: this.TOPICS,
          fromBeginning: false,
        });

        await consumer.run({
          eachMessage: async (payload) => {
            await this.handleMessage(payload);
          },
        });

        this.logger.log(`Subscribed to topics: ${this.TOPICS.join(', ')}`);
        return;
      } catch (error) {
        this.logger.error(`Kafka consumer connect attempt ${attempt}/${maxRetries} failed: ${error.message}`);
        if (attempt < maxRetries) {
          const delay = Math.min(5000 * attempt, 30000);
          this.logger.log(`Retrying in ${delay / 1000}s...`);
          await new Promise(resolve => setTimeout(resolve, delay));
          try { await consumer.disconnect(); } catch {}
          this.isConnected = false;
        } else {
          this.logger.error('Kafka consumer failed to connect after all retries');
        }
      }
    }
  }

  async onModuleDestroy() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.isConnected && this.consumer) {
      await this.consumer.disconnect();
      this.logger.log('Kafka consumer disconnected');
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;

    if (this.reconnectAttempts > 0 && this.reconnectAttempts % 10 === 0) {
      this.logger.error(`Kafka reconnect: ${this.reconnectAttempts} attempts so far, still retrying...`);
    }

    const delay = Math.min(5000 * Math.pow(2, this.reconnectAttempts), 300000);
    this.reconnectAttempts++;
    this.logger.warn(`Scheduling Kafka reconnect attempt ${this.reconnectAttempts} in ${delay}ms`);

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      try {
        // Disconnect old consumer
        try { await this.consumer?.disconnect(); } catch {}
        this.isConnected = false;

        // Create fresh Kafka client to force DNS re-resolution
        this.createKafkaClient();
        this.setupConsumerEventHandlers();

        await this.consumer!.connect();
        this.isConnected = true;
        this.logger.log('Kafka consumer reconnected with fresh client');

        await this.consumer!.subscribe({ topics: this.TOPICS, fromBeginning: false });
        await this.consumer!.run({
          eachMessage: async (payload) => {
            await this.handleMessage(payload);
          },
        });

        this.reconnectAttempts = 0;
        this.logger.log('Kafka consumer fully reconnected and consuming');
      } catch (error) {
        this.logger.error(`Kafka reconnect attempt ${this.reconnectAttempts} failed: ${error.message}`);
        this.scheduleReconnect();
      }
    }, delay);
  }

  getHealthStatus(): { connected: boolean; reconnectAttempts: number; enabled: boolean } {
    return {
      connected: this.isConnected,
      reconnectAttempts: this.reconnectAttempts,
      enabled: this.isEnabled,
    };
  }

  private async handleMessage({ topic, message }: EachMessagePayload) {
    try {
      const value = message.value?.toString();
      if (!value) return;

      const event = JSON.parse(value);
      // Log event type: use eventType if present, otherwise use type field for transaction events
      const eventTypeDisplay = event.eventType || event.type || 'unknown';
      this.logger.debug(`Received event from ${topic}: ${eventTypeDisplay}`);

      switch (topic) {
        case 'gammatrix.player.registered':
          await this.handlePlayerRegistered(event as PlayerRegisteredEvent);
          break;
        case 'gammatrix.wallet.credited':
          await this.handleWalletCredited(event as WalletCreditedEvent);
          break;
        case 'gammatrix.wallet.debited':
          await this.handleWalletDebited(event as WalletDebitedEvent);
          break;
        case 'game.bet.placed':
          await this.handleBetPlaced(event as BetPlacedEvent);
          break;
        case 'gammatrix.round.settled':
          await this.handleGameRoundCompleted(event as GameRoundCompletedEvent);
          break;
        case 'bonus.bonus.claimed':
          await this.handleBonusClaimed(event as BonusClaimedEvent);
          break;
        default:
          this.logger.debug(`No handler for topic: ${topic}`);
      }
    } catch (error) {
      this.logger.error(`Error processing message from ${topic}`, error);
    }
  }

  private async handlePlayerRegistered(event: PlayerRegisteredEvent) {
    const tenantId = event.tenantId;
    if (!tenantId) {
      this.logger.warn(`Player registration event missing tenantId for player ${event.playerId}`);
      return;
    }

    // Try to determine affiliateId from affiliateCode if not directly provided
    let affiliateId = event.metadata?.affiliateId;
    const affiliateCode = event.metadata?.affiliateCode;
    const clickId = event.metadata?.clickId;

    // If we have affiliateCode but no affiliateId, look up the affiliate within tenant
    if (!affiliateId && affiliateCode) {
      const affiliate = await this.prisma.affiliate.findFirst({
        where: { code: affiliateCode, tenantId },
        select: { id: true, status: true },
      });
      if (affiliate && affiliate.status === 'ACTIVE') {
        affiliateId = affiliate.id;
        this.logger.log(`Resolved affiliate code ${affiliateCode} to ID ${affiliateId} in tenant ${tenantId}`);
      } else if (affiliate) {
        this.logger.warn(`Affiliate ${affiliateCode} exists but is not active (status: ${affiliate.status})`);
        return;
      } else {
        this.logger.warn(`Affiliate code ${affiliateCode} not found in tenant ${tenantId}`);
        return;
      }
    }

    // If no affiliate attribution, check if there's a clickId to look up
    if (!affiliateId && clickId) {
      const click = await this.prisma.trackingClick.findUnique({
        where: { clickId },
        select: { affiliateId: true },
      });
      if (click) {
        affiliateId = click.affiliateId;
        this.logger.log(`Resolved clickId ${clickId} to affiliate ${affiliateId}`);
      }
    }

    // If still no affiliateId, player registered without affiliate tracking
    if (!affiliateId) {
      this.logger.debug(`Player ${event.playerId} registered without affiliate tracking`);
      return;
    }

    // Create player attribution record directly with tenant isolation
    try {
      await this.prisma.playerAttribution.create({
        data: {
          tenantId,
          playerId: event.playerId,
          affiliateId,
          clickId: clickId || null,
          attributionType: clickId ? 'LAST_CLICK' : 'DIRECT_CODE',
          registrationDate: new Date(),
          source: event.metadata?.source || null,
          medium: event.metadata?.medium || null,
          campaign: event.metadata?.campaign || null,
          attributionChain: await this.buildAttributionChain(affiliateId),
          metadata: {
            username: event.username || null,
            email: event.email || null,
            ipAddress: event.registrationIp || null,
          },
        },
      });
      this.logger.log(`Created player attribution for ${event.playerId} -> affiliate ${affiliateId} in tenant ${tenantId}`);
    } catch (error) {
      // Attribution might already exist
      this.logger.warn(`Failed to create attribution for player ${event.playerId}: ${error.message}`);
      return;
    }

    // Track registration conversion if we have a clickId
    if (clickId) {
      await this.trackingService.trackEvent({
        type: 'REGISTRATION',
        tenantId,
        affiliateId,
        playerId: event.playerId,
        clickId,
        ip: event.registrationIp || '',
        userAgent: event.metadata?.userAgent || '',
        data: {
          source: event.metadata?.source,
          medium: event.metadata?.medium,
          campaign: event.metadata?.campaign,
        },
      });
    }

    this.logger.log(`Tracked registration for player ${event.playerId} from affiliate ${affiliateId}`);

    // Check for CPA commission on registration
    await this.commissionService.checkCpaCommission(tenantId, affiliateId, event.playerId, 'REGISTRATION');
  }

  private async buildAttributionChain(affiliateId: string): Promise<any[]> {
    const chain: Array<{ affiliateId: string; code: string; type: string; level: number }> = [];
    let currentId: string | null = affiliateId;

    while (currentId) {
      const result = await this.prisma.affiliate.findUnique({
        where: { id: currentId },
        select: { id: true, code: true, type: true, tierLevel: true, parentId: true },
      }) as { id: string; code: string; type: string; tierLevel: number; parentId: string | null } | null;

      if (!result) break;

      chain.push({
        affiliateId: result.id,
        code: result.code,
        type: result.type,
        level: result.tierLevel,
      });

      currentId = result.parentId;
    }

    return chain;
  }

  private async handleWalletCredited(event: WalletCreditedEvent) {
    // Handle DEPOSIT and WIN types for affiliate tracking
    if (event.type !== 'DEPOSIT' && event.type !== 'WIN') return;

    // Get player attribution
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId: event.playerId },
    });

    if (!attribution) {
      this.logger.debug(`No attribution found for player ${event.playerId}`);
      return;
    }

    if (event.type === 'DEPOSIT') {
      const isFirstDeposit = !attribution.firstDepositDate;

      // Track deposit
      await this.trackingService.trackEvent({
        type: 'DEPOSIT',
        tenantId: attribution.tenantId,
        affiliateId: attribution.affiliateId,
        playerId: event.playerId,
        clickId: '',
        ip: '',
        userAgent: '',
        data: {
          amount: event.amount,
          currency: event.currency,
          isFirstDeposit,
          paymentMethod: event.metadata?.paymentMethod,
        },
      });

      // Check for CPA with FTD requirement
      if (isFirstDeposit) {
        await this.commissionService.checkCpaCommission(
          attribution.tenantId,
          attribution.affiliateId,
          event.playerId,
          'FTD',
        );

        // Update first deposit date
        await this.prisma.playerAttribution.update({
          where: { playerId: event.playerId },
          data: {
            firstDepositDate: new Date(),
            firstDepositAmount: event.amount,
          },
        });

        this.logger.log(`First deposit recorded for player ${event.playerId}: ${event.amount} ${event.currency}`);
      }

      // Accumulate deposit amount for deposit bonus deduction tracking
      const period = new Date().toISOString().slice(0, 10);
      await this.prisma.playerActivity.upsert({
        where: {
          playerId_affiliateId_period: {
            playerId: event.playerId,
            affiliateId: attribution.affiliateId,
            period,
          },
        },
        create: {
          tenantId: attribution.tenantId,
          playerId: event.playerId,
          affiliateId: attribution.affiliateId,
          period,
          totalBets: 0,
          totalWins: 0,
          netRevenue: 0,
          betCount: 0,
          depositAmount: event.amount,
        },
        update: {
          depositAmount: { increment: event.amount },
        },
      });
    } else if (event.type === 'WIN') {
      // Skip WIN credits — wins are already tracked by handleGameRoundCompleted
      // via game.round.completed / gammatrix.round.settled events.
      // Accumulating here would double-count wins and inflate net revenue.
      this.logger.debug(`Skipping wallet WIN credit for player ${event.playerId} (tracked via round completion)`);
    }
  }

  private async handleWalletDebited(event: WalletDebitedEvent) {
    // Skip BET type — already tracked by handleBetPlaced and handleGameRoundCompleted
    if (event.type === 'BET') return;

    if (event.type === 'WITHDRAWAL') {
      // Look up player attribution to get affiliateId
      const attribution = await this.prisma.playerAttribution.findUnique({
        where: { playerId: event.playerId },
      });

      if (!attribution) {
        this.logger.debug(`No attribution found for player ${event.playerId} on withdrawal`);
        return;
      }

      try {
        await this.prisma.playerWithdrawal.create({
          data: {
            tenantId: attribution.tenantId,
            playerId: event.playerId,
            affiliateId: attribution.affiliateId,
            transactionId: event.transactionId,
            amount: event.amount,
            currency: event.currency,
            withdrawalDate: new Date(event.timestamp),
          },
        });
        this.logger.log(`Recorded withdrawal for player ${event.playerId}: ${event.amount} ${event.currency}`);
      } catch (error: any) {
        // P2002 = unique constraint violation (Kafka redelivery idempotency)
        if (error.code === 'P2002') {
          this.logger.debug(`Duplicate withdrawal event ignored for transaction ${event.transactionId}`);
        } else {
          this.logger.error(`Failed to record withdrawal for player ${event.playerId}: ${error.message}`);
        }
      }
      return;
    }

    this.logger.debug(`Ignoring wallet debit type ${event.type} for player ${event.playerId}`);
  }

  private async handleBetPlaced(event: BetPlacedEvent & Record<string, any>) {
    // Get player attribution (includes tenantId for isolation)
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId: event.playerId },
    });

    if (!attribution) return;

    // Normalize: casino-engine sends betAmount, gammatrix-core sends amount
    const betAmount = event.betAmount || event.amount || 0;

    // Accumulate player activity for period (with tenant context)
    await this.commissionService.accumulateActivity(
      attribution.tenantId,
      attribution.affiliateId,
      event.playerId,
      {
        bets: betAmount,
        wins: 0,
        netRevenue: 0, // GGR calculated on round completion
      },
    );

    // Check for fraud patterns
    await this.fraudService.checkBetPattern(event.playerId, {
      betAmount,
      gameId: event.gameId || event.gameCode,
      timestamp: event.timestamp,
    });
  }

  private async handleGameRoundCompleted(event: GameRoundCompletedEvent & Record<string, any>) {
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId: event.playerId },
    });

    if (!attribution) return;

    // Normalize: casino-engine sends betAmount/winAmount, gammatrix-core sends totalBetAmount/totalWinAmount
    // Use ?? (nullish coalescing) to preserve explicit 0 values instead of treating them as falsy
    const betAmount = event.totalBetAmount ?? event.betAmount ?? 0;
    const winAmount = event.totalWinAmount ?? event.winAmount ?? 0;

    // Calculate GGR (Gross Gaming Revenue)
    // When gammatrix-core provides netResult (win - bet from player perspective), negate it for house GGR.
    // Fall back to betAmount - winAmount for casino-engine events that don't have netResult.
    const ggr = event.netResult !== undefined ? -event.netResult : betAmount - winAmount;

    // Update activity with actual GGR (with tenant context)
    await this.commissionService.accumulateActivity(
      attribution.tenantId,
      attribution.affiliateId,
      event.playerId,
      {
        bets: 0,
        wins: winAmount,
        netRevenue: ggr,
      },
    );
  }

  private async handleBonusClaimed(event: BonusClaimedEvent) {
    const amount = event.amount || 0;
    if (amount <= 0) return;

    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId: event.playerId },
    });

    if (!attribution) return;

    const period = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

    // Increment bonusAmount on the player's activity record for this period
    await this.prisma.playerActivity.upsert({
      where: {
        playerId_affiliateId_period: {
          playerId: event.playerId,
          affiliateId: attribution.affiliateId,
          period,
        },
      },
      create: {
        tenantId: attribution.tenantId,
        playerId: event.playerId,
        affiliateId: attribution.affiliateId,
        period,
        totalBets: 0,
        totalWins: 0,
        netRevenue: 0,
        betCount: 0,
        bonusAmount: amount,
      },
      update: {
        bonusAmount: { increment: amount },
      },
    });

    this.logger.log(
      `Tracked bonus ${amount} for player ${event.playerId} (affiliate ${attribution.affiliateId}, period ${period})`,
    );
  }
}
