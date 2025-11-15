import express, { Request, Response } from 'express';
import { eventProducer } from '../producers/event-producer';
import { logger } from '../utils/logger';
import { config } from '../config';
import { GameEventType, TransactionType, SessionEventType } from '../models/events';

export class RestAPI {
  private app: express.Application;

  constructor() {
    this.app = express();
    this.app.use(express.json());
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private setupRoutes(): void {
    // Health check
    this.app.get('/health', (req, res) => {
      res.json({ status: 'healthy', timestamp: Date.now() });
    });

    // Game events
    this.app.post('/api/events/game', async (req, res) => {
      try {
        await eventProducer.publishGameEvent({
          eventType: req.body.eventType as GameEventType,
          playerId: req.body.playerId,
          sessionId: req.body.sessionId,
          gameId: req.body.gameId,
          partnerId: req.body.partnerId,
          currency: req.body.currency,
          betAmount: req.body.betAmount,
          winAmount: req.body.winAmount,
          balance: req.body.balance,
          metadata: req.body.metadata || {},
        });

        res.status(201).json({ success: true });
      } catch (error) {
        logger.error('Failed to publish game event:', error);
        res.status(500).json({ error: 'Failed to publish event' });
      }
    });

    // Transaction events
    this.app.post('/api/events/transaction', async (req, res) => {
      try {
        await eventProducer.publishTransaction({
          transactionId: req.body.transactionId,
          transactionType: req.body.transactionType as TransactionType,
          timestamp: Date.now(),
          playerId: req.body.playerId,
          partnerId: req.body.partnerId,
          currency: req.body.currency,
          amount: req.body.amount,
          balanceBefore: req.body.balanceBefore,
          balanceAfter: req.body.balanceAfter,
          status: req.body.status,
          referenceId: req.body.referenceId,
          metadata: req.body.metadata || {},
        });

        res.status(201).json({ success: true });
      } catch (error) {
        logger.error('Failed to publish transaction:', error);
        res.status(500).json({ error: 'Failed to publish transaction' });
      }
    });

    // Player session events
    this.app.post('/api/events/session', async (req, res) => {
      try {
        await eventProducer.publishPlayerSession({
          sessionId: req.body.sessionId,
          eventType: req.body.eventType as SessionEventType,
          timestamp: Date.now(),
          playerId: req.body.playerId,
          partnerId: req.body.partnerId,
          ipAddress: req.body.ipAddress,
          userAgent: req.body.userAgent,
          country: req.body.country,
          deviceType: req.body.deviceType,
          duration: req.body.duration,
          totalBets: req.body.totalBets,
          totalWins: req.body.totalWins,
        });

        res.status(201).json({ success: true });
      } catch (error) {
        logger.error('Failed to publish session event:', error);
        res.status(500).json({ error: 'Failed to publish session event' });
      }
    });

    // Batch events
    this.app.post('/api/events/batch', async (req, res) => {
      try {
        const events = req.body.events || [];

        await eventProducer.publishBatch(
          events.map((e: any) => ({
            topic: e.topic,
            event: e.data,
            key: e.key,
          }))
        );

        res.status(201).json({ success: true, count: events.length });
      } catch (error) {
        logger.error('Failed to publish batch:', error);
        res.status(500).json({ error: 'Failed to publish batch' });
      }
    });
  }

  private setupErrorHandling(): void {
    this.app.use((err: Error, req: Request, res: Response, next: any) => {
      logger.error('Unhandled error:', err);
      res.status(500).json({ error: 'Internal server error' });
    });
  }

  start(): void {
    this.app.listen(config.api.port, () => {
      logger.info(`REST API listening on port ${config.api.port}`);
    });
  }

  getApp(): express.Application {
    return this.app;
  }
}

export const restAPI = new RestAPI();
