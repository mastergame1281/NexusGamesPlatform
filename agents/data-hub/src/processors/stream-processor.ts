import { GameEvent, MetricEvent, AggregationType, WindowType } from '../models/events';
import { eventProducer } from '../producers/event-producer';
import { logger } from '../utils/logger';

interface WindowState {
  windowStart: number;
  windowEnd: number;
  values: number[];
  count: number;
  sum: number;
  min: number;
  max: number;
}

export class StreamProcessor {
  private windows: Map<string, WindowState> = new Map();

  async processGameEvent(event: GameEvent): Promise<void> {
    try {
      // Calculate derived metrics
      await this.calculateGGR(event);
      await this.calculatePlayerMetrics(event);
      await this.detectAnomalies(event);

      logger.debug('Processed game event:', { eventId: event.eventId });
    } catch (error) {
      logger.error('Error processing game event:', error);
      throw error;
    }
  }

  private async calculateGGR(event: GameEvent): Promise<void> {
    if (event.betAmount !== undefined && event.winAmount !== undefined) {
      const ggr = event.betAmount - event.winAmount;

      await eventProducer.publishMetric({
        metricId: `ggr-${event.eventId}`,
        metricName: 'gross_gaming_revenue',
        timestamp: event.timestamp,
        value: ggr,
        aggregationType: AggregationType.SUM,
        windowType: WindowType.TUMBLING,
        windowSizeMs: 300000, // 5 minutes
        dimensions: {
          gameId: event.gameId,
          partnerId: event.partnerId,
          currency: event.currency,
        },
        tags: ['revenue', 'ggr'],
      });
    }
  }

  private async calculatePlayerMetrics(event: GameEvent): Promise<void> {
    const windowKey = `player-${event.playerId}-5m`;
    const windowSize = 300000; // 5 minutes
    const now = event.timestamp;

    let state = this.windows.get(windowKey);

    if (!state || now - state.windowStart > windowSize) {
      // Create new window
      state = {
        windowStart: now,
        windowEnd: now + windowSize,
        values: [],
        count: 0,
        sum: 0,
        min: Infinity,
        max: -Infinity,
      };
      this.windows.set(windowKey, state);
    }

    // Update window state
    if (event.betAmount) {
      state.values.push(event.betAmount);
      state.count++;
      state.sum += event.betAmount;
      state.min = Math.min(state.min, event.betAmount);
      state.max = Math.max(state.max, event.betAmount);
    }

    // Emit aggregated metrics
    if (state.count > 0) {
      const avg = state.sum / state.count;

      await eventProducer.publishMetric({
        metricId: `player-avg-bet-${event.playerId}`,
        metricName: 'player_average_bet',
        timestamp: now,
        value: avg,
        aggregationType: AggregationType.AVG,
        windowType: WindowType.TUMBLING,
        windowSizeMs: windowSize,
        dimensions: {
          playerId: event.playerId,
          gameId: event.gameId,
        },
        tags: ['player', 'betting'],
      });
    }
  }

  private async detectAnomalies(event: GameEvent): Promise<void> {
    // Simple anomaly detection for large wins
    if (event.winAmount && event.betAmount) {
      const winMultiplier = event.winAmount / event.betAmount;

      if (winMultiplier > 1000) {
        logger.warn('Anomaly detected: Large win multiplier', {
          eventId: event.eventId,
          playerId: event.playerId,
          multiplier: winMultiplier,
        });

        await eventProducer.publishMetric({
          metricId: `anomaly-${event.eventId}`,
          metricName: 'large_win_detected',
          timestamp: event.timestamp,
          value: winMultiplier,
          aggregationType: AggregationType.MAX,
          windowType: WindowType.SESSION,
          windowSizeMs: 0,
          dimensions: {
            playerId: event.playerId,
            gameId: event.gameId,
            eventId: event.eventId,
          },
          tags: ['anomaly', 'large-win'],
        });
      }
    }
  }

  async aggregate(
    windowKey: string,
    value: number,
    aggregationType: AggregationType,
    windowSizeMs: number
  ): Promise<number | null> {
    const now = Date.now();
    let state = this.windows.get(windowKey);

    if (!state || now - state.windowStart > windowSizeMs) {
      state = {
        windowStart: now,
        windowEnd: now + windowSizeMs,
        values: [],
        count: 0,
        sum: 0,
        min: Infinity,
        max: -Infinity,
      };
      this.windows.set(windowKey, state);
    }

    state.values.push(value);
    state.count++;
    state.sum += value;
    state.min = Math.min(state.min, value);
    state.max = Math.max(state.max, value);

    switch (aggregationType) {
      case AggregationType.SUM:
        return state.sum;
      case AggregationType.AVG:
        return state.sum / state.count;
      case AggregationType.MIN:
        return state.min;
      case AggregationType.MAX:
        return state.max;
      case AggregationType.COUNT:
        return state.count;
      default:
        return null;
    }
  }

  cleanupExpiredWindows(retentionMs: number = 3600000): void {
    const now = Date.now();

    for (const [key, state] of this.windows.entries()) {
      if (now - state.windowEnd > retentionMs) {
        this.windows.delete(key);
      }
    }
  }
}

export const streamProcessor = new StreamProcessor();
