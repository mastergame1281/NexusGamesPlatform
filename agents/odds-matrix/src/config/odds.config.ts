import { registerAs } from '@nestjs/config';

export default registerAs('odds', () => ({
  // Default margin percentage applied to odds
  defaultMargin: parseFloat(process.env.ODDS_DEFAULT_MARGIN || '5.0'),

  // Minimum and maximum odds values allowed
  minOddsValue: parseFloat(process.env.ODDS_MIN_VALUE || '1.01'),
  maxOddsValue: parseFloat(process.env.ODDS_MAX_VALUE || '1000.0'),

  // Maximum price change percentage before auto-suspension
  maxPriceChangePercent: parseFloat(
    process.env.ODDS_MAX_PRICE_CHANGE || '50.0',
  ),

  // Feed sync interval in milliseconds
  feedSyncInterval: parseInt(
    process.env.ODDS_FEED_SYNC_INTERVAL || '30000',
    10,
  ),

  // Maximum concurrent feed syncs
  maxConcurrentSyncs: parseInt(
    process.env.ODDS_MAX_CONCURRENT_SYNCS || '5',
    10,
  ),

  // Odds history retention days
  historyRetentionDays: parseInt(
    process.env.ODDS_HISTORY_RETENTION_DAYS || '90',
    10,
  ),

  // Default odds format (decimal, fractional, american)
  defaultFormat: process.env.ODDS_DEFAULT_FORMAT || 'decimal',
}));
