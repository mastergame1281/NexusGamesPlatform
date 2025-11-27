# Data-Hub - Implementation Prompt

## Project Overview

**Service Name:** data-hub
**Tech Stack:** TypeScript, Express.js, KafkaJS, Redis (ioredis), MinIO, Apache Parquet, Avro, GraphQL, WebSocket
**Purpose:** Central real-time data streaming platform for event ingestion, processing, analytics, and distribution (8B events/month target)

---

## Current State Analysis

Data-hub has a solid foundation for event streaming with the following components:

### Existing Components
1. **Event Producer** - Kafka event publishing with Schema Registry
2. **Event Consumer** - Kafka consumption with handler registration
3. **Stream Processor** - Windowed aggregation and anomaly detection
4. **Real-Time Analytics** - Redis-based metrics tracking (HyperLogLog, hashes)
5. **Data Lake** - MinIO/Parquet storage for historical events
6. **REST API** - Event publishing endpoints (Express.js)
7. **WebSocket Server** - Real-time event streaming to clients
8. **GraphQL Schema** - Query/subscription definitions (partial)
9. **Metrics Collector** - Prometheus metrics server
10. **Schema Registry** - Avro schema management

### What's Missing/Needs Completion
1. **NestJS Migration** - Convert from vanilla TypeScript/Express to NestJS for consistency
2. **Kubernetes Deployment** - Production-ready K8s manifests and Dockerfile
3. **Service Integration** - Client SDKs for gammatrix-core, casino-engine, money-matrix
4. **Advanced Stream Processing** - CEP (Complex Event Processing), sliding windows, session windows
5. **Query Engine** - Historical data querying from data lake
6. **Alert System** - Threshold-based alerting and notifications
7. **Backpressure Handling** - Consumer flow control and rate limiting
8. **Dead Letter Queue Processing** - DLQ replay and monitoring
9. **Schema Evolution** - Schema versioning and compatibility management
10. **Multi-Tenant Support** - Tenant isolation for white-label partners

---

## Implementation Tasks

### Phase 1: NestJS Migration (Priority: High)

**Goal:** Convert to NestJS for consistency with other platform services

#### 1.1 Project Structure

```
src/
├── main.ts
├── app.module.ts
├── config/
│   ├── config.module.ts
│   ├── configuration.ts
│   └── validation.schema.ts
├── kafka/
│   ├── kafka.module.ts
│   ├── kafka.service.ts
│   ├── kafka-producer.service.ts
│   ├── kafka-consumer.service.ts
│   └── decorators/
│       ├── kafka-topic.decorator.ts
│       └── kafka-handler.decorator.ts
├── events/
│   ├── events.module.ts
│   ├── events.controller.ts
│   ├── events.service.ts
│   ├── dto/
│   │   ├── game-event.dto.ts
│   │   ├── transaction-event.dto.ts
│   │   ├── session-event.dto.ts
│   │   └── metric-event.dto.ts
│   └── interfaces/
│       └── events.interface.ts
├── stream-processor/
│   ├── stream-processor.module.ts
│   ├── stream-processor.service.ts
│   ├── aggregators/
│   │   ├── tumbling-window.aggregator.ts
│   │   ├── sliding-window.aggregator.ts
│   │   └── session-window.aggregator.ts
│   └── operators/
│       ├── map.operator.ts
│       ├── filter.operator.ts
│       └── reduce.operator.ts
├── analytics/
│   ├── analytics.module.ts
│   ├── analytics.service.ts
│   ├── real-time-analytics.service.ts
│   └── interfaces/
│       └── metrics.interface.ts
├── data-lake/
│   ├── data-lake.module.ts
│   ├── data-lake.service.ts
│   ├── parquet-writer.service.ts
│   └── query-engine.service.ts
├── websocket/
│   ├── websocket.module.ts
│   ├── websocket.gateway.ts
│   └── websocket.service.ts
├── graphql/
│   ├── graphql.module.ts
│   ├── resolvers/
│   │   ├── events.resolver.ts
│   │   └── analytics.resolver.ts
│   └── pubsub/
│       └── pubsub.service.ts
├── schema-registry/
│   ├── schema-registry.module.ts
│   └── schema-registry.service.ts
├── alerts/
│   ├── alerts.module.ts
│   ├── alerts.service.ts
│   └── alert-rules.service.ts
├── health/
│   ├── health.module.ts
│   └── health.controller.ts
└── shared/
    ├── decorators/
    ├── interceptors/
    ├── filters/
    └── guards/
```

#### 1.2 Core Module Setup

```typescript
// src/app.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { KafkaModule } from './kafka/kafka.module';
import { EventsModule } from './events/events.module';
import { StreamProcessorModule } from './stream-processor/stream-processor.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { DataLakeModule } from './data-lake/data-lake.module';
import { WebsocketModule } from './websocket/websocket.module';
import { GraphqlModule } from './graphql/graphql.module';
import { AlertsModule } from './alerts/alerts.module';
import { HealthModule } from './health/health.module';
import configuration from './config/configuration';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    KafkaModule,
    EventsModule,
    StreamProcessorModule,
    AnalyticsModule,
    DataLakeModule,
    WebsocketModule,
    GraphqlModule,
    AlertsModule,
    HealthModule,
  ],
})
export class AppModule {}
```

#### 1.3 Kafka Module

```typescript
// src/kafka/kafka.module.ts

import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KafkaService } from './kafka.service';
import { KafkaProducerService } from './kafka-producer.service';
import { KafkaConsumerService } from './kafka-consumer.service';

@Global()
@Module({
  providers: [
    KafkaService,
    KafkaProducerService,
    KafkaConsumerService,
  ],
  exports: [
    KafkaService,
    KafkaProducerService,
    KafkaConsumerService,
  ],
})
export class KafkaModule {}

// src/kafka/kafka.service.ts

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private kafka: Kafka;
  private admin: Admin;

  constructor(private config: ConfigService) {
    this.kafka = new Kafka({
      clientId: config.get('KAFKA_CLIENT_ID', 'data-hub'),
      brokers: config.get('KAFKA_BROKERS', 'localhost:9092').split(','),
      retry: {
        initialRetryTime: 100,
        retries: 8,
      },
    });
    this.admin = this.kafka.admin();
  }

  async onModuleInit() {
    await this.admin.connect();
  }

  async onModuleDestroy() {
    await this.admin.disconnect();
  }

  getKafka(): Kafka {
    return this.kafka;
  }

  async createTopics(topics: TopicConfig[]) {
    await this.admin.createTopics({ topics });
  }

  async listTopics(): Promise<string[]> {
    return this.admin.listTopics();
  }
}

// src/kafka/kafka-producer.service.ts

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private producer: Producer;
  private schemaRegistry: SchemaRegistry;

  constructor(
    private kafkaService: KafkaService,
    private config: ConfigService,
  ) {
    this.schemaRegistry = new SchemaRegistry({
      host: config.get('SCHEMA_REGISTRY_URL'),
    });
  }

  async onModuleInit() {
    this.producer = this.kafkaService.getKafka().producer({
      idempotent: true,
      transactionalId: `data-hub-producer-${process.env.HOSTNAME || 'local'}`,
    });
    await this.producer.connect();
  }

  async onModuleDestroy() {
    await this.producer.disconnect();
  }

  async publish<T>(topic: string, event: T, key?: string): Promise<void> {
    const schemaId = await this.schemaRegistry.getLatestSchemaId(topic);
    const encodedValue = await this.schemaRegistry.encode(schemaId, event);

    await this.producer.send({
      topic,
      messages: [{
        key: key || null,
        value: encodedValue,
        timestamp: Date.now().toString(),
      }],
    });
  }

  async publishBatch<T>(topic: string, events: Array<{ event: T; key?: string }>): Promise<void> {
    const schemaId = await this.schemaRegistry.getLatestSchemaId(topic);

    const messages = await Promise.all(
      events.map(async ({ event, key }) => ({
        key: key || null,
        value: await this.schemaRegistry.encode(schemaId, event),
        timestamp: Date.now().toString(),
      }))
    );

    await this.producer.send({ topic, messages });
  }
}
```

