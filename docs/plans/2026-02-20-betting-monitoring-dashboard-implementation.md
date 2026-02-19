# Betting Monitor CLI — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a CLI tool that consumes Kafka betting events in real-time and displays colorized, filterable output in the terminal.

**Architecture:** Standalone Node.js/TypeScript CLI in `tools/bet-monitor/`. Consumes `game.bet.placed` and `game.round.completed` Kafka topics via kafkajs. Renders colorized stream output with chalk. CLI args via yargs. No offset commit (ephemeral consumer).

**Tech Stack:** TypeScript, kafkajs, chalk, yargs, ts-node

**Design doc:** `docs/plans/2026-02-20-betting-monitoring-dashboard-design.md`

---

### Task 1: Project Scaffolding

**Files:**
- Create: `tools/bet-monitor/package.json`
- Create: `tools/bet-monitor/tsconfig.json`

**Step 1: Create package.json**

```json
{
  "name": "bet-monitor",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "start": "ts-node src/index.ts",
    "monitor": "ts-node src/index.ts"
  },
  "dependencies": {
    "kafkajs": "^2.2.4",
    "chalk": "^4.1.2",
    "yargs": "^17.7.2"
  },
  "devDependencies": {
    "@types/node": "^20.10.5",
    "@types/yargs": "^17.0.32",
    "ts-node": "^10.9.2",
    "typescript": "^5.3.3"
  }
}
```

Note: Using chalk@4 (CommonJS) to avoid ESM complications with ts-node.

**Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["src"]
}
```

**Step 3: Install dependencies**

Run: `cd tools/bet-monitor && npm install`

**Step 4: Commit**

```bash
git add tools/bet-monitor/package.json tools/bet-monitor/tsconfig.json tools/bet-monitor/package-lock.json
git commit -m "feat(bet-monitor): scaffold project with deps"
```

---

### Task 2: Types Module

**Files:**
- Create: `tools/bet-monitor/src/types.ts`

**Step 1: Write types**

Copied from `agents/casino-engine/services/aggregator-integration/src/kafka/kafka.service.ts:10-39`:

```typescript
export interface BetPlacedEvent {
  playerId: string;
  memberAccount: string;
  wagerCode: string;
  roundId?: string;
  betAmount: number;
  currency: string;
  gameCode: string;
  gameType: string;
  productCode: number;
  provider: string;
}

export interface RoundCompletedEvent {
  playerId: string;
  memberAccount: string;
  wagerCode: string;
  roundId?: string;
  betAmount: number;
  validBetAmount: number;
  prizeAmount: number;
  tipAmount: number;
  currency: string;
  gameCode: string;
  gameType: string;
  productCode: number;
  provider: string;
  winAmount: number;
  netResult: number;
}

export type KafkaEvent =
  | { topic: 'game.bet.placed'; data: BetPlacedEvent }
  | { topic: 'game.round.completed'; data: RoundCompletedEvent };

export interface CliOptions {
  broker: string;
  player?: string;
  game?: string;
  provider?: string;
  minAmount: number;
  format: 'stream' | 'table';
  json: boolean;
}

export interface RollingStats {
  bets: number;
  wins: number;
  losses: number;
  volume: number;
  netResult: number;
  windowStart: number;
}
```

**Step 2: Commit**

```bash
git add tools/bet-monitor/src/types.ts
git commit -m "feat(bet-monitor): add Kafka event types and CLI option interfaces"
```

---

### Task 3: Formatter Module

**Files:**
- Create: `tools/bet-monitor/src/formatter.ts`

**Step 1: Write formatter**

```typescript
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
```

**Step 2: Commit**

```bash
git add tools/bet-monitor/src/formatter.ts
git commit -m "feat(bet-monitor): add event formatter with colorization and rolling stats"
```

---

### Task 4: Kafka Consumer Module

**Files:**
- Create: `tools/bet-monitor/src/consumer.ts`

**Step 1: Write consumer**

```typescript
import { Kafka, Consumer, EachMessagePayload } from 'kafkajs';
import { BetPlacedEvent, RoundCompletedEvent, CliOptions } from './types';
import { formatBetPlaced, formatRoundCompleted, formatJson, getStatsLine } from './formatter';

const TOPICS = ['game.bet.placed', 'game.round.completed'];

