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

      // Apply filters (gameId is the Kafka payload field name for gameCode)
      if (options.player && data.playerId !== options.player) return;
      if (options.game && data.gameId !== options.game) return;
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