---

### Phase 2: Advanced Stream Processing (Priority: High)

**Goal:** Implement production-grade stream processing with multiple window types

#### 2.1 Window Aggregators

```typescript
// src/stream-processor/aggregators/tumbling-window.aggregator.ts

@Injectable()
export class TumblingWindowAggregator {
  private windows: Map<string, WindowState> = new Map();
  private windowSizeMs: number;

  constructor(windowSizeMs: number = 60000) {
    this.windowSizeMs = windowSizeMs;
  }

  getWindowKey(timestamp: number, groupKey: string): string {
    const windowStart = Math.floor(timestamp / this.windowSizeMs) * this.windowSizeMs;
    return `${groupKey}:${windowStart}`;
  }

  aggregate<T>(
    event: T,
    timestamp: number,
    groupKey: string,
    reducer: (acc: any, event: T) => any,
    initialValue: any,
  ): WindowState {
    const windowKey = this.getWindowKey(timestamp, groupKey);

    let window = this.windows.get(windowKey);
    if (!window) {
      window = {
        key: windowKey,
        groupKey,
        windowStart: Math.floor(timestamp / this.windowSizeMs) * this.windowSizeMs,
        windowEnd: Math.floor(timestamp / this.windowSizeMs) * this.windowSizeMs + this.windowSizeMs,
        value: initialValue,
        count: 0,
        lastUpdate: timestamp,
      };
      this.windows.set(windowKey, window);
    }

    window.value = reducer(window.value, event);
    window.count++;
    window.lastUpdate = timestamp;

    return window;
  }

  getCompletedWindows(currentTime: number): WindowState[] {
    const completed: WindowState[] = [];

    for (const [key, window] of this.windows.entries()) {
      if (window.windowEnd <= currentTime) {
        completed.push(window);
        this.windows.delete(key);
      }
    }

    return completed;
  }

  cleanup(maxAge: number): number {
    const cutoff = Date.now() - maxAge;
    let removed = 0;

    for (const [key, window] of this.windows.entries()) {
      if (window.lastUpdate < cutoff) {
        this.windows.delete(key);
        removed++;
      }
    }

    return removed;
  }
}

// src/stream-processor/aggregators/sliding-window.aggregator.ts

@Injectable()
export class SlidingWindowAggregator {
  private events: Map<string, Array<{ timestamp: number; value: any }>> = new Map();
  private windowSizeMs: number;
  private slideSizeMs: number;

  constructor(windowSizeMs: number = 60000, slideSizeMs: number = 10000) {
    this.windowSizeMs = windowSizeMs;
    this.slideSizeMs = slideSizeMs;
  }

  addEvent<T>(groupKey: string, timestamp: number, value: T): void {
    if (!this.events.has(groupKey)) {
      this.events.set(groupKey, []);
    }
    this.events.get(groupKey).push({ timestamp, value });
  }

  getWindowValue<T, R>(
    groupKey: string,
    currentTime: number,
    reducer: (events: T[]) => R,
  ): R | null {
    const events = this.events.get(groupKey);
    if (!events) return null;

    const windowStart = currentTime - this.windowSizeMs;
    const windowEvents = events
      .filter(e => e.timestamp >= windowStart && e.timestamp < currentTime)
      .map(e => e.value as T);

    if (windowEvents.length === 0) return null;

    return reducer(windowEvents);
  }

  slide(currentTime: number): Map<string, any[]> {
    const results = new Map<string, any[]>();
    const cutoff = currentTime - this.windowSizeMs;

    for (const [groupKey, events] of this.events.entries()) {
      // Remove expired events
      const activeEvents = events.filter(e => e.timestamp >= cutoff);
      this.events.set(groupKey, activeEvents);

      results.set(groupKey, activeEvents.map(e => e.value));
    }

    return results;
  }
}

// src/stream-processor/aggregators/session-window.aggregator.ts

@Injectable()
export class SessionWindowAggregator {
  private sessions: Map<string, SessionState> = new Map();
  private gapMs: number;

  constructor(gapMs: number = 30000) {
    this.gapMs = gapMs;
  }

  addEvent<T>(
    sessionKey: string,
    timestamp: number,
    event: T,
    reducer: (acc: any, event: T) => any,
    initialValue: any,
  ): SessionState {
    let session = this.sessions.get(sessionKey);

    if (!session || timestamp - session.lastActivity > this.gapMs) {
      // New session
      if (session) {
        // Close previous session
        session.endTime = session.lastActivity;
        session.closed = true;
      }

      session = {
        key: sessionKey,
        startTime: timestamp,
        endTime: null,
        lastActivity: timestamp,
        value: initialValue,
        eventCount: 0,
        closed: false,
      };
      this.sessions.set(sessionKey, session);
    }

    session.value = reducer(session.value, event);
    session.eventCount++;
    session.lastActivity = timestamp;

    return session;
  }

  getClosedSessions(currentTime: number): SessionState[] {
    const closed: SessionState[] = [];

    for (const [key, session] of this.sessions.entries()) {
      if (!session.closed && currentTime - session.lastActivity > this.gapMs) {
        session.endTime = session.lastActivity;
        session.closed = true;
        closed.push(session);
        this.sessions.delete(key);
      }
    }

    return closed;
  }
}
```

#### 2.2 Stream Processor Service

