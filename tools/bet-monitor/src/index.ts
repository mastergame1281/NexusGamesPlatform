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
