import { schemaRegistry } from '../schema/registry';
import { logger } from '../utils/logger';
import * as path from 'path';

const SCHEMAS_DIR = path.join(__dirname, '../../schemas');

const schemas = [
  { subject: 'game-events-value', file: 'game-event.avsc' },
  { subject: 'transactions-value', file: 'transaction-event.avsc' },
  { subject: 'player-sessions-value', file: 'player-session-event.avsc' },
  { subject: 'metrics-value', file: 'metric-event.avsc' },
];

async function registerSchemas() {
  logger.info('Registering schemas...');

  for (const schema of schemas) {
    try {
      const schemaPath = path.join(SCHEMAS_DIR, schema.file);
      const id = await schemaRegistry.registerSchema(schema.subject, schemaPath);
      logger.info(`✓ Registered ${schema.subject}: ID ${id}`);
    } catch (error) {
      logger.error(`✗ Failed to register ${schema.subject}:`, error);
      process.exit(1);
    }
  }

  logger.info('All schemas registered successfully');
  process.exit(0);
}

registerSchemas();