```typescript
// src/stream-processor/stream-processor.service.ts

@Injectable()
export class StreamProcessorService implements OnModuleInit {
  private readonly logger = new Logger(StreamProcessorService.name);
  private tumblingWindows: Map<string, TumblingWindowAggregator> = new Map();
  private sessionWindows: Map<string, SessionWindowAggregator> = new Map();

  constructor(
    private kafkaConsumer: KafkaConsumerService,
    private kafkaProducer: KafkaProducerService,
    private analyticsService: RealTimeAnalyticsService,
    private alertsService: AlertsService,
  ) {}

  async onModuleInit() {
    // Register handlers
    await this.kafkaConsumer.subscribe('game-events', this.processGameEvent.bind(this));
    await this.kafkaConsumer.subscribe('transactions', this.processTransaction.bind(this));
    await this.kafkaConsumer.subscribe('player-sessions', this.processSession.bind(this));

    // Start cleanup interval
    setInterval(() => this.cleanupWindows(), 60000);

    // Start window emission interval
    setInterval(() => this.emitCompletedWindows(), 5000);
  }

  async processGameEvent(event: GameEvent): Promise<void> {
    const startTime = Date.now();

    try {
      // 1. Real-time analytics update
      await this.analyticsService.trackGameEvent(event);

      // 2. GGR windowed aggregation (5-minute tumbling)
      const ggrWindow = this.getOrCreateTumblingWindow('ggr', 300000);
      const ggr = (event.betAmount || 0) - (event.winAmount || 0);

      ggrWindow.aggregate(
        event,
        event.timestamp,
        `partner:${event.partnerId}`,
        (acc, e) => ({
          totalBets: acc.totalBets + (e.betAmount || 0),
          totalWins: acc.totalWins + (e.winAmount || 0),
          ggr: acc.ggr + ((e.betAmount || 0) - (e.winAmount || 0)),
          roundCount: acc.roundCount + 1,
        }),
        { totalBets: 0, totalWins: 0, ggr: 0, roundCount: 0 },
      );

      // 3. Player session tracking (session window)
      const sessionWindow = this.getOrCreateSessionWindow('player-activity', 300000);
      sessionWindow.addEvent(
        `player:${event.playerId}`,
        event.timestamp,
        event,
        (acc, e) => ({
          bets: acc.bets + (e.betAmount || 0),
          wins: acc.wins + (e.winAmount || 0),
          rounds: acc.rounds + 1,
        }),
        { bets: 0, wins: 0, rounds: 0 },
      );

      // 4. Anomaly detection
      if (event.winAmount && event.betAmount && event.winAmount > event.betAmount * 1000) {
        await this.alertsService.trigger({
          type: 'LARGE_WIN_ANOMALY',
          severity: 'HIGH',
          playerId: event.playerId,
          partnerId: event.partnerId,
          gameId: event.gameId,
          data: {
            betAmount: event.betAmount,
            winAmount: event.winAmount,
            multiplier: event.winAmount / event.betAmount,
          },
        });
      }

      // 5. Emit processed event metric
      await this.kafkaProducer.publish('metrics', {
        metricId: uuidv4(),
        metricName: 'game_event_processed',
        timestamp: Date.now(),
        value: Date.now() - startTime,
        aggregationType: 'GAUGE',
        windowType: 'NONE',
        windowSizeMs: 0,
        dimensions: {
          eventType: event.eventType,
          gameId: event.gameId,
          partnerId: event.partnerId,
        },
        tags: ['processing', 'latency'],
      });

    } catch (error) {
      this.logger.error(`Failed to process game event: ${error.message}`, error.stack);
      throw error;
    }
  }

  async processTransaction(event: TransactionEvent): Promise<void> {
    // Track in real-time analytics
    await this.analyticsService.trackTransaction(event);

    // Volume aggregation (1-minute tumbling)
    const volumeWindow = this.getOrCreateTumblingWindow('tx-volume', 60000);
    volumeWindow.aggregate(
      event,
      event.timestamp,
      `type:${event.transactionType}`,
      (acc, e) => ({
        count: acc.count + 1,
        totalAmount: acc.totalAmount + e.amount,
        currencies: { ...acc.currencies, [e.currency]: (acc.currencies[e.currency] || 0) + e.amount },
      }),
      { count: 0, totalAmount: 0, currencies: {} },
    );

    // Alert on large transactions
    if (event.amount > 10000) {
      await this.alertsService.trigger({
        type: 'LARGE_TRANSACTION',
        severity: 'MEDIUM',
        playerId: event.playerId,
        partnerId: event.partnerId,
        data: {
          transactionType: event.transactionType,
          amount: event.amount,
          currency: event.currency,
        },
      });
    }
  }

  async processSession(event: PlayerSessionEvent): Promise<void> {
    // Track session lifecycle
    if (event.eventType === 'SESSION_ENDED') {
      await this.analyticsService.trackSessionEnd({
        playerId: event.playerId,
        partnerId: event.partnerId,
        duration: event.duration,
        totalBets: event.totalBets,
        totalWins: event.totalWins,
      });
    }
  }

  private getOrCreateTumblingWindow(name: string, sizeMs: number): TumblingWindowAggregator {
    if (!this.tumblingWindows.has(name)) {
      this.tumblingWindows.set(name, new TumblingWindowAggregator(sizeMs));
    }
    return this.tumblingWindows.get(name);
  }

  private getOrCreateSessionWindow(name: string, gapMs: number): SessionWindowAggregator {
    if (!this.sessionWindows.has(name)) {
      this.sessionWindows.set(name, new SessionWindowAggregator(gapMs));
    }
    return this.sessionWindows.get(name);
  }

  private async emitCompletedWindows(): Promise<void> {
    const now = Date.now();

    for (const [name, window] of this.tumblingWindows) {
      const completed = window.getCompletedWindows(now);
      for (const w of completed) {
        await this.kafkaProducer.publish('metrics', {
          metricId: uuidv4(),
          metricName: `window_${name}`,
          timestamp: w.windowEnd,
          value: w.value,
          aggregationType: 'AGGREGATE',
          windowType: 'TUMBLING',
          windowSizeMs: w.windowEnd - w.windowStart,
          dimensions: { groupKey: w.groupKey },
          tags: ['window', name],
        });
      }
    }

    for (const [name, window] of this.sessionWindows) {
      const closed = window.getClosedSessions(now);
      for (const s of closed) {
        await this.kafkaProducer.publish('metrics', {
          metricId: uuidv4(),
          metricName: `session_${name}`,
          timestamp: s.endTime,
          value: s.value,
          aggregationType: 'SESSION',
          windowType: 'SESSION',
          windowSizeMs: s.endTime - s.startTime,
          dimensions: { sessionKey: s.key },
          tags: ['session', name],
        });
      }
    }
  }

  private cleanupWindows(): void {
    const maxAge = 3600000; // 1 hour
    for (const window of this.tumblingWindows.values()) {
      window.cleanup(maxAge);
    }
  }
}
```

---

### Phase 3: Data Lake Query Engine (Priority: Medium)

**Goal:** Enable historical data querying from Parquet files

#### 3.1 Query Engine Service