export async function startConsumer(options: CliOptions): Promise<void> {
  const kafka = new Kafka({
    clientId: 'bet-monitor-cli',
    brokers: [options.broker],
    logLevel: 1, // ERROR only
  });

  const consumer: Consumer = kafka.consumer({
    groupId: `bet-monitor-cli-${Date.now()}`, // unique group per run, no conflicts
  });

  await consumer.connect();
  console.log(`Connected to Kafka broker: ${options.broker}`);

  for (const topic of TOPICS) {
    await consumer.subscribe({ topic, fromBeginning: false });
  }
  console.log(`Subscribed to: ${TOPICS.join(', ')}`);
  console.log('Listening for betting events...\n');

  // Stats footer interval
  let statsInterval: NodeJS.Timeout | undefined;
  if (!options.json) {
    statsInterval = setInterval(() => {
      process.stdout.write(`\r${getStatsLine()}`);
    }, 5000);
  }

  // Graceful shutdown
  const shutdown = async () => {
    if (statsInterval) clearInterval(statsInterval);
    console.log('\nDisconnecting...');
    await consumer.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await consumer.run({
    eachMessage: async ({ topic, message }: EachMessagePayload) => {
      if (!message.value) return;

      const data = JSON.parse(message.value.toString());

      // Apply filters
      if (options.player && data.playerId !== options.player) return;
      if (options.game && data.gameCode !== options.game) return;
      if (options.provider && data.provider !== options.provider) return;
      if (options.minAmount > 0 && data.betAmount < options.minAmount) return;

      // JSON mode
      if (options.json) {
        console.log(formatJson(topic, data));
        return;
      }

      // Clear stats line before printing event
      process.stdout.write('\r' + ' '.repeat(120) + '\r');

      // Format and print
      if (topic === 'game.bet.placed') {
        console.log(formatBetPlaced(data as BetPlacedEvent));
      } else if (topic === 'game.round.completed') {
        console.log(formatRoundCompleted(data as RoundCompletedEvent));
      }
    },
  });
}
```

**Step 2: Commit**

```bash
git add tools/bet-monitor/src/consumer.ts
git commit -m "feat(bet-monitor): add Kafka consumer with filtering and graceful shutdown"
```

---

### Task 5: CLI Entry Point

**Files:**
- Create: `tools/bet-monitor/src/index.ts`

**Step 1: Write entry point**

```typescript
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { CliOptions } from './types';
import { startConsumer } from './consumer';

async function main(): Promise<void> {
  const argv = await yargs(hideBin(process.argv))
    .usage('Usage: $0 [options]')
    .option('broker', {
      type: 'string',
      default: 'localhost:9092',
      describe: 'Kafka broker address',
    })
    .option('player', {
      type: 'string',
      describe: 'Filter by playerId',
    })
    .option('game', {
      type: 'string',
      describe: 'Filter by gameCode (e.g., aviator)',
    })
    .option('provider', {
      type: 'string',
      describe: 'Filter by provider (e.g., spribe_aviator)',
    })
    .option('min-amount', {
      type: 'number',
      default: 0,
      describe: 'Only show bets >= this amount',
    })
    .option('format', {
      type: 'string',
      choices: ['stream', 'table'] as const,
      default: 'stream' as const,
      describe: 'Output format',
    })
    .option('json', {
      type: 'boolean',
      default: false,
      describe: 'Raw JSON output for piping',
    })
    .help()
    .alias('h', 'help')
    .parseAsync();

  const options: CliOptions = {
    broker: argv.broker,
    player: argv.player,
    game: argv.game,
    provider: argv.provider,
    minAmount: argv.minAmount,
    format: argv.format as 'stream' | 'table',
    json: argv.json,
  };

  console.log('Bet Monitor CLI');
  console.log('===============');
  if (options.player) console.log(`Filter: player=${options.player}`);
  if (options.game) console.log(`Filter: game=${options.game}`);
  if (options.provider) console.log(`Filter: provider=${options.provider}`);
  if (options.minAmount > 0) console.log(`Filter: minAmount=${options.minAmount}`);
  console.log('');

  await startConsumer(options);
}

main().catch((err) => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
```

**Step 2: Commit**

```bash
git add tools/bet-monitor/src/index.ts
git commit -m "feat(bet-monitor): add CLI entry point with yargs argument parsing"
```

---

### Task 6: Integration Test Against Cluster

**Step 1: Port-forward Kafka**

```bash
kubectl --context lke560323-ctx port-forward svc/kafka 9092:9092 -n kafka &
```

**Step 2: Run the tool**

```bash
cd tools/bet-monitor && npx ts-node src/index.ts --broker localhost:9092
```

Expected: Tool connects, subscribes to topics, and prints live betting events as they arrive on the aggregator.

**Step 3: Test filters**

```bash
npx ts-node src/index.ts --broker localhost:9092 --game aviator
npx ts-node src/index.ts --broker localhost:9092 --json | head -5
```

**Step 4: Fix any issues found during testing**

**Step 5: Final commit**

```bash
git add -A tools/bet-monitor/
git commit -m "feat(bet-monitor): complete betting monitor CLI tool"
```
