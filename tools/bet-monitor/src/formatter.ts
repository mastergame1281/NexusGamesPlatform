import chalk from 'chalk';
import { BetPlacedEvent, RoundCompletedEvent, RollingStats } from './types';

const STATS_WINDOW_MS = 60_000;

let stats: RollingStats = { bets: 0, wins: 0, losses: 0, volume: 0, netResult: 0, windowStart: Date.now() };

function resetStatsIfExpired(): void {
  const now = Date.now();
  if (now - stats.windowStart > STATS_WINDOW_MS) {
    stats = { bets: 0, wins: 0, losses: 0, volume: 0, netResult: 0, windowStart: now };
  }
}

function timestamp(): string {
  return new Date().toLocaleTimeString('en-GB', { hour12: false });
}

function truncId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 4)}..${id.slice(-4)}` : id;
}

export function formatBetPlaced(event: BetPlacedEvent): string {
  resetStatsIfExpired();
  stats.bets++;
  stats.volume += event.betAmount;

  return chalk.yellow(
    `[${timestamp()}] BET    ${event.gameCode.padEnd(12)} player:${truncId(event.playerId)}  ${event.betAmount} ${event.currency}`
  );
}

export function formatRoundCompleted(event: RoundCompletedEvent): string {
  resetStatsIfExpired();
  const isWin = event.netResult > 0;

  if (isWin) {
    stats.wins++;
  } else {
    stats.losses++;
  }
  stats.netResult += event.netResult;

  const colorFn = isWin ? chalk.green : chalk.red;
  const label = isWin ? 'WIN ' : 'LOSS';
  const netSign = event.netResult >= 0 ? '+' : '';

  return colorFn(
    `[${timestamp()}] ${label}   ${event.gameCode.padEnd(12)} player:${truncId(event.playerId)}  ${event.prizeAmount} ${event.currency}  net:${netSign}${event.netResult}`
  );
}

export function formatJson(topic: string, data: unknown): string {
  return JSON.stringify({ topic, timestamp: new Date().toISOString(), ...data as object });
}

export function getStatsLine(): string {
  resetStatsIfExpired();
  return chalk.dim(
    `-- Stats (last 60s) -- Bets: ${stats.bets} | Wins: ${stats.wins} | Losses: ${stats.losses} | Volume: ${stats.volume} | Net: ${stats.netResult} --`
  );
}

export function getStats(): RollingStats {
  resetStatsIfExpired();
  return { ...stats };
}