```typescript
// src/data-lake/query-engine.service.ts

import { Injectable, Logger } from '@nestjs/common';
import * as parquet from 'parquetjs';

@Injectable()
export class QueryEngineService {
  private readonly logger = new Logger(QueryEngineService.name);

  constructor(private dataLakeService: DataLakeService) {}

  async query(params: QueryParams): Promise<QueryResult> {
    const {
      eventType,
      startTime,
      endTime,
      filters = {},
      aggregations = [],
      groupBy = [],
      limit = 1000,
      offset = 0,
    } = params;

    // 1. Determine partition paths
    const partitions = this.getPartitionPaths(eventType, startTime, endTime);

    // 2. Read and filter events from each partition
    let allEvents: any[] = [];
    for (const partition of partitions) {
      const events = await this.readPartition(partition, filters);
      allEvents = allEvents.concat(events);
    }

    // 3. Apply aggregations if specified
    if (aggregations.length > 0) {
      return this.aggregate(allEvents, aggregations, groupBy);
    }

    // 4. Apply pagination
    const total = allEvents.length;
    const paginatedEvents = allEvents.slice(offset, offset + limit);

    return {
      events: paginatedEvents,
      total,
      limit,
      offset,
      hasMore: offset + limit < total,
    };
  }

  private getPartitionPaths(eventType: string, startTime: Date, endTime: Date): string[] {
    const paths: string[] = [];
    const current = new Date(startTime);

    while (current <= endTime) {
      const year = current.getFullYear();
      const month = String(current.getMonth() + 1).padStart(2, '0');
      const day = String(current.getDate()).padStart(2, '0');

      paths.push(`${eventType}/year=${year}/month=${month}/day=${day}/`);
      current.setDate(current.getDate() + 1);
    }

    return paths;
  }

  private async readPartition(partition: string, filters: Record<string, any>): Promise<any[]> {
    const events: any[] = [];

    try {
      const objects = await this.dataLakeService.listObjects(partition);

      for (const object of objects) {
        if (!object.name.endsWith('.parquet')) continue;

        const buffer = await this.dataLakeService.getObject(object.name);
        const reader = await parquet.ParquetReader.openBuffer(buffer);
        const cursor = reader.getCursor();

        let record = null;
        while (record = await cursor.next()) {
          if (this.matchesFilters(record, filters)) {
            events.push(record);
          }
        }

        await reader.close();
      }
    } catch (error) {
      this.logger.warn(`Failed to read partition ${partition}: ${error.message}`);
    }

    return events;
  }

  private matchesFilters(record: any, filters: Record<string, any>): boolean {
    for (const [key, value] of Object.entries(filters)) {
      if (typeof value === 'object' && value !== null) {
        // Handle operators
        if (value.$eq !== undefined && record[key] !== value.$eq) return false;
        if (value.$ne !== undefined && record[key] === value.$ne) return false;
        if (value.$gt !== undefined && record[key] <= value.$gt) return false;
        if (value.$gte !== undefined && record[key] < value.$gte) return false;
        if (value.$lt !== undefined && record[key] >= value.$lt) return false;
        if (value.$lte !== undefined && record[key] > value.$lte) return false;
        if (value.$in !== undefined && !value.$in.includes(record[key])) return false;
      } else {
        if (record[key] !== value) return false;
      }
    }
    return true;
  }

  private aggregate(
    events: any[],
    aggregations: Aggregation[],
    groupBy: string[],
  ): QueryResult {
    if (groupBy.length === 0) {
      // Global aggregation
      const result = this.computeAggregations(events, aggregations);
      return { aggregations: [result], total: events.length };
    }

    // Group by aggregation
    const groups = new Map<string, any[]>();

    for (const event of events) {
      const groupKey = groupBy.map(k => event[k]).join('|');
      if (!groups.has(groupKey)) {
        groups.set(groupKey, []);
      }
      groups.get(groupKey).push(event);
    }

    const results: any[] = [];
    for (const [key, groupEvents] of groups) {
      const keyParts = key.split('|');
      const groupValues: Record<string, any> = {};
      groupBy.forEach((k, i) => { groupValues[k] = keyParts[i]; });

      const aggregationResult = this.computeAggregations(groupEvents, aggregations);
      results.push({ ...groupValues, ...aggregationResult });
    }

    return { aggregations: results, total: events.length };
  }

  private computeAggregations(events: any[], aggregations: Aggregation[]): Record<string, any> {
    const result: Record<string, any> = {};

    for (const agg of aggregations) {
      const values = events.map(e => e[agg.field]).filter(v => v !== null && v !== undefined);

      switch (agg.type) {
        case 'COUNT':
          result[agg.alias || `count_${agg.field}`] = values.length;
          break;
        case 'SUM':
          result[agg.alias || `sum_${agg.field}`] = values.reduce((a, b) => a + b, 0);
          break;
        case 'AVG':
          result[agg.alias || `avg_${agg.field}`] = values.length > 0
            ? values.reduce((a, b) => a + b, 0) / values.length
            : 0;
          break;
        case 'MIN':
          result[agg.alias || `min_${agg.field}`] = Math.min(...values);
          break;
        case 'MAX':
          result[agg.alias || `max_${agg.field}`] = Math.max(...values);
          break;
        case 'DISTINCT':
          result[agg.alias || `distinct_${agg.field}`] = new Set(values).size;
          break;
      }
    }

    return result;
  }
}

interface QueryParams {
  eventType: string;
  startTime: Date;
  endTime: Date;
  filters?: Record<string, any>;
  aggregations?: Aggregation[];
  groupBy?: string[];
  limit?: number;
  offset?: number;
}

interface Aggregation {
  type: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX' | 'DISTINCT';
  field: string;
  alias?: string;
}

interface QueryResult {
  events?: any[];
  aggregations?: any[];
  total: number;
  limit?: number;
  offset?: number;
  hasMore?: boolean;
}
```

---

### Phase 4: Alert System (Priority: Medium)

**Goal:** Threshold-based alerting and notifications

#### 4.1 Alert Service

