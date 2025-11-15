import { describe, it, expect, beforeEach } from 'vitest';
import { StreamProcessor } from './stream-processor';
import { GameEvent, GameEventType, AggregationType } from '../models/events';

describe('StreamProcessor', () => {
  let processor: StreamProcessor;

  beforeEach(() => {
    processor = new StreamProcessor();
  });

  describe('processGameEvent', () => {
    it('should process game event successfully', async () => {
      const event: GameEvent = {
        eventId: 'test-event-1',
        eventType: GameEventType.BET_PLACED,
        timestamp: Date.now(),
        playerId: 'player-123',
        sessionId: 'session-456',
        gameId: 'game-789',
        partnerId: 'partner-1',
        currency: 'USD',
        betAmount: 1000,
        winAmount: 0,
        balance: 50000,
        metadata: {},
        version: '1.0.0',
      };

      await expect(processor.processGameEvent(event)).resolves.not.toThrow();
    });
  });

  describe('aggregate', () => {
    it('should calculate SUM correctly', async () => {
      const windowKey = 'test-window-sum';
      const windowSize = 60000; // 1 minute

      const result1 = await processor.aggregate(windowKey, 100, AggregationType.SUM, windowSize);
      expect(result1).toBe(100);

      const result2 = await processor.aggregate(windowKey, 200, AggregationType.SUM, windowSize);
      expect(result2).toBe(300);

      const result3 = await processor.aggregate(windowKey, 150, AggregationType.SUM, windowSize);
      expect(result3).toBe(450);
    });

    it('should calculate AVG correctly', async () => {
      const windowKey = 'test-window-avg';
      const windowSize = 60000;

      await processor.aggregate(windowKey, 100, AggregationType.AVG, windowSize);
      await processor.aggregate(windowKey, 200, AggregationType.AVG, windowSize);
      const result = await processor.aggregate(windowKey, 300, AggregationType.AVG, windowSize);

      expect(result).toBe(200); // (100 + 200 + 300) / 3
    });

    it('should calculate MIN correctly', async () => {
      const windowKey = 'test-window-min';
      const windowSize = 60000;

      await processor.aggregate(windowKey, 500, AggregationType.MIN, windowSize);
      await processor.aggregate(windowKey, 200, AggregationType.MIN, windowSize);
      const result = await processor.aggregate(windowKey, 800, AggregationType.MIN, windowSize);

      expect(result).toBe(200);
    });

    it('should calculate MAX correctly', async () => {
      const windowKey = 'test-window-max';
      const windowSize = 60000;

      await processor.aggregate(windowKey, 500, AggregationType.MAX, windowSize);
      await processor.aggregate(windowKey, 1000, AggregationType.MAX, windowSize);
      const result = await processor.aggregate(windowKey, 300, AggregationType.MAX, windowSize);

      expect(result).toBe(1000);
    });

    it('should calculate COUNT correctly', async () => {
      const windowKey = 'test-window-count';
      const windowSize = 60000;

      await processor.aggregate(windowKey, 100, AggregationType.COUNT, windowSize);
      await processor.aggregate(windowKey, 200, AggregationType.COUNT, windowSize);
      const result = await processor.aggregate(windowKey, 300, AggregationType.COUNT, windowSize);

      expect(result).toBe(3);
    });

    it('should create new window after expiry', async () => {
      const windowKey = 'test-window-expiry';
      const windowSize = 100; // 100ms

      const result1 = await processor.aggregate(windowKey, 100, AggregationType.SUM, windowSize);
      expect(result1).toBe(100);

      // Wait for window to expire
      await new Promise(resolve => setTimeout(resolve, 150));

      const result2 = await processor.aggregate(windowKey, 200, AggregationType.SUM, windowSize);
      expect(result2).toBe(200); // New window, not 300
    });
  });

  describe('cleanupExpiredWindows', () => {
    it('should remove expired windows', async () => {
      const windowKey = 'test-window-cleanup';
      const windowSize = 100; // 100ms

      await processor.aggregate(windowKey, 100, AggregationType.SUM, windowSize);

      // Wait for window to expire
      await new Promise(resolve => setTimeout(resolve, 150));

      processor.cleanupExpiredWindows(50); // 50ms retention

      // Aggregating again should create new window
      const result = await processor.aggregate(windowKey, 200, AggregationType.SUM, windowSize);
      expect(result).toBe(200);
    });
  });
});
