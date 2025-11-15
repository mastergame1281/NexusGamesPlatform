import { kafkaClient } from '../kafka/client';
import { config } from '../config';
import { logger } from '../utils/logger';

async function createTopics() {
  logger.info('Creating Kafka topics...');

  try {
    const topics = [
      { topic: config.topics.gameEvents, numPartitions: 12, replicationFactor: 3 },
      { topic: config.topics.transactions, numPartitions: 12, replicationFactor: 3 },
      { topic: config.topics.playerSessions, numPartitions: 6, replicationFactor: 3 },
      { topic: config.topics.metrics, numPartitions: 6, replicationFactor: 3 },
      { topic: config.topics.deadLetter, numPartitions: 3, replicationFactor: 3 },
    ];

    await kafkaClient.createTopics(topics);

    logger.info('✓ All topics created successfully');
    await kafkaClient.disconnect();
    process.exit(0);
  } catch (error) {
    logger.error('Failed to create topics:', error);
    await kafkaClient.disconnect();
    process.exit(1);
  }
}

createTopics();