```typescript
// src/alerts/alerts.service.ts

@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);
  private alertRules: AlertRule[] = [];
  private activeAlerts: Map<string, Alert> = new Map();

  constructor(
    @InjectRedis() private redis: Redis,
    private kafkaProducer: KafkaProducerService,
    private config: ConfigService,
  ) {}

  async onModuleInit() {
    // Load alert rules from config
    await this.loadAlertRules();
  }

  async trigger(alertData: TriggerAlertDto): Promise<Alert> {
    const alertId = uuidv4();
    const alert: Alert = {
      id: alertId,
      type: alertData.type,
      severity: alertData.severity,
      timestamp: Date.now(),
      playerId: alertData.playerId,
      partnerId: alertData.partnerId,
      gameId: alertData.gameId,
      data: alertData.data,
      status: 'ACTIVE',
      acknowledgedAt: null,
      resolvedAt: null,
    };

    // Check for duplicate/debounce
    const dedupeKey = `alert:dedupe:${alert.type}:${alert.playerId || ''}:${alert.partnerId || ''}`;
    const isDuplicate = await this.redis.get(dedupeKey);

    if (isDuplicate) {
      this.logger.debug(`Alert deduplicated: ${dedupeKey}`);
      return null;
    }

    // Set dedupe key with 5-minute TTL
    await this.redis.setex(dedupeKey, 300, '1');

    // Store alert
    await this.redis.hset('alerts:active', alertId, JSON.stringify(alert));
    this.activeAlerts.set(alertId, alert);

    // Publish to Kafka
    await this.kafkaProducer.publish('alerts', alert);

    // Execute notification handlers
    await this.executeNotifications(alert);

    this.logger.warn(`Alert triggered: ${alert.type} (${alert.severity})`, alert.data);

    return alert;
  }

  async acknowledge(alertId: string, userId: string): Promise<Alert> {
    const alertJson = await this.redis.hget('alerts:active', alertId);
    if (!alertJson) {
      throw new NotFoundException(`Alert ${alertId} not found`);
    }

    const alert: Alert = JSON.parse(alertJson);
    alert.status = 'ACKNOWLEDGED';
    alert.acknowledgedAt = Date.now();
    alert.acknowledgedBy = userId;

    await this.redis.hset('alerts:active', alertId, JSON.stringify(alert));
    this.activeAlerts.set(alertId, alert);

    return alert;
  }

  async resolve(alertId: string, userId: string, resolution: string): Promise<Alert> {
    const alertJson = await this.redis.hget('alerts:active', alertId);
    if (!alertJson) {
      throw new NotFoundException(`Alert ${alertId} not found`);
    }

    const alert: Alert = JSON.parse(alertJson);
    alert.status = 'RESOLVED';
    alert.resolvedAt = Date.now();
    alert.resolvedBy = userId;
    alert.resolution = resolution;

    // Move to resolved set
    await this.redis.hdel('alerts:active', alertId);
    await this.redis.hset('alerts:resolved', alertId, JSON.stringify(alert));
    await this.redis.expire('alerts:resolved', 604800); // 7 days

    this.activeAlerts.delete(alertId);

    return alert;
  }

  async getActiveAlerts(filters?: AlertFilters): Promise<Alert[]> {
    const alerts = await this.redis.hgetall('alerts:active');
    let result = Object.values(alerts).map(a => JSON.parse(a));

    if (filters) {
      if (filters.type) result = result.filter(a => a.type === filters.type);
      if (filters.severity) result = result.filter(a => a.severity === filters.severity);
      if (filters.partnerId) result = result.filter(a => a.partnerId === filters.partnerId);
    }

    return result.sort((a, b) => b.timestamp - a.timestamp);
  }

  async checkThresholds(metricName: string, value: number, dimensions: Record<string, any>): Promise<void> {
    for (const rule of this.alertRules) {
      if (rule.metricName !== metricName) continue;

      const shouldTrigger = this.evaluateCondition(rule.condition, value);

      if (shouldTrigger) {
        await this.trigger({
          type: rule.alertType,
          severity: rule.severity,
          partnerId: dimensions.partnerId,
          playerId: dimensions.playerId,
          gameId: dimensions.gameId,
          data: {
            metricName,
            value,
            threshold: rule.condition.threshold,
            dimensions,
          },
        });
      }
    }
  }

  private evaluateCondition(condition: AlertCondition, value: number): boolean {
    switch (condition.operator) {
      case 'GT': return value > condition.threshold;
      case 'GTE': return value >= condition.threshold;
      case 'LT': return value < condition.threshold;
      case 'LTE': return value <= condition.threshold;
      case 'EQ': return value === condition.threshold;
      case 'NE': return value !== condition.threshold;
      default: return false;
    }
  }

  private async executeNotifications(alert: Alert): Promise<void> {
    // Webhook notification
    const webhookUrl = this.config.get('ALERT_WEBHOOK_URL');
    if (webhookUrl) {
      try {
        await axios.post(webhookUrl, alert, { timeout: 5000 });
      } catch (error) {
        this.logger.error(`Failed to send webhook notification: ${error.message}`);
      }
    }

    // Slack notification for high severity
    if (alert.severity === 'CRITICAL' || alert.severity === 'HIGH') {
      const slackUrl = this.config.get('SLACK_WEBHOOK_URL');
      if (slackUrl) {
        try {
          await axios.post(slackUrl, {
            text: `:warning: *${alert.type}* (${alert.severity})`,
            attachments: [{
              color: alert.severity === 'CRITICAL' ? 'danger' : 'warning',
              fields: Object.entries(alert.data).map(([k, v]) => ({
                title: k,
                value: String(v),
                short: true,
              })),
            }],
          });
        } catch (error) {
          this.logger.error(`Failed to send Slack notification: ${error.message}`);
        }
      }
    }
  }

  private async loadAlertRules(): Promise<void> {
    this.alertRules = [
      {
        name: 'Large Win Detection',
        metricName: 'win_multiplier',
        condition: { operator: 'GT', threshold: 1000 },
        alertType: 'LARGE_WIN_ANOMALY',
        severity: 'HIGH',
      },
      {
        name: 'High Transaction Volume',
        metricName: 'tx_count_1m',
        condition: { operator: 'GT', threshold: 1000 },
        alertType: 'HIGH_VOLUME',
        severity: 'MEDIUM',
      },
      {
        name: 'Processing Latency',
        metricName: 'processing_latency_p99',
        condition: { operator: 'GT', threshold: 100 },
        alertType: 'HIGH_LATENCY',
        severity: 'HIGH',
      },
      {
        name: 'Consumer Lag',
        metricName: 'consumer_lag',
        condition: { operator: 'GT', threshold: 10000 },
        alertType: 'CONSUMER_LAG',
        severity: 'CRITICAL',
      },
    ];
  }
}
```

---

### Phase 5: WebSocket Gateway (Priority: Medium)

**Goal:** Real-time event streaming with NestJS WebSocket gateway

#### 5.1 WebSocket Gateway

```typescript
// src/websocket/websocket.gateway.ts

import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, WebSocket } from 'ws';

@WebSocketGateway(3001, { transports: ['websocket'] })
export class DataHubGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private clients: Map<string, ClientState> = new Map();
  private readonly logger = new Logger(DataHubGateway.name);

  constructor(
    private kafkaConsumer: KafkaConsumerService,
    private metricsCollector: MetricsCollector,
  ) {}

  async onModuleInit() {
    // Subscribe to topics for broadcasting
    await this.kafkaConsumer.subscribe('game-events', this.broadcastEvent.bind(this, 'game-events'));
    await this.kafkaConsumer.subscribe('transactions', this.broadcastEvent.bind(this, 'transactions'));
    await this.kafkaConsumer.subscribe('metrics', this.broadcastEvent.bind(this, 'metrics'));
    await this.kafkaConsumer.subscribe('alerts', this.broadcastEvent.bind(this, 'alerts'));
  }

  handleConnection(client: WebSocket) {
    const clientId = uuidv4();
    this.clients.set(clientId, {
      id: clientId,
      socket: client,
      subscriptions: new Set(),
      filters: {},
      connectedAt: Date.now(),
    });

    this.metricsCollector.incrementConnections();
    this.logger.log(`Client connected: ${clientId}`);

    client.send(JSON.stringify({
      type: 'connected',
      clientId,
      timestamp: Date.now(),
    }));
  }

  handleDisconnect(client: WebSocket) {
    for (const [clientId, state] of this.clients.entries()) {
      if (state.socket === client) {
        this.clients.delete(clientId);
        this.metricsCollector.decrementConnections();
        this.logger.log(`Client disconnected: ${clientId}`);
        break;
      }
    }
  }

  @SubscribeMessage('subscribe')
  handleSubscribe(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: { topics: string[] },
  ) {
    const clientState = this.getClientState(client);
    if (!clientState) return;

    for (const topic of data.topics) {
      clientState.subscriptions.add(topic);
    }

    client.send(JSON.stringify({
      type: 'subscribed',
      topics: Array.from(clientState.subscriptions),
      timestamp: Date.now(),
    }));
  }

  @SubscribeMessage('unsubscribe')
  handleUnsubscribe(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: { topics: string[] },
  ) {
    const clientState = this.getClientState(client);
    if (!clientState) return;

    for (const topic of data.topics) {
      clientState.subscriptions.delete(topic);
    }

    client.send(JSON.stringify({
      type: 'unsubscribed',
      topics: data.topics,
      timestamp: Date.now(),
    }));
  }

  @SubscribeMessage('filter')
  handleFilter(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: { playerId?: string; partnerId?: string; gameId?: string },
  ) {
    const clientState = this.getClientState(client);
    if (!clientState) return;

    clientState.filters = {
      ...clientState.filters,
      ...data,
    };

    client.send(JSON.stringify({
      type: 'filter_applied',
      filters: clientState.filters,
      timestamp: Date.now(),
    }));
  }

  private async broadcastEvent(topic: string, event: any): Promise<void> {
    const message = JSON.stringify({
      type: 'event',
      topic,
      data: event,
      timestamp: Date.now(),
    });

    for (const [clientId, state] of this.clients.entries()) {
      // Check subscription
      if (!state.subscriptions.has(topic)) continue;

      // Apply filters
      if (state.filters.playerId && event.playerId !== state.filters.playerId) continue;
      if (state.filters.partnerId && event.partnerId !== state.filters.partnerId) continue;
      if (state.filters.gameId && event.gameId !== state.filters.gameId) continue;

      try {
        state.socket.send(message);
      } catch (error) {
        this.logger.error(`Failed to send to client ${clientId}: ${error.message}`);
      }
    }
  }

  private getClientState(client: WebSocket): ClientState | null {
    for (const state of this.clients.values()) {
      if (state.socket === client) {
        return state;
      }
    }
    return null;
  }

  // Public method for broadcasting from services
  broadcast(topic: string, event: any): void {
    this.broadcastEvent(topic, event);
  }
}

interface ClientState {
  id: string;
  socket: WebSocket;
  subscriptions: Set<string>;
  filters: {
    playerId?: string;
    partnerId?: string;
    gameId?: string;
  };
  connectedAt: number;
}
```

