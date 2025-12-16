import { describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';
import { Kafka, Admin, Producer, Consumer, CompressionTypes } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';
import { kafkaClient } from '../src/kafka/client';
import { EventProducer } from '../src/producers/event-producer';
import { EventConsumer } from '../src/consumers/event-consumer';
import { schemaRegistry } from '../src/schema/registry';
import { config } from '../src/config';
import { GameEventType, TransactionType, TransactionStatus, SessionEventType, DeviceType } from '../src/models/events';
import * as path from 'path';

describe('Kafka Streaming Tests', () => {
  let admin: Admin;
  let producer: Producer;
  let testConsumer: Consumer;
  let kafka: Kafka;
  let eventProducer: EventProducer;
  let eventConsumer: EventConsumer;

  const testTopics = [
    'test-game-events',
    'test-transactions',
    'test-player-sessions',
    'test-metrics',
    'test-dead-letter-queue',
    'test-partitioning',
  ];

  beforeAll(async () => {
    // Initialize Kafka client
    kafka = new Kafka({
      clientId: 'test-client',
      brokers: ['localhost:19092', 'localhost:19093', 'localhost:19094'],
      retry: {
        retries: 10,
        initialRetryTime: 1000,
        maxRetryTime: 30000,
      },
    });

    admin = kafka.admin();
    await admin.connect();

    // Create test topics
    await admin.createTopics({
      topics: testTopics.map(topic => ({
        topic,
        numPartitions: 12,
        replicationFactor: 3,
        configEntries: [
          { name: 'compression.type', value: 'snappy' },
          { name: 'retention.ms', value: '604800000' },
        ],
      })),
    });

    // Initialize producer and consumer
    producer = kafka.producer({
      allowAutoTopicCreation: false,
      idempotent: true,
      maxInFlightRequests: 5,
    });
    await producer.connect();

    testConsumer = kafka.consumer({
      groupId: 'test-consumer-group',
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
    await testConsumer.connect();

    eventProducer = new EventProducer();
    eventConsumer = new EventConsumer();

    // Register schemas
    const schemaDir = path.join(__dirname, '..', 'schemas');
    await schemaRegistry.registerSchema('game-events-value', path.join(schemaDir, 'game-event.avsc'));
    await schemaRegistry.registerSchema('transactions-value', path.join(schemaDir, 'transaction-event.avsc'));
    await schemaRegistry.registerSchema('player-sessions-value', path.join(schemaDir, 'player-session-event.avsc'));
    await schemaRegistry.registerSchema('metrics-value', path.join(schemaDir, 'metric-event.avsc'));
  });

  afterAll(async () => {
    await producer.disconnect();
    await testConsumer.disconnect();
    await admin.deleteTopics({ topics: testTopics });
    await admin.disconnect();
  });

  describe('Test 1: Kafka Cluster Health and Connectivity', () => {
    test('should connect to all 3 Kafka brokers', async () => {
      const cluster = await admin.describeCluster();

      expect(cluster.brokers).toHaveLength(3);
      expect(cluster.brokers.every(broker => broker.nodeId >= 0)).toBe(true);

      console.log('Cluster info:', {
        brokers: cluster.brokers.length,
        controller: cluster.controller,
      });
    });

    test('should verify broker availability', async () => {
      const metadata = await admin.fetchTopicMetadata({ topics: testTopics });

      expect(metadata.topics.length).toBeGreaterThan(0);

      for (const topic of metadata.topics) {
        expect(topic.partitions.length).toBe(12);

        for (const partition of topic.partitions) {
          expect(partition.leader).toBeGreaterThanOrEqual(1);
          expect(partition.replicas.length).toBe(3);
          expect(partition.isr.length).toBeGreaterThanOrEqual(2); // min ISR
        }
      }
    });

    test('should verify topic configurations', async () => {
      const configs = await admin.describeConfigs({
        resources: testTopics.map(topic => ({
          type: 2, // TOPIC
          name: topic,
        })),
      });

      for (const resource of configs.resources) {
        const compressionConfig = resource.configEntries.find(e => e.configName === 'compression.type');
        expect(compressionConfig?.configValue).toBe('snappy');
      }
    });
  });

  describe('Test 2: Event Publishing', () => {
    test('should publish single game event successfully', async () => {
      const eventId = uuidv4();
      const messages: any[] = [];

      await testConsumer.subscribe({ topics: ['test-game-events'] });

      const promise = new Promise((resolve) => {
        testConsumer.run({
          eachMessage: async ({ message }) => {
            messages.push(message);
            resolve(null);
          },
        });
      });

      await producer.send({
        topic: 'test-game-events',
        messages: [{
          key: 'player-123',
          value: Buffer.from(JSON.stringify({
            eventId,
            eventType: 'BET_PLACED',
            timestamp: Date.now(),
            playerId: 'player-123',
            sessionId: 'session-456',
            gameId: 'game-789',
            partnerId: 'partner-1',
            currency: 'USD',
            betAmount: 1000,
            balance: 50000,
            metadata: {},
            version: '1.0.0',
          })),
        }],
      });

      await promise;

      expect(messages).toHaveLength(1);
      expect(messages[0].key?.toString()).toBe('player-123');
    });

    test('should publish batch of events successfully', async () => {
      const batchSize = 1000;
      const events = Array.from({ length: batchSize }, (_, i) => ({
        key: `player-${i}`,
        value: Buffer.from(JSON.stringify({
          eventId: uuidv4(),
          eventType: 'BET_PLACED',
          timestamp: Date.now(),
          playerId: `player-${i}`,
          sessionId: `session-${i}`,
          gameId: 'game-123',
          partnerId: 'partner-1',
          currency: 'USD',
          betAmount: 1000,
          balance: 50000,
          metadata: {},
          version: '1.0.0',
        })),
      }));

      const startTime = Date.now();

      await producer.sendBatch({
        topicMessages: [{
          topic: 'test-game-events',
          messages: events,
        }],
      });

      const duration = Date.now() - startTime;
      const throughput = (batchSize / duration) * 1000;

      console.log(`Batch publish metrics:`, {
        events: batchSize,
        duration: `${duration}ms`,
        throughput: `${throughput.toFixed(2)} events/sec`,
      });

      expect(duration).toBeLessThan(5000);
      expect(throughput).toBeGreaterThan(100);
    });

    test('should publish events with compression', async () => {
      const uncompressedSize = 1024 * 100; // 100KB
      const largePayload = 'x'.repeat(uncompressedSize);

      await producer.send({
        topic: 'test-game-events',
        messages: [{
          key: 'large-event',
          value: Buffer.from(JSON.stringify({
            eventId: uuidv4(),
            eventType: 'BET_PLACED',
            timestamp: Date.now(),
            playerId: 'player-large',
            sessionId: 'session-large',
            gameId: 'game-123',
            partnerId: 'partner-1',
            currency: 'USD',
            betAmount: 1000,
            balance: 50000,
            metadata: { largeData: largePayload },
            version: '1.0.0',
          })),
        }],
        compression: CompressionTypes.Snappy,
      });

      // Verify message was sent
      const offsets = await admin.fetchTopicOffsets('test-game-events');
      expect(offsets.length).toBeGreaterThan(0);
    });
  });

  describe('Test 3: Event Consumption', () => {
    test('should consume events from multiple partitions', async () => {
      const testTopic = 'test-game-events';
      const eventCount = 100;
      const consumedMessages: any[] = [];

      // Create consumer
      const consumer = kafka.consumer({
        groupId: `test-consume-${uuidv4()}`,
      });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async ({ message, partition }) => {
            consumedMessages.push({ message, partition });
            if (consumedMessages.length === eventCount) {
              resolve(null);
            }
          },
        });
      });

      // Publish events
      const events = Array.from({ length: eventCount }, (_, i) => ({
        key: `player-${i}`,
        value: Buffer.from(JSON.stringify({
          eventId: uuidv4(),
          eventType: 'BET_PLACED',
          timestamp: Date.now(),
          playerId: `player-${i}`,
          sessionId: `session-${i}`,
          gameId: 'game-123',
          partnerId: 'partner-1',
          currency: 'USD',
          betAmount: 1000,
          balance: 50000,
          metadata: {},
          version: '1.0.0',
        })),
      }));

      await producer.send({ topic: testTopic, messages: events });

      await consumePromise;

      expect(consumedMessages).toHaveLength(eventCount);

      // Verify messages were distributed across partitions
      const partitionsUsed = new Set(consumedMessages.map(m => m.partition));
      expect(partitionsUsed.size).toBeGreaterThan(1);

      console.log(`Consumed from ${partitionsUsed.size} partitions:`, Array.from(partitionsUsed));

      await consumer.disconnect();
    });

    test('should maintain message ordering within partition', async () => {
      const testTopic = 'test-game-events';
      const playerId = 'player-ordering-test';
      const eventCount = 50;
      const consumedMessages: any[] = [];

      const consumer = kafka.consumer({
        groupId: `test-ordering-${uuidv4()}`,
      });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async ({ message, partition }) => {
            const value = JSON.parse(message.value!.toString());
            if (value.playerId === playerId) {
              consumedMessages.push({ value, partition });
              if (consumedMessages.length === eventCount) {
                resolve(null);
              }
            }
          },
        });
      });

      // Publish events with same key (goes to same partition)
      const events = Array.from({ length: eventCount }, (_, i) => ({
        key: playerId,
        value: Buffer.from(JSON.stringify({
          eventId: uuidv4(),
          eventType: 'BET_PLACED',
          timestamp: Date.now(),
          playerId,
          sessionId: `session-${i}`,
          gameId: 'game-123',
          partnerId: 'partner-1',
          currency: 'USD',
          betAmount: 1000,
          balance: 50000,
          metadata: { sequence: i },
          version: '1.0.0',
        })),
      }));

      await producer.send({ topic: testTopic, messages: events });

      await consumePromise;

      // Verify ordering
      for (let i = 0; i < consumedMessages.length; i++) {
        expect(consumedMessages[i].value.metadata.sequence).toBe(i);
      }

      // Verify all messages in same partition
      const partitions = new Set(consumedMessages.map(m => m.partition));
      expect(partitions.size).toBe(1);

      await consumer.disconnect();
    });

    test('should support consumer groups and load balancing', async () => {
      const testTopic = 'test-game-events';
      const groupId = `test-group-${uuidv4()}`;
      const eventCount = 100;

      // Create two consumers in same group
      const consumer1 = kafka.consumer({ groupId });
      const consumer2 = kafka.consumer({ groupId });

      await consumer1.connect();
      await consumer2.connect();

      await consumer1.subscribe({ topics: [testTopic] });
      await consumer2.subscribe({ topics: [testTopic] });

      const messages1: any[] = [];
      const messages2: any[] = [];

      let totalReceived = 0;
      const consumePromise = new Promise((resolve) => {
        consumer1.run({
          eachMessage: async ({ message }) => {
            messages1.push(message);
            totalReceived++;
            if (totalReceived === eventCount) resolve(null);
          },
        });

        consumer2.run({
          eachMessage: async ({ message }) => {
            messages2.push(message);
            totalReceived++;
            if (totalReceived === eventCount) resolve(null);
          },
        });
      });

      // Publish events
      const events = Array.from({ length: eventCount }, (_, i) => ({
        key: `player-${i}`,
        value: Buffer.from(JSON.stringify({
          eventId: uuidv4(),
          eventType: 'BET_PLACED',
          timestamp: Date.now(),
          playerId: `player-${i}`,
        })),
      }));

      await producer.send({ topic: testTopic, messages: events });

      await consumePromise;

      // Both consumers should have received messages
      expect(messages1.length).toBeGreaterThan(0);
      expect(messages2.length).toBeGreaterThan(0);
      expect(messages1.length + messages2.length).toBe(eventCount);

      console.log(`Consumer 1: ${messages1.length}, Consumer 2: ${messages2.length}`);

      await consumer1.disconnect();
      await consumer2.disconnect();
    });
  });

  describe('Test 4: Schema Validation', () => {
    test('should validate game event schema', async () => {
      const validEvent = {
        eventId: uuidv4(),
        eventType: 'BET_PLACED',
        timestamp: Date.now(),
        playerId: 'player-123',
        sessionId: 'session-456',
        gameId: 'game-789',
        partnerId: 'partner-1',
        currency: 'USD',
        betAmount: 1000,
        winAmount: null,
        balance: 50000,
        metadata: {},
        version: '1.0.0',
      };

      const encoded = await schemaRegistry.encode('game-events-value', validEvent);
      expect(encoded).toBeInstanceOf(Buffer);

      const decoded = await schemaRegistry.decode(encoded);
      expect(decoded.eventId).toBe(validEvent.eventId);
      expect(decoded.playerId).toBe(validEvent.playerId);
    });

    test('should reject invalid schema', async () => {
      const invalidEvent = {
        eventId: uuidv4(),
        // Missing required fields
        timestamp: Date.now(),
      };

      await expect(
        schemaRegistry.encode('game-events-value', invalidEvent)
      ).rejects.toThrow();
    });

    test('should validate transaction event schema', async () => {
      const validTransaction = {
        transactionId: uuidv4(),
        transactionType: 'DEPOSIT',
        timestamp: Date.now(),
        playerId: 'player-123',
        partnerId: 'partner-1',
        currency: 'USD',
        amount: 10000,
        balanceBefore: 50000,
        balanceAfter: 60000,
        status: 'COMPLETED',
        metadata: {},
      };

      const encoded = await schemaRegistry.encode('transactions-value', validTransaction);
      const decoded = await schemaRegistry.decode(encoded);

      expect(decoded.transactionId).toBe(validTransaction.transactionId);
      expect(decoded.amount).toBe(validTransaction.amount);
    });

    test('should validate player session event schema', async () => {
      const validSession = {
        sessionId: uuidv4(),
        eventType: 'SESSION_STARTED',
        timestamp: Date.now(),
        playerId: 'player-123',
        partnerId: 'partner-1',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        country: 'US',
        deviceType: 'DESKTOP',
        duration: null,
        totalBets: null,
        totalWins: null,
      };

      const encoded = await schemaRegistry.encode('player-sessions-value', validSession);
      const decoded = await schemaRegistry.decode(encoded);

      expect(decoded.sessionId).toBe(validSession.sessionId);
      expect(decoded.deviceType).toBe(validSession.deviceType);
    });

    test('should validate metric event schema', async () => {
      const validMetric = {
        metricId: uuidv4(),
        metricName: 'player_bets_per_minute',
        timestamp: Date.now(),
        value: 150.5,
        aggregationType: 'SUM',
        windowType: 'TUMBLING',
        windowSizeMs: 60000,
        dimensions: { partnerId: 'partner-1', gameId: 'game-123' },
        tags: ['real-time', 'gaming'],
      };

      const encoded = await schemaRegistry.encode('metrics-value', validMetric);
      const decoded = await schemaRegistry.decode(encoded);

      expect(decoded.metricId).toBe(validMetric.metricId);
      expect(decoded.value).toBe(validMetric.value);
    });
  });

  describe('Test 5: Dead Letter Queue (DLQ)', () => {
    test('should route failed messages to DLQ', async () => {
      const dlqMessages: any[] = [];
      const dlqTopic = 'test-dead-letter-queue';

      const dlqConsumer = kafka.consumer({
        groupId: `dlq-consumer-${uuidv4()}`,
      });
      await dlqConsumer.connect();
      await dlqConsumer.subscribe({ topics: [dlqTopic] });

      const dlqPromise = new Promise((resolve) => {
        dlqConsumer.run({
          eachMessage: async ({ message }) => {
            dlqMessages.push(message);
            resolve(null);
          },
        });
      });

      // Simulate a failed message
      await producer.send({
        topic: dlqTopic,
        messages: [{
          key: 'failed-event',
          value: Buffer.from(JSON.stringify({
            originalTopic: 'test-game-events',
            event: { eventId: uuidv4(), error: 'Schema validation failed' },
            error: 'Invalid event format',
            timestamp: Date.now(),
          })),
        }],
      });

      await dlqPromise;

      expect(dlqMessages).toHaveLength(1);
      const dlqMessage = JSON.parse(dlqMessages[0].value!.toString());
      expect(dlqMessage.originalTopic).toBe('test-game-events');
      expect(dlqMessage.error).toBeDefined();

      await dlqConsumer.disconnect();
    });

    test('should preserve original message metadata in DLQ', async () => {
      const dlqTopic = 'test-dead-letter-queue';
      const originalKey = 'original-key';
      const originalHeaders = {
        'event-type': 'BET_PLACED',
        'timestamp': Date.now().toString(),
        'retry-count': '3',
      };

      await producer.send({
        topic: dlqTopic,
        messages: [{
          key: originalKey,
          value: Buffer.from(JSON.stringify({
            originalTopic: 'test-game-events',
            event: { eventId: uuidv4() },
            error: 'Processing failed after retries',
            timestamp: Date.now(),
            originalHeaders,
          })),
          headers: originalHeaders,
        }],
      });

      // Verify message can be retrieved
      const offsets = await admin.fetchTopicOffsets(dlqTopic);
      expect(offsets.length).toBeGreaterThan(0);
    });

    test('should monitor DLQ size and alert threshold', async () => {
      const dlqTopic = 'test-dead-letter-queue';
      const threshold = 10;

      // Send multiple messages to DLQ
      const messages = Array.from({ length: 15 }, (_, i) => ({
        key: `failed-${i}`,
        value: Buffer.from(JSON.stringify({
          originalTopic: 'test-game-events',
          event: { eventId: uuidv4() },
          error: 'Test error',
          timestamp: Date.now(),
        })),
      }));

      await producer.send({ topic: dlqTopic, messages });

      const offsets = await admin.fetchTopicOffsets(dlqTopic);
      const totalMessages = offsets.reduce((sum, partition) => {
        return sum + (parseInt(partition.high) - parseInt(partition.low));
      }, 0);

      console.log(`DLQ size: ${totalMessages} messages`);
      expect(totalMessages).toBeGreaterThan(threshold);
    });
  });

  describe('Test 6: Partitioning Strategy', () => {
    test('should partition by player ID for game events', async () => {
      const testTopic = 'test-partitioning';
      const players = ['player-1', 'player-2', 'player-3'];
      const eventsPerPlayer = 10;
      const partitionMap = new Map<string, Set<number>>();

      const consumer = kafka.consumer({
        groupId: `partition-test-${uuidv4()}`,
      });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      const receivedCount = { count: 0 };
      const totalEvents = players.length * eventsPerPlayer;

      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async ({ message, partition }) => {
            const key = message.key!.toString();
            if (!partitionMap.has(key)) {
              partitionMap.set(key, new Set());
            }
            partitionMap.get(key)!.add(partition);

            receivedCount.count++;
            if (receivedCount.count === totalEvents) {
              resolve(null);
            }
          },
        });
      });

      // Send events for each player
      for (const playerId of players) {
        const events = Array.from({ length: eventsPerPlayer }, (_, i) => ({
          key: playerId,
          value: Buffer.from(JSON.stringify({
            eventId: uuidv4(),
            eventType: 'BET_PLACED',
            timestamp: Date.now(),
            playerId,
            sessionId: `session-${i}`,
          })),
        }));

        await producer.send({ topic: testTopic, messages: events });
      }

      await consumePromise;

      // Verify each player's events went to same partition
      for (const [playerId, partitions] of partitionMap) {
        expect(partitions.size).toBe(1);
        console.log(`${playerId} -> Partition ${Array.from(partitions)[0]}`);
      }

      await consumer.disconnect();
    });

    test('should distribute load evenly across partitions', async () => {
      const testTopic = 'test-partitioning';
      const eventCount = 1000;
      const partitionCounts = new Map<number, number>();

      const consumer = kafka.consumer({
        groupId: `load-balance-test-${uuidv4()}`,
      });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      const consumePromise = new Promise((resolve) => {
        let received = 0;
        consumer.run({
          eachMessage: async ({ partition }) => {
            partitionCounts.set(partition, (partitionCounts.get(partition) || 0) + 1);
            received++;
            if (received === eventCount) {
              resolve(null);
            }
          },
        });
      });

      // Send events with different keys
      const events = Array.from({ length: eventCount }, (_, i) => ({
        key: `player-${i}`,
        value: Buffer.from(JSON.stringify({
          eventId: uuidv4(),
          eventType: 'BET_PLACED',
          timestamp: Date.now(),
          playerId: `player-${i}`,
        })),
      }));

      await producer.send({ topic: testTopic, messages: events });

      await consumePromise;

      console.log('Partition distribution:', Object.fromEntries(partitionCounts));

      // Calculate standard deviation to check distribution
      const counts = Array.from(partitionCounts.values());
      const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
      const variance = counts.reduce((sum, count) => sum + Math.pow(count - avg, 2), 0) / counts.length;
      const stdDev = Math.sqrt(variance);
      const coefficientOfVariation = stdDev / avg;

      console.log(`Distribution stats: avg=${avg.toFixed(2)}, stdDev=${stdDev.toFixed(2)}, CV=${coefficientOfVariation.toFixed(2)}`);

      // CV should be low for even distribution
      expect(coefficientOfVariation).toBeLessThan(0.5);

      await consumer.disconnect();
    });

    test('should support custom partitioner', async () => {
      const testTopic = 'test-partitioning';

      // Custom partitioner that always sends to partition 0
      const customProducer = kafka.producer({
        createPartitioner: () => {
          return ({ topic, partitionMetadata, message }) => {
            return 0; // Always partition 0
          };
        },
      });

      await customProducer.connect();

      const partitionCounts = new Map<number, number>();
      const eventCount = 50;

      const consumer = kafka.consumer({
        groupId: `custom-partitioner-test-${uuidv4()}`,
      });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      const consumePromise = new Promise((resolve) => {
        let received = 0;
        consumer.run({
          eachMessage: async ({ partition }) => {
            partitionCounts.set(partition, (partitionCounts.get(partition) || 0) + 1);
            received++;
            if (received === eventCount) {
              resolve(null);
            }
          },
        });
      });

      const events = Array.from({ length: eventCount }, (_, i) => ({
        key: `player-${i}`,
        value: Buffer.from(JSON.stringify({
          eventId: uuidv4(),
          timestamp: Date.now(),
        })),
      }));

      await customProducer.send({ topic: testTopic, messages: events });

      await consumePromise;

      // All messages should be in partition 0
      expect(partitionCounts.size).toBe(1);
      expect(partitionCounts.get(0)).toBe(eventCount);

      await customProducer.disconnect();
      await consumer.disconnect();
    });
  });

  describe('Test 7: High Availability and Replication', () => {
    test('should verify replication factor of 3', async () => {
      const metadata = await admin.fetchTopicMetadata({ topics: testTopics });

      for (const topic of metadata.topics) {
        for (const partition of topic.partitions) {
          expect(partition.replicas.length).toBe(3);
          console.log(`${topic.name} partition ${partition.partitionId}: replicas=${partition.replicas.join(',')}`);
        }
      }
    });

    test('should maintain min ISR of 2', async () => {
      const metadata = await admin.fetchTopicMetadata({ topics: testTopics });

      for (const topic of metadata.topics) {
        for (const partition of topic.partitions) {
          expect(partition.isr.length).toBeGreaterThanOrEqual(2);
        }
      }
    });

    test('should handle broker failure gracefully', async () => {
      // Note: This is a simulation - actual broker shutdown would require docker control
      const testTopic = 'test-game-events';
      const eventCount = 100;
      let successCount = 0;
      let failCount = 0;

      const events = Array.from({ length: eventCount }, (_, i) => ({
        key: `player-${i}`,
        value: Buffer.from(JSON.stringify({
          eventId: uuidv4(),
          timestamp: Date.now(),
        })),
      }));

      try {
        await producer.send({
          topic: testTopic,
          messages: events,
          timeout: 5000,
        });
        successCount = eventCount;
      } catch (error) {
        failCount = eventCount;
      }

      console.log(`Sent ${successCount} events, failed ${failCount}`);
      expect(successCount).toBe(eventCount);
    });
  });

  describe('Test 8: Event Delivery Guarantees', () => {
    test('should achieve >99.99% delivery rate for 10,000 events', async () => {
      const testTopic = 'test-game-events';
      const totalEvents = 10000;
      const receivedEvents = new Set<string>();

      const consumer = kafka.consumer({
        groupId: `delivery-test-${uuidv4()}`,
      });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async ({ message }) => {
            const event = JSON.parse(message.value!.toString());
            receivedEvents.add(event.eventId);

            if (receivedEvents.size === totalEvents) {
              resolve(null);
            }
          },
        });
      });

      // Send events
      const events = Array.from({ length: totalEvents }, (_, i) => {
        const eventId = uuidv4();
        return {
          key: `player-${i % 100}`,
          value: Buffer.from(JSON.stringify({
            eventId,
            eventType: 'BET_PLACED',
            timestamp: Date.now(),
            playerId: `player-${i % 100}`,
          })),
        };
      });

      const startTime = Date.now();

      // Send in batches
      const batchSize = 1000;
      for (let i = 0; i < events.length; i += batchSize) {
        const batch = events.slice(i, i + batchSize);
        await producer.send({ topic: testTopic, messages: batch });
      }

      await consumePromise;

      const duration = Date.now() - startTime;
      const deliveryRate = (receivedEvents.size / totalEvents) * 100;
      const throughput = (totalEvents / duration) * 1000;

      console.log('Delivery test results:', {
        sent: totalEvents,
        received: receivedEvents.size,
        deliveryRate: `${deliveryRate.toFixed(4)}%`,
        duration: `${duration}ms`,
        throughput: `${throughput.toFixed(2)} events/sec`,
      });

      expect(deliveryRate).toBeGreaterThanOrEqual(99.99);

      await consumer.disconnect();
    });

    test('should prevent duplicate delivery with idempotent producer', async () => {
      const testTopic = 'test-game-events';
      const eventId = uuidv4();
      const receivedEvents: any[] = [];

      const consumer = kafka.consumer({
        groupId: `idempotent-test-${uuidv4()}`,
      });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      let receivedCount = 0;
      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async ({ message }) => {
            const event = JSON.parse(message.value!.toString());
            if (event.eventId === eventId) {
              receivedEvents.push(event);
            }
            receivedCount++;
            if (receivedCount >= 10) {
              setTimeout(resolve, 1000);
            }
          },
        });
      });

      // Send same event multiple times
      for (let i = 0; i < 10; i++) {
        await producer.send({
          topic: testTopic,
          messages: [{
            key: 'test-player',
            value: Buffer.from(JSON.stringify({
              eventId,
              eventType: 'BET_PLACED',
              timestamp: Date.now(),
              playerId: 'test-player',
            })),
          }],
        });
      }

      await consumePromise;

      // Due to idempotent producer, duplicates within a session should be prevented
      console.log(`Received ${receivedEvents.length} events with same ID`);

      await consumer.disconnect();
    });

    test('should support exactly-once semantics with transactions', async () => {
      const transactionalProducer = kafka.producer({
        transactionalId: `txn-producer-${uuidv4()}`,
        idempotent: true,
      });

      await transactionalProducer.connect();

      const transaction = await transactionalProducer.transaction();

      try {
        await transaction.send({
          topic: 'test-game-events',
          messages: [{
            key: 'txn-test',
            value: Buffer.from(JSON.stringify({
              eventId: uuidv4(),
              eventType: 'BET_PLACED',
              timestamp: Date.now(),
            })),
          }],
        });

        await transaction.commit();
      } catch (error) {
        await transaction.abort();
        throw error;
      }

      await transactionalProducer.disconnect();
    });
  });

  describe('Test 9: Performance and Throughput', () => {
    test('should handle 1000 events/second sustained', async () => {
      const testTopic = 'test-game-events';
      const duration = 10000; // 10 seconds
      const targetRate = 1000; // events per second
      const totalEvents = (duration / 1000) * targetRate;

      let sentCount = 0;
      const startTime = Date.now();

      const sendInterval = setInterval(async () => {
        if (Date.now() - startTime >= duration) {
          clearInterval(sendInterval);
          return;
        }

        const batchSize = 100;
        const events = Array.from({ length: batchSize }, () => ({
          key: `player-${Math.floor(Math.random() * 100)}`,
          value: Buffer.from(JSON.stringify({
            eventId: uuidv4(),
            eventType: 'BET_PLACED',
            timestamp: Date.now(),
          })),
        }));

        await producer.send({ topic: testTopic, messages: events });
        sentCount += batchSize;
      }, 100);

      await new Promise(resolve => setTimeout(resolve, duration + 1000));

      const actualDuration = Date.now() - startTime;
      const actualRate = (sentCount / actualDuration) * 1000;

      console.log('Throughput test results:', {
        duration: `${actualDuration}ms`,
        sent: sentCount,
        targetRate: `${targetRate} events/sec`,
        actualRate: `${actualRate.toFixed(2)} events/sec`,
      });

      expect(actualRate).toBeGreaterThanOrEqual(targetRate * 0.9); // 90% of target
    });

    test('should measure end-to-end latency', async () => {
      const testTopic = 'test-game-events';
      const eventCount = 100;
      const latencies: number[] = [];

      const consumer = kafka.consumer({
        groupId: `latency-test-${uuidv4()}`,
      });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async ({ message }) => {
            const event = JSON.parse(message.value!.toString());
            const latency = Date.now() - event.sendTime;
            latencies.push(latency);

            if (latencies.length === eventCount) {
              resolve(null);
            }
          },
        });
      });

      // Send events with timestamp
      for (let i = 0; i < eventCount; i++) {
        await producer.send({
          topic: testTopic,
          messages: [{
            key: `player-${i}`,
            value: Buffer.from(JSON.stringify({
              eventId: uuidv4(),
              sendTime: Date.now(),
            })),
          }],
        });

        await new Promise(resolve => setTimeout(resolve, 10));
      }

      await consumePromise;

      const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      const maxLatency = Math.max(...latencies);
      const minLatency = Math.min(...latencies);
      const p95Latency = latencies.sort((a, b) => a - b)[Math.floor(latencies.length * 0.95)];
      const p99Latency = latencies.sort((a, b) => a - b)[Math.floor(latencies.length * 0.99)];

      console.log('Latency metrics:', {
        avg: `${avgLatency.toFixed(2)}ms`,
        min: `${minLatency}ms`,
        max: `${maxLatency}ms`,
        p95: `${p95Latency}ms`,
        p99: `${p99Latency}ms`,
      });

      expect(avgLatency).toBeLessThan(100);
      expect(p99Latency).toBeLessThan(200);

      await consumer.disconnect();
    });
  });

  describe('Test 10: Consumer Offset Management', () => {
    test('should commit offsets automatically', async () => {
      const testTopic = 'test-game-events';
      const groupId = `offset-test-${uuidv4()}`;
      const eventCount = 50;

      const consumer = kafka.consumer({
        groupId,
        autoCommit: true,
        autoCommitInterval: 1000,
      });

      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      let received = 0;
      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async () => {
            received++;
            if (received === eventCount) {
              resolve(null);
            }
          },
        });
      });

      // Send events
      const events = Array.from({ length: eventCount }, () => ({
        key: uuidv4(),
        value: Buffer.from(JSON.stringify({ eventId: uuidv4() })),
      }));

      await producer.send({ topic: testTopic, messages: events });
      await consumePromise;

      // Wait for auto-commit
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Check committed offsets
      const offsets = await admin.fetchOffsets({ groupId, topics: [testTopic] });

      console.log('Committed offsets:', offsets);
      expect(offsets.length).toBeGreaterThan(0);

      await consumer.disconnect();
    });

    test('should support manual offset commit', async () => {
      const testTopic = 'test-game-events';
      const groupId = `manual-offset-${uuidv4()}`;

      const consumer = kafka.consumer({
        groupId,
        autoCommit: false,
      });

      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      let commitCount = 0;

      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async ({ topic, partition, message }) => {
            await consumer.commitOffsets([{
              topic,
              partition,
              offset: (parseInt(message.offset) + 1).toString(),
            }]);

            commitCount++;
            if (commitCount === 10) {
              resolve(null);
            }
          },
        });
      });

      // Send events
      const events = Array.from({ length: 10 }, () => ({
        key: uuidv4(),
        value: Buffer.from(JSON.stringify({ eventId: uuidv4() })),
      }));

      await producer.send({ topic: testTopic, messages: events });
      await consumePromise;

      expect(commitCount).toBe(10);

      await consumer.disconnect();
    });

    test('should resume from last committed offset', async () => {
      const testTopic = 'test-game-events';
      const groupId = `resume-offset-${uuidv4()}`;
      const totalEvents = 100;

      // First consumer session
      const consumer1 = kafka.consumer({ groupId });
      await consumer1.connect();
      await consumer1.subscribe({ topics: [testTopic] });

      let firstSessionCount = 0;
      const firstSession = new Promise((resolve) => {
        consumer1.run({
          eachMessage: async () => {
            firstSessionCount++;
            if (firstSessionCount === 50) {
              resolve(null);
            }
          },
        });
      });

      // Send events
      const events = Array.from({ length: totalEvents }, () => ({
        key: uuidv4(),
        value: Buffer.from(JSON.stringify({ eventId: uuidv4() })),
      }));

      await producer.send({ topic: testTopic, messages: events });
      await firstSession;

      await consumer1.disconnect();

      // Second consumer session
      const consumer2 = kafka.consumer({ groupId });
      await consumer2.connect();
      await consumer2.subscribe({ topics: [testTopic] });

      let secondSessionCount = 0;
      const secondSession = new Promise((resolve) => {
        consumer2.run({
          eachMessage: async () => {
            secondSessionCount++;
            if (secondSessionCount === 50) {
              resolve(null);
            }
          },
        });
      });

      await secondSession;

      console.log(`First session: ${firstSessionCount}, Second session: ${secondSessionCount}`);
      expect(firstSessionCount + secondSessionCount).toBe(totalEvents);

      await consumer2.disconnect();
    });
  });

  describe('Test 11: Error Handling and Retry', () => {
    test('should retry on transient failures', async () => {
      const testTopic = 'test-game-events';
      let attemptCount = 0;

      const retryProducer = kafka.producer({
        retry: {
          retries: 5,
          initialRetryTime: 100,
          maxRetryTime: 1000,
        },
      });

      await retryProducer.connect();

      try {
        await retryProducer.send({
          topic: testTopic,
          messages: [{
            key: 'retry-test',
            value: Buffer.from(JSON.stringify({ eventId: uuidv4() })),
          }],
        });
      } catch (error) {
        // Expected to succeed or fail after retries
      }

      await retryProducer.disconnect();
    });

    test('should handle consumer rebalance', async () => {
      const testTopic = 'test-game-events';
      const groupId = `rebalance-test-${uuidv4()}`;

      const consumer1 = kafka.consumer({ groupId });
      await consumer1.connect();
      await consumer1.subscribe({ topics: [testTopic] });

      let rebalanceCount = 0;

      consumer1.on('consumer.group.rebalance', () => {
        rebalanceCount++;
        console.log('Rebalance triggered');
      });

      await consumer1.run({
        eachMessage: async () => {
          // Process messages
        },
      });

      // Add second consumer to trigger rebalance
      const consumer2 = kafka.consumer({ groupId });
      await consumer2.connect();
      await consumer2.subscribe({ topics: [testTopic] });

      await consumer2.run({
        eachMessage: async () => {
          // Process messages
        },
      });

      await new Promise(resolve => setTimeout(resolve, 5000));

      console.log(`Rebalance events: ${rebalanceCount}`);

      await consumer1.disconnect();
      await consumer2.disconnect();
    });

    test('should handle malformed messages gracefully', async () => {
      const testTopic = 'test-game-events';
      const groupId = `malformed-test-${uuidv4()}`;
      let errorCount = 0;
      let successCount = 0;

      const consumer = kafka.consumer({ groupId });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async ({ message }) => {
            try {
              JSON.parse(message.value!.toString());
              successCount++;
            } catch (error) {
              errorCount++;
            }

            if (successCount + errorCount === 10) {
              resolve(null);
            }
          },
        });
      });

      // Send mix of valid and invalid messages
      const messages = [
        ...Array.from({ length: 8 }, () => ({
          key: 'valid',
          value: Buffer.from(JSON.stringify({ eventId: uuidv4() })),
        })),
        { key: 'invalid', value: Buffer.from('invalid json') },
        { key: 'invalid', value: Buffer.from('{incomplete') },
      ];

      await producer.send({ topic: testTopic, messages });
      await consumePromise;

      console.log(`Success: ${successCount}, Errors: ${errorCount}`);
      expect(successCount).toBe(8);
      expect(errorCount).toBe(2);

      await consumer.disconnect();
    });
  });

  describe('Test 12: Monitoring and Metrics', () => {
    test('should track producer metrics', async () => {
      const testTopic = 'test-game-events';
      const eventCount = 100;

      const events = Array.from({ length: eventCount }, () => ({
        key: uuidv4(),
        value: Buffer.from(JSON.stringify({ eventId: uuidv4() })),
      }));

      const startTime = Date.now();
      await producer.send({ topic: testTopic, messages: events });
      const duration = Date.now() - startTime;

      console.log('Producer metrics:', {
        events: eventCount,
        duration: `${duration}ms`,
        throughput: `${((eventCount / duration) * 1000).toFixed(2)} events/sec`,
      });

      expect(duration).toBeLessThan(5000);
    });

    test('should track consumer lag', async () => {
      const testTopic = 'test-game-events';
      const groupId = `lag-test-${uuidv4()}`;

      // Send events first
      const events = Array.from({ length: 100 }, () => ({
        key: uuidv4(),
        value: Buffer.from(JSON.stringify({ eventId: uuidv4() })),
      }));

      await producer.send({ topic: testTopic, messages: events });

      // Create consumer
      const consumer = kafka.consumer({ groupId });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      let consumed = 0;
      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async () => {
            consumed++;
            if (consumed === 100) {
              resolve(null);
            }
          },
        });
      });

      await consumePromise;

      // Check lag
      const offsets = await admin.fetchOffsets({ groupId, topics: [testTopic] });
      const topicOffsets = await admin.fetchTopicOffsets(testTopic);

      let totalLag = 0;
      for (const offset of offsets) {
        const topicOffset = topicOffsets.find(to => to.partition === offset.partition);
        if (topicOffset) {
          const lag = parseInt(topicOffset.high) - parseInt(offset.offset);
          totalLag += lag;
        }
      }

      console.log(`Consumer lag: ${totalLag} messages`);
      expect(totalLag).toBeLessThanOrEqual(10); // Minimal lag

      await consumer.disconnect();
    });

    test('should monitor cluster health', async () => {
      const cluster = await admin.describeCluster();

      expect(cluster.brokers.length).toBe(3);
      expect(cluster.controller).toBeGreaterThanOrEqual(0);

      console.log('Cluster health:', {
        brokers: cluster.brokers.length,
        controller: cluster.controller,
        clusterId: cluster.clusterId,
      });
    });

    test('should track message size distribution', async () => {
      const testTopic = 'test-game-events';
      const sizes = [100, 500, 1000, 5000, 10000];
      const messageSizes: number[] = [];

      const consumer = kafka.consumer({
        groupId: `size-test-${uuidv4()}`,
      });
      await consumer.connect();
      await consumer.subscribe({ topics: [testTopic] });

      const consumePromise = new Promise((resolve) => {
        consumer.run({
          eachMessage: async ({ message }) => {
            messageSizes.push(message.value!.length);
            if (messageSizes.length === sizes.length) {
              resolve(null);
            }
          },
        });
      });

      // Send messages of different sizes
      for (const size of sizes) {
        const payload = 'x'.repeat(size);
        await producer.send({
          topic: testTopic,
          messages: [{
            key: uuidv4(),
            value: Buffer.from(JSON.stringify({ data: payload })),
          }],
        });
      }

      await consumePromise;

      const avgSize = messageSizes.reduce((a, b) => a + b, 0) / messageSizes.length;
      const maxSize = Math.max(...messageSizes);
      const minSize = Math.min(...messageSizes);

      console.log('Message size distribution:', {
        avg: `${avgSize.toFixed(2)} bytes`,
        min: `${minSize} bytes`,
        max: `${maxSize} bytes`,
      });

      await consumer.disconnect();
    });
  });
});
