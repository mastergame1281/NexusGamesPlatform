# Betting Monitor CLI — Design Document

**Date:** 2026-02-20
**Status:** Approved
**Audience:** Operations/DevOps team

## Problem

Monitoring live betting activity on the aggregator-integration service currently requires manually tailing pod logs via `kubectl logs` and parsing verbose, unstructured output. This is slow, noisy, and lacks filtering or summary capabilities.

## Solution

A lightweight Node.js CLI tool that consumes Kafka topics (`game.bet.placed`, `game.round.completed`) in real-time and presents structured, colorized, filterable output in the terminal.

## Architecture

```
Kafka Cluster (kafka.kafka.svc.cluster.local:9092)
    |
    +-- game.bet.placed ----------+
    |                             |
    +-- game.round.completed -----+--> bet-monitor CLI (kafkajs consumer)
                                  |         |
                                  |         +-- Parse & validate event
                                  |         +-- Apply filters (--player, --game, --provider)
                                  |         +-- Colorize by event type
                                  |         +-- Render to terminal
                                  |
                             Consumer Group: "bet-monitor-cli"
                             (from: latest, no offset commit)
```

### Key Decisions

- **Consumer group:** `bet-monitor-cli` — starts from latest offset (real-time only)
- **No offset commit** — ephemeral tool, doesn't affect other consumers
- **Kafka connectivity:** requires `kubectl port-forward svc/kafka 9092:9092 -n kafka` when running locally
- **Location:** `tools/bet-monitor/` in the monorepo root

## Kafka Event Schemas

### BetPlacedEvent (`game.bet.placed`)

```typescript
interface BetPlacedEvent {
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
```

### RoundCompletedEvent (`game.round.completed`)

```typescript
interface RoundCompletedEvent {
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
```

## CLI Interface

### Command

```bash
npx ts-node tools/bet-monitor/index.ts [options]
```

### Options

| Flag           | Description                              | Default          |
|----------------|------------------------------------------|------------------|
| `--broker`     | Kafka broker address                     | `localhost:9092` |
| `--player`     | Filter by playerId                       | all              |
| `--game`       | Filter by gameCode (e.g., `aviator`)     | all              |
| `--provider`   | Filter by provider                       | all              |
| `--min-amount` | Only show bets >= amount                 | 0                |
| `--format`     | Output format: `stream` or `table`       | `stream`         |
| `--json`       | Raw JSON output (for piping)             | false            |

### Output Format (stream mode)

```
[10:08:35] BET    aviator  player:1bf5..1922  10 BDT  balance:1263.10
[10:08:42] WIN    aviator  player:1bf5..1922  20 BDT  net:+10  balance:1293.10
[10:08:45] BET    aviator  player:1bf5..1922  10 BDT  balance:1283.10
[10:10:11] LOSS   aviator  player:1bf5..1922   0 BDT  net:-10  balance:1273.10
```

### Color Coding

- **BET** events: yellow
- **WIN** (netResult > 0): green
- **LOSS** (netResult <= 0): red

### Running Stats Footer (updated every 5s)

```
-- Stats (last 60s) -- Bets: 24 | Wins: 11 | Losses: 13 | Volume: 480 BDT | Net: -120 BDT --
```

## Project Structure

```
tools/bet-monitor/
  index.ts          # Entry point, CLI arg parsing (yargs)
  consumer.ts       # Kafka consumer setup & event handling
  formatter.ts      # Event formatting, colorization, stats tracking
  types.ts          # BetPlacedEvent, RoundCompletedEvent interfaces
  package.json      # Standalone deps
  tsconfig.json     # TS config
```

### Dependencies

- `kafkajs` — Kafka client
- `chalk` — Terminal colors
- `yargs` — CLI argument parsing
- `typescript` + `ts-node` — Dev/runtime

### Rationale

Standalone `package.json` keeps the tool isolated from the monorepo's dependency tree, avoiding version conflicts. Types are copied from the aggregator service rather than imported to avoid complex monorepo path resolution.