---

### Phase 6: GraphQL API (Priority: Medium)

**Goal:** Complete GraphQL implementation with subscriptions

#### 6.1 GraphQL Module

```typescript
// src/graphql/graphql.module.ts

import { Module } from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { PubSub } from 'graphql-subscriptions';
import { EventsResolver } from './resolvers/events.resolver';
import { AnalyticsResolver } from './resolvers/analytics.resolver';
import { AlertsResolver } from './resolvers/alerts.resolver';

export const PUB_SUB = 'PUB_SUB';

@Module({
  imports: [
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: 'schema.gql',
      subscriptions: {
        'graphql-ws': true,
        'subscriptions-transport-ws': true,
      },
      playground: process.env.NODE_ENV !== 'production',
    }),
  ],
  providers: [
    {
      provide: PUB_SUB,
      useValue: new PubSub(),
    },
    EventsResolver,
    AnalyticsResolver,
    AlertsResolver,
  ],
})
export class GraphqlModule {}

// src/graphql/resolvers/events.resolver.ts

@Resolver('Event')
export class EventsResolver {
  constructor(
    @Inject(PUB_SUB) private pubSub: PubSub,
    private eventsService: EventsService,
    private queryEngine: QueryEngineService,
  ) {}

  @Mutation(() => Boolean)
  async publishGameEvent(@Args('input') input: GameEventInput): Promise<boolean> {
    await this.eventsService.publishGameEvent(input);
    return true;
  }

  @Mutation(() => Boolean)
  async publishTransaction(@Args('input') input: TransactionInput): Promise<boolean> {
    await this.eventsService.publishTransaction(input);
    return true;
  }

  @Query(() => EventQueryResult)
  async queryEvents(@Args('params') params: EventQueryInput): Promise<EventQueryResult> {
    return this.queryEngine.query({
      eventType: params.eventType,
      startTime: new Date(params.startTime),
      endTime: new Date(params.endTime),
      filters: params.filters,
      aggregations: params.aggregations,
      groupBy: params.groupBy,
      limit: params.limit,
      offset: params.offset,
    });
  }

  @Subscription(() => GameEvent, {
    filter: (payload, variables) => {
      if (variables.playerId && payload.gameEvent.playerId !== variables.playerId) return false;
      if (variables.gameId && payload.gameEvent.gameId !== variables.gameId) return false;
      if (variables.partnerId && payload.gameEvent.partnerId !== variables.partnerId) return false;
      return true;
    },
  })
  gameEvents(
    @Args('playerId', { nullable: true }) playerId?: string,
    @Args('gameId', { nullable: true }) gameId?: string,
    @Args('partnerId', { nullable: true }) partnerId?: string,
  ) {
    return this.pubSub.asyncIterator('gameEvents');
  }

  @Subscription(() => TransactionEvent, {
    filter: (payload, variables) => {
      if (variables.playerId && payload.transaction.playerId !== variables.playerId) return false;
      if (variables.partnerId && payload.transaction.partnerId !== variables.partnerId) return false;
      return true;
    },
  })
  transactions(
    @Args('playerId', { nullable: true }) playerId?: string,
    @Args('partnerId', { nullable: true }) partnerId?: string,
  ) {
    return this.pubSub.asyncIterator('transactions');
  }

  @Subscription(() => MetricEvent)
  metrics(@Args('metricName', { nullable: true }) metricName?: string) {
    return this.pubSub.asyncIterator('metrics');
  }

  @Subscription(() => Alert)
  alerts(
    @Args('severity', { nullable: true }) severity?: string,
    @Args('partnerId', { nullable: true }) partnerId?: string,
  ) {
    return this.pubSub.asyncIterator('alerts');
  }
}

// src/graphql/resolvers/analytics.resolver.ts

@Resolver('Analytics')
export class AnalyticsResolver {
  constructor(private analyticsService: RealTimeAnalyticsService) {}

  @Query(() => PlayerStats)
  async playerStats(@Args('playerId') playerId: string): Promise<PlayerStats> {
    return this.analyticsService.getPlayerStats(playerId);
  }

  @Query(() => GameStats)
  async gameStats(@Args('gameId') gameId: string): Promise<GameStats> {
    return this.analyticsService.getGameStats(gameId);
  }

  @Query(() => PartnerStats)
  async partnerStats(@Args('partnerId') partnerId: string): Promise<PartnerStats> {
    return this.analyticsService.getPartnerStats(partnerId);
  }

  @Query(() => [GameLeaderboard])
  async topGames(@Args('limit', { defaultValue: 10 }) limit: number): Promise<GameLeaderboard[]> {
    return this.analyticsService.getTopGames(limit);
  }

  @Query(() => RealtimeMetrics)
  async realtimeMetrics(
    @Args('metricName') metricName: string,
    @Args('windowMinutes', { defaultValue: 5 }) windowMinutes: number,
  ): Promise<RealtimeMetrics> {
    return this.analyticsService.getRealtimeMetrics(metricName, windowMinutes);
  }
}
```

---

### Phase 7: Service Integration SDKs (Priority: Medium)

**Goal:** Client SDKs for platform services to publish events

#### 7.1 DataHub Client SDK

