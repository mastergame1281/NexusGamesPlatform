import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PostbackSenderService } from '../services/postback-sender.service';
import { PostbackEvent } from '../entities/postback-config.entity';

/**
 * Listen for conversion events and trigger postbacks
 */
@Injectable()
export class ConversionEventListener {
  private readonly logger = new Logger(ConversionEventListener.name);

  constructor(private postbackSender: PostbackSenderService) {}

  /**
   * Handle player registration event
   */
  @OnEvent('tracking.registration')
  async handleRegistration(payload: any) {
    try {
      this.logger.debug(`Processing registration event for player ${payload.playerId}`);

      await this.postbackSender.queuePostback(
        payload.tenantId,
        payload.affiliateId,
        PostbackEvent.REGISTRATION,
        {
          playerId: payload.playerId,
          clickId: payload.clickId,
        },
      );
    } catch (error) {
      this.logger.error('Failed to queue registration postback', error);
    }
  }

  /**
   * Handle deposit event
   */
  @OnEvent('tracking.deposit')
  async handleDeposit(payload: any) {
    try {
      this.logger.debug(`Processing deposit event for player ${payload.playerId}`);

      const { attribution } = payload;

      // Check if this is first deposit
      const isFirstDeposit = payload.isFirstDeposit ||
        (attribution?.firstDepositDate &&
         new Date(attribution.firstDepositDate).getTime() === new Date(payload.timestamp || Date.now()).getTime());

      // Send FTD postback
      if (isFirstDeposit) {
        await this.postbackSender.queuePostback(
          payload.tenantId,
          attribution.affiliateId,
          PostbackEvent.FIRST_DEPOSIT,
          {
            playerId: payload.playerId,
            clickId: attribution?.clickId,
            amount: payload.amount,
            currency: payload.currency,
            transactionId: payload.transactionId,
          },
        );
      }

      // Send regular deposit postback
      await this.postbackSender.queuePostback(
        payload.tenantId,
        attribution?.affiliateId || payload.affiliateId,
        PostbackEvent.DEPOSIT,
        {
          playerId: payload.playerId,
          clickId: attribution?.clickId,
          amount: payload.amount,
          currency: payload.currency,
          transactionId: payload.transactionId,
        },
      );

      // Check if this is a qualifying deposit (meets minimum threshold)
      if (payload.amount >= (payload.qualifyingAmount || 0)) {
        await this.postbackSender.queuePostback(
          payload.tenantId,
          attribution?.affiliateId || payload.affiliateId,
          PostbackEvent.QUALIFYING_DEPOSIT,
          {
            playerId: payload.playerId,
            clickId: attribution?.clickId,
            amount: payload.amount,
            currency: payload.currency,
            transactionId: payload.transactionId,
          },
        );
      }
    } catch (error) {
      this.logger.error('Failed to queue deposit postback', error);
    }
  }

  /**
   * Handle withdrawal event
   */
  @OnEvent('player.withdrawal')
  async handleWithdrawal(payload: any) {
    try {
      this.logger.debug(`Processing withdrawal event for player ${payload.playerId}`);

      // Get player attribution
      const attribution = payload.attribution;
      if (!attribution) {
        this.logger.debug(`No attribution found for player ${payload.playerId}`);
        return;
      }

      await this.postbackSender.queuePostback(
        payload.tenantId,
        attribution.affiliateId,
        PostbackEvent.WITHDRAWAL,
        {
          playerId: payload.playerId,
          clickId: attribution.clickId,
          amount: payload.amount,
          currency: payload.currency,
          transactionId: payload.transactionId,
        },
      );
    } catch (error) {
      this.logger.error('Failed to queue withdrawal postback', error);
    }
  }

  /**
   * Handle conversion event (custom conversions)
   */
  @OnEvent('tracking.conversion')
  async handleConversion(payload: any) {
    try {
      this.logger.debug(`Processing conversion event for player ${payload.playerId}`);

      const { attribution } = payload;

      await this.postbackSender.queuePostback(
        payload.tenantId,
        attribution?.affiliateId || payload.affiliateId,
        PostbackEvent.CONVERSION,
        {
          playerId: payload.playerId,
          clickId: attribution?.clickId,
          amount: payload.amount,
          currency: payload.currency,
          transactionId: payload.transactionId,
          metadata: payload.metadata,
        },
      );
    } catch (error) {
      this.logger.error('Failed to queue conversion postback', error);
    }
  }

  /**
   * Handle Kafka player events (from other services)
   */
  @OnEvent('kafka.player.deposit')
  async handleKafkaDeposit(payload: any) {
    try {
      this.logger.debug(`Processing Kafka deposit event for player ${payload.playerId}`);

      // Transform Kafka event to internal format
      await this.handleDeposit({
        tenantId: payload.tenantId,
        playerId: payload.playerId,
        affiliateId: payload.affiliateId,
        amount: payload.amount,
        currency: payload.currency,
        transactionId: payload.transactionId,
        isFirstDeposit: payload.isFirstDeposit,
        attribution: payload.attribution,
      });
    } catch (error) {
      this.logger.error('Failed to process Kafka deposit event', error);
    }
  }

  /**
   * Handle Kafka player registration events
   */
  @OnEvent('kafka.player.registered')
  async handleKafkaRegistration(payload: any) {
    try {
      this.logger.debug(`Processing Kafka registration event for player ${payload.playerId}`);

      // Transform Kafka event to internal format
      await this.handleRegistration({
        tenantId: payload.tenantId,
        playerId: payload.playerId,
        affiliateId: payload.affiliateId,
        clickId: payload.clickId,
      });
    } catch (error) {
      this.logger.error('Failed to process Kafka registration event', error);
    }
  }
}