```typescript
// packages/datahub-client/src/datahub-client.ts

import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import WebSocket from 'ws';

@Injectable()
export class DataHubClient {
  private readonly logger = new Logger(DataHubClient.name);
  private readonly baseUrl: string;
  private readonly wsUrl: string;
  private wsClient: WebSocket | null = null;
  private eventHandlers: Map<string, (event: any) => void> = new Map();

  constructor(
    private httpService: HttpService,
    private config: ConfigService,
  ) {
    this.baseUrl = config.get('DATAHUB_URL', 'http://data-hub.applications.svc.cluster.local:8007');
    this.wsUrl = config.get('DATAHUB_WS_URL', 'ws://data-hub.applications.svc.cluster.local:3001');
  }

  // REST API Methods

  async publishGameEvent(event: GameEventDto): Promise<void> {
    try {
      await this.httpService.axiosRef.post(`${this.baseUrl}/api/events/game`, event);
    } catch (error) {
      this.logger.error(`Failed to publish game event: ${error.message}`);
      throw error;
    }
  }

  async publishTransaction(event: TransactionEventDto): Promise<void> {
    try {
      await this.httpService.axiosRef.post(`${this.baseUrl}/api/events/transaction`, event);
    } catch (error) {
      this.logger.error(`Failed to publish transaction: ${error.message}`);
      throw error;
    }
  }

  async publishSession(event: SessionEventDto): Promise<void> {
    try {
      await this.httpService.axiosRef.post(`${this.baseUrl}/api/events/session`, event);
    } catch (error) {
      this.logger.error(`Failed to publish session: ${error.message}`);
      throw error;
    }
  }

  async publishBatch(events: BatchEventDto[]): Promise<void> {
    try {
      await this.httpService.axiosRef.post(`${this.baseUrl}/api/events/batch`, { events });
    } catch (error) {
      this.logger.error(`Failed to publish batch: ${error.message}`);
      throw error;
    }
  }

  async getHealth(): Promise<{ status: string; timestamp: number }> {
    const response = await this.httpService.axiosRef.get(`${this.baseUrl}/health`);
    return response.data;
  }

  // WebSocket Methods

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.wsClient = new WebSocket(this.wsUrl);

      this.wsClient.on('open', () => {
        this.logger.log('Connected to DataHub WebSocket');
        resolve();
      });

      this.wsClient.on('error', (error) => {
        this.logger.error(`WebSocket error: ${error.message}`);
        reject(error);
      });

      this.wsClient.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(message);
        } catch (error) {
          this.logger.error(`Failed to parse WebSocket message: ${error.message}`);
        }
      });

      this.wsClient.on('close', () => {
        this.logger.log('Disconnected from DataHub WebSocket');
        this.scheduleReconnect();
      });
    });
  }

  subscribe(topics: string[]): void {
    if (!this.wsClient || this.wsClient.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket not connected');
    }

    this.wsClient.send(JSON.stringify({
      type: 'subscribe',
      topics,
    }));
  }

  unsubscribe(topics: string[]): void {
    if (!this.wsClient || this.wsClient.readyState !== WebSocket.OPEN) return;

    this.wsClient.send(JSON.stringify({
      type: 'unsubscribe',
      topics,
    }));
  }

  setFilter(filter: { playerId?: string; partnerId?: string; gameId?: string }): void {
    if (!this.wsClient || this.wsClient.readyState !== WebSocket.OPEN) return;

    this.wsClient.send(JSON.stringify({
      type: 'filter',
      ...filter,
    }));
  }

  onEvent(topic: string, handler: (event: any) => void): void {
    this.eventHandlers.set(topic, handler);
  }

  disconnect(): void {
    if (this.wsClient) {
      this.wsClient.close();
      this.wsClient = null;
    }
  }

  private handleMessage(message: any): void {
    if (message.type === 'event') {
      const handler = this.eventHandlers.get(message.topic);
      if (handler) {
        handler(message.data);
      }
    }
  }

  private scheduleReconnect(): void {
    setTimeout(() => {
      this.logger.log('Attempting to reconnect to DataHub...');
      this.connect().catch(error => {
        this.logger.error(`Reconnect failed: ${error.message}`);
        this.scheduleReconnect();
      });
    }, 5000);
  }
}

// Usage in other services:

// gammatrix-core/src/wallet/wallet.service.ts
@Injectable()
export class WalletService {
  constructor(private dataHubClient: DataHubClient) {}

  async credit(walletId: string, amount: number, metadata: any): Promise<void> {
    // ... credit logic ...

    // Publish to DataHub
    await this.dataHubClient.publishTransaction({
      transactionId: uuidv4(),
      transactionType: 'DEPOSIT',
      timestamp: Date.now(),
      playerId: wallet.playerId,
      partnerId: wallet.partnerId || 'default',
      currency: wallet.currency,
      amount,
      balanceBefore: wallet.balance - amount,
      balanceAfter: wallet.balance,
      status: 'COMPLETED',
      metadata,
    });
  }
}
```

---

### Phase 8: Production Deployment (Priority: High)

#### 8.1 Dockerfile

```dockerfile
# agents/data-hub/Dockerfile
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:18-alpine AS production
WORKDIR /app
ENV NODE_ENV=production

# Install production dependencies only
COPY package*.json ./
RUN npm ci --only=production

# Copy built application
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/schemas ./schemas

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001 && \
    chown -R nestjs:nodejs /app

USER nestjs

EXPOSE 8007 3001 9090

CMD ["node", "dist/main.js"]
```

#### 8.2 Kubernetes Deployment

```yaml
# infrastructure/k8s/base/applications/data-hub-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: data-hub
  namespace: applications
  labels:
    app: data-hub
    tier: streaming
spec:
  replicas: 3
  selector:
    matchLabels:
      app: data-hub
  template:
    metadata:
      labels:
        app: data-hub
      annotations:
        prometheus.io/scrape: "true"
        prometheus.io/port: "9090"
    spec:
      containers:
        - name: data-hub
          image: nexusgamesstaging.azurecr.io/data-hub:staging-latest
          ports:
            - name: http
              containerPort: 8007
            - name: websocket
              containerPort: 3001
            - name: metrics
              containerPort: 9090
          env:
            - name: NODE_ENV
              value: "production"
            - name: KAFKA_BROKERS
              value: "kafka.messaging.svc.cluster.local:9092"
            - name: KAFKA_CLIENT_ID
              valueFrom:
                fieldRef:
                  fieldPath: metadata.name
            - name: KAFKA_GROUP_ID
              value: "data-hub-consumer-group"
            - name: SCHEMA_REGISTRY_URL
              value: "http://schema-registry.messaging.svc.cluster.local:8081"
            - name: REDIS_URL
              valueFrom:
                secretKeyRef:
                  name: redis-credentials
                  key: url
            - name: MINIO_ENDPOINT
              value: "minio.storage.svc.cluster.local"
            - name: MINIO_PORT
              value: "9000"
            - name: MINIO_ACCESS_KEY
              valueFrom:
                secretKeyRef:
                  name: minio-credentials
                  key: access-key
            - name: MINIO_SECRET_KEY
              valueFrom:
                secretKeyRef:
                  name: minio-credentials
                  key: secret-key
            - name: MINIO_BUCKET
              value: "datahub-lake"
          livenessProbe:
            httpGet:
              path: /health
              port: 8007
            initialDelaySeconds: 30
            periodSeconds: 10
          readinessProbe:
            httpGet:
              path: /health
              port: 8007
            initialDelaySeconds: 10
            periodSeconds: 5
          resources:
            requests:
              cpu: "500m"
              memory: "1Gi"
            limits:
              cpu: "2000m"
              memory: "4Gi"
---
apiVersion: v1
kind: Service
metadata:
  name: data-hub
  namespace: applications
spec:
  selector:
    app: data-hub
  ports:
    - name: http
      port: 8007
      targetPort: 8007
    - name: websocket
      port: 3001
      targetPort: 3001
    - name: metrics
      port: 9090
      targetPort: 9090
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: data-hub-hpa
  namespace: applications
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: data-hub
  minReplicas: 3
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: data-hub-pdb
  namespace: applications
spec:
  minAvailable: 2
  selector:
    matchLabels:
      app: data-hub
```

#### 8.3 Kong Ingress

```yaml
# infrastructure/k8s/base/gateway/data-hub-ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: data-hub-ingress
  namespace: applications
  annotations:
    konghq.com/strip-path: "false"
    konghq.com/protocols: "https"
spec:
  ingressClassName: kong
  rules:
    - host: api.nexusgames.xyz
      http:
        paths:
          - path: /data-hub
            pathType: Prefix
            backend:
              service:
                name: data-hub
                port:
                  number: 8007
    - host: ws.nexusgames.xyz
      http:
        paths:
          - path: /events
            pathType: Prefix
            backend:
              service:
                name: data-hub
                port:
                  number: 3001
```

---

## API Reference Summary

### REST API (Port 8007)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check |
| `/api/events/game` | POST | Publish game event |
| `/api/events/transaction` | POST | Publish transaction |
| `/api/events/session` | POST | Publish session event |
| `/api/events/batch` | POST | Publish batch of events |
| `/api/query` | POST | Query historical events |
| `/api/metrics/realtime` | GET | Get real-time metrics |
| `/api/alerts` | GET | List active alerts |
| `/api/alerts/:id/acknowledge` | POST | Acknowledge alert |
| `/api/alerts/:id/resolve` | POST | Resolve alert |

### WebSocket API (Port 3001)

| Message Type | Direction | Description |
|--------------|-----------|-------------|
| `subscribe` | Client → Server | Subscribe to topics |
| `unsubscribe` | Client → Server | Unsubscribe from topics |
| `filter` | Client → Server | Apply event filters |
| `event` | Server → Client | Event broadcast |
| `connected` | Server → Client | Connection confirmed |
| `subscribed` | Server → Client | Subscription confirmed |

### GraphQL API

| Operation | Type | Description |
|-----------|------|-------------|
| `publishGameEvent` | Mutation | Publish game event |
| `publishTransaction` | Mutation | Publish transaction |
| `queryEvents` | Query | Query historical events |
| `playerStats` | Query | Get player statistics |
| `gameStats` | Query | Get game statistics |
| `topGames` | Query | Get top games leaderboard |
| `gameEvents` | Subscription | Subscribe to game events |
| `transactions` | Subscription | Subscribe to transactions |
| `metrics` | Subscription | Subscribe to metrics |
| `alerts` | Subscription | Subscribe to alerts |

### Prometheus Metrics (Port 9090)

| Metric | Type | Labels |
|--------|------|--------|
| `datahub_events_published_total` | Counter | topic, event_type |
| `datahub_events_consumed_total` | Counter | topic, event_type |
| `datahub_events_failed_total` | Counter | topic, error_type |
| `datahub_event_processing_duration_seconds` | Histogram | topic, event_type |
| `datahub_kafka_publish_duration_seconds` | Histogram | topic |
| `datahub_active_connections` | Gauge | - |
| `datahub_consumer_lag` | Gauge | topic, partition |
| `datahub_datalake_writes_total` | Counter | event_type |

---

## Environment Variables

```env
# Application
NODE_ENV=production
API_PORT=8007
WS_PORT=3001
METRICS_PORT=9090
LOG_LEVEL=info

# Kafka
KAFKA_BROKERS=localhost:9092,localhost:9093,localhost:9094
KAFKA_CLIENT_ID=data-hub
KAFKA_GROUP_ID=data-hub-consumer-group
KAFKA_SSL_ENABLED=false

# Schema Registry
SCHEMA_REGISTRY_URL=http://localhost:8081

# Redis
REDIS_URL=redis://localhost:6379
REDIS_PASSWORD=

# MinIO / S3
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin123
MINIO_BUCKET=datahub-lake
MINIO_USE_SSL=false

# PostgreSQL (optional - for metadata)
DATABASE_URL=postgresql://datahub:password@localhost:5432/datahub

# Alerts
ALERT_WEBHOOK_URL=
SLACK_WEBHOOK_URL=

# Performance
EVENT_BATCH_SIZE=1000
BATCH_FLUSH_INTERVAL_MS=60000
WINDOW_CLEANUP_INTERVAL_MS=300000
MAX_WINDOW_AGE_MS=3600000
```

---

## Kafka Topics

| Topic | Partitions | Replication | Retention | Description |
|-------|------------|-------------|-----------|-------------|
| `game-events` | 12 | 3 | 7 days | Game round events |
| `transactions` | 12 | 3 | 7 days | Financial transactions |
| `player-sessions` | 6 | 3 | 7 days | Session lifecycle |
| `metrics` | 6 | 3 | 7 days | Computed metrics |
| `alerts` | 3 | 3 | 30 days | Alert notifications |
| `dead-letter-queue` | 3 | 3 | 30 days | Failed events |

---

## Testing Checklist

- [ ] Event publishing via REST API
- [ ] Event publishing via Kafka producer
- [ ] Event consumption and processing
- [ ] Tumbling window aggregation
- [ ] Sliding window aggregation
- [ ] Session window aggregation
- [ ] Real-time analytics (Redis)
- [ ] Data lake writes (Parquet)
- [ ] Historical query engine
- [ ] WebSocket subscription and broadcasting
- [ ] GraphQL queries and subscriptions
- [ ] Alert triggering and notifications
- [ ] Schema Registry encoding/decoding
- [ ] Consumer lag monitoring
- [ ] Graceful shutdown and recovery
- [ ] Multi-partition processing
- [ ] Backpressure handling

---

## Performance Targets

| Metric | Target |
|--------|--------|
| Event throughput | 10,000+ events/second |
| End-to-end latency | <10ms p99 |
| WebSocket broadcast | <5ms |
| Query response | <100ms (cached) |
| Data lake write | 1000 events/batch |
| Consumer lag | <1000 messages |
| Uptime | 99.9% |

---

## Success Criteria

1. **Throughput:** Sustain 8B events/month (3,100 events/second)
2. **Latency:** <10ms p99 end-to-end processing
3. **Reliability:** 99.9% uptime with automatic recovery
4. **Scalability:** Horizontal scaling with HPA
5. **Observability:** Full metrics, logging, and alerting
6. **Data Integrity:** Exactly-once semantics with idempotent processing
7. **Query Performance:** Sub-second historical queries
