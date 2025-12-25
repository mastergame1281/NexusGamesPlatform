# DATA HUB

## Purpose

Real-time data streaming and analytics platform processing 8 billion events per month, providing Kafka-based event ingestion, stream processing, data lake storage, real-time analytics, WebSocket subscriptions, and REST/GraphQL query APIs for the NexusGames platform.

## Architecture

- **Runtime**: Node.js (TypeScript)
- **Port**: Configurable (REST API, WebSocket, Metrics)
- **Event Streaming**: Kafka (KafkaJS)
- **Schema Registry**: Confluent Schema Registry
- **Storage**:
  - Hot data: Redis
  - Cold data: MinIO (S3-compatible) with Parquet format
- **Real-Time Processing**: In-memory stream processor
- **APIs**: REST, GraphQL, WebSocket
- **Monitoring**: Prometheus metrics

## Key Features

### Event Streaming
- Kafka consumer for platform events
- Multi-topic consumption
- Schema validation (Avro)
- Event deserialization
- Consumer group management
- Offset management
- Dead letter queue for failed events

### Stream Processing
- Real-time event processing
- Windowed aggregations (tumbling, sliding, session)
- Stateful processing
- Complex event processing (CEP)
- Event correlation
- Stream joins
- Pattern detection

### Real-Time Analytics
- Player activity tracking
- Game performance metrics
- Transaction monitoring
- Bonus conversion analytics
- Payment success rates
- Real-time KPIs
- Anomaly detection

### Data Lake Storage
- Batch writing to MinIO/S3
- Parquet file format
- Partitioning by date/tenant
- Compression (Snappy)
- Schema evolution support
- Data retention policies

### Query APIs

#### REST API
- Query historical data
- Aggregated metrics
- Time-series data
- Player analytics
- Game statistics

#### GraphQL API
- Flexible querying
- Real-time subscriptions
- Nested data fetching
- Custom aggregations

#### WebSocket Server
- Real-time data streaming to clients
- Player activity streams
- Game event streams
- Transaction streams
- Custom event subscriptions

### Analytics Engine
- Metrics calculation
- KPI tracking
- Trend analysis
- Cohort analysis
- Funnel tracking
- Retention analysis

### Monitoring & Metrics
- Prometheus metrics export
- Event processing metrics
- Throughput tracking
- Latency monitoring
- Error rate tracking
- Consumer lag monitoring

## Consumed Kafka Topics

### Game Events
- `game.round.started`
- `game.round.completed`
- `game.session.started`
- `game.session.ended`
- `game.transaction.bet`
- `game.transaction.win`

### Player Events
- `gammatrix.player.registered`
- `gammatrix.player.verified`
- `gammatrix.wallet.credited`
- `gammatrix.wallet.debited`

### Bonus Events
- `bonus.bonus.claimed`
- `bonus.bonus.completed`
- `bonus.wagering.completed`
- `bonus.loyalty.tier_upgraded`

### Payment Events
- `money.deposit.completed`
- `money.withdrawal.approved`
- `money.transaction.created`

### Partner Events
- `partner.click.tracked`
- `partner.conversion.tracked`
- `partner.commission.calculated`

## Environment Variables

### Core Configuration
```bash
# Server
PORT=3009
REST_API_PORT=3010
WEBSOCKET_PORT=3011
METRICS_PORT=9090
NODE_ENV=production

# Kafka
KAFKA_BROKER=kafka:9092
KAFKA_CLIENT_ID=data-hub
KAFKA_CONSUMER_GROUP=data-hub-consumer
KAFKA_TOPICS=game.events,transactions,player.events

# Schema Registry
SCHEMA_REGISTRY_URL=http://schema-registry:8081

# Redis (Hot Data)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=<redis_password>

# MinIO/S3 (Data Lake)
MINIO_ENDPOINT=minio:9000
MINIO_ACCESS_KEY=<access_key>
MINIO_SECRET_KEY=<secret_key>
MINIO_BUCKET=data-lake
MINIO_USE_SSL=false

# PostgreSQL (Metadata)
DATABASE_URL=postgresql://user:pass@localhost:5432/data_hub

# Processing
BATCH_SIZE=1000
BATCH_INTERVAL_MS=60000
WINDOW_SIZE_MS=300000
WINDOW_CLEANUP_INTERVAL_MS=300000

# Monitoring
ENABLE_METRICS=true
LOG_LEVEL=info
```

## Dependencies

### Internal Services
- **All Platform Services**: Event producers
- **API Gateway**: Query routing

### External Services
- **Kafka**: Event streaming
- **Schema Registry**: Schema management
- **Redis**: Hot data storage
- **MinIO/S3**: Cold data storage (data lake)
- **PostgreSQL**: Metadata and query results (optional)

## Data Flow

```
Platform Services → Kafka Topics
                      ↓
               Data Hub Consumer
                      ↓
           Event Deserialization
                      ↓
         Stream Processing Engine
                      ↓
      ┌───────────────┴───────────────┐
      ↓                               ↓
Real-Time Analytics              Data Lake
  (Redis/Memory)              (MinIO/S3 Parquet)
      ↓                               ↓
REST/GraphQL/WebSocket APIs     Historical Queries
```

## Stream Processing Windows

### Tumbling Window
```
Fixed-size, non-overlapping windows
Example: 5-minute windows for aggregation
Window 1: 00:00 - 00:05
Window 2: 00:05 - 00:10
```

### Sliding Window
```
Overlapping windows
Example: 5-minute window, 1-minute slide
Window 1: 00:00 - 00:05
Window 2: 00:01 - 00:06
Window 3: 00:02 - 00:07
```

### Session Window
```
Dynamic windows based on inactivity gaps
Example: Player session (gap = 30 minutes)
Session ends after 30 min of inactivity
```

## Real-Time Analytics Examples

### Player Activity Metrics (5-min window)
```typescript
{
  playerId: 'player-123',
  window: { start: '2025-01-15T10:00:00Z', end: '2025-01-15T10:05:00Z' },
  metrics: {
    totalBets: 45,
    totalWagered: 450.00,
    totalWins: 380.00,
    netPosition: -70.00,
    gamesPlayed: 12,
    uniqueGames: 3
  }
}
```

### Game Performance Metrics
```typescript
{
  gameId: 'game-456',
  window: { start: '2025-01-15T10:00:00Z', end: '2025-01-15T10:05:00Z' },
  metrics: {
    totalRounds: 1523,
    uniquePlayers: 234,
    totalWagered: 15230.00,
    totalWins: 14507.00,
    rtp: 95.25,
    avgBetSize: 10.00,
    avgRoundDuration: 8.5
  }
}
```

### Transaction Monitoring
```typescript
{
  tenantId: 'tenant-789',
  window: { start: '2025-01-15T10:00:00Z', end: '2025-01-15T10:05:00Z' },
  deposits: {
    count: 45,
    totalAmount: 4500.00,
    successRate: 0.95
  },
  withdrawals: {
    count: 23,
    totalAmount: 3200.00,
    avgApprovalTime: 180
  }
}
```

## REST API Endpoints

### Analytics
- `GET /api/analytics/player/:playerId` - Player analytics
- `GET /api/analytics/game/:gameId` - Game analytics
- `GET /api/analytics/tenant/:tenantId` - Tenant-wide metrics
- `GET /api/analytics/real-time` - Current real-time metrics

### Queries
- `POST /api/query/events` - Query events with filters
- `POST /api/query/aggregations` - Custom aggregations
- `GET /api/query/time-series` - Time-series data

### Data Export
- `POST /api/export/csv` - Export data as CSV
- `POST /api/export/parquet` - Export as Parquet
- `GET /api/export/:jobId/status` - Export job status
- `GET /api/export/:jobId/download` - Download export

### Health & Metrics
- `GET /health` - Health check
- `GET /metrics` - Prometheus metrics

## GraphQL Schema

```graphql
type Query {
  playerAnalytics(playerId: ID!, from: DateTime!, to: DateTime!): PlayerAnalytics
  gamePerformance(gameId: ID!, from: DateTime!, to: DateTime!): GamePerformance
  transactionMetrics(tenantId: ID!, from: DateTime!, to: DateTime!): TransactionMetrics
  events(filter: EventFilter!, limit: Int, offset: Int): [Event]
}

type Subscription {
  playerActivity(playerId: ID!): PlayerActivity
  gameEvents(gameId: ID!): GameEvent
  transactions(tenantId: ID!): Transaction
}

type PlayerAnalytics {
  playerId: ID!
  totalBets: Int!
  totalWagered: Float!
  totalWins: Float!
  netPosition: Float!
  gamesPlayed: Int!
  avgBetSize: Float!
  sessionCount: Int!
  totalPlayTime: Int!
}
```

## WebSocket Subscriptions

### Subscribe to Player Activity
```javascript
const ws = new WebSocket('ws://data-hub:3011');
ws.send(JSON.stringify({
  action: 'subscribe',
  channel: 'player.activity',
  playerId: 'player-123'
}));

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log('Player activity:', data);
};
```

### Subscribe to Game Events
```javascript
ws.send(JSON.stringify({
  action: 'subscribe',
  channel: 'game.events',
  gameId: 'game-456'
}));
```

### Subscribe to Transactions
```javascript
ws.send(JSON.stringify({
  action: 'subscribe',
  channel: 'transactions',
  tenantId: 'tenant-789'
}));
```

## Data Lake Structure

### File Organization
```
s3://data-lake/
  game-events/
    year=2025/
      month=01/
        day=15/
          tenant=tenant-123/
            events_20250115_1000.parquet
            events_20250115_1100.parquet
  transactions/
    year=2025/
      month=01/
        day=15/
          tenant=tenant-123/
            transactions_20250115.parquet
```

### Parquet Schema
```
message GameEvent {
  required binary eventId (UTF8);
  required int64 timestamp;
  required binary tenantId (UTF8);
  required binary playerId (UTF8);
  required binary gameId (UTF8);
  required binary eventType (UTF8);
  optional group payload {
    optional double amount;
    optional binary currency (UTF8);
    // ... additional fields
  }
}
```

## Event Processing Pipeline

### Game Event Processing
```typescript
1. Consume from Kafka
2. Validate schema
3. Deserialize (Avro → JSON)
4. Enrich with metadata
5. Update real-time metrics (Redis)
6. Add to batch buffer
7. Flush to data lake when batch full or timeout
8. Publish to WebSocket subscribers
9. Commit Kafka offset
```

### Error Handling
```typescript
Try {
  Process event
} Catch (ValidationError) {
  Log to dead letter queue
  Continue processing
} Catch (FatalError) {
  Stop consumer
  Alert ops team
}
```

## Batch Processing

### Daily Aggregation Job
```
Triggered: Daily at 02:00 UTC
1. Read previous day's Parquet files
2. Aggregate metrics by player/game/tenant
3. Write aggregated results to database
4. Generate daily reports
5. Archive raw files to glacier storage (optional)
```

### Retention Policy
```
Hot data (Redis): 24 hours
Warm data (MinIO): 90 days
Cold data (Archive): 7 years (compliance)
```

## Monitoring Metrics

### Kafka Consumer Metrics
- `kafka_consumer_lag` - Consumer lag per topic
- `kafka_messages_consumed_total` - Total messages consumed
- `kafka_errors_total` - Consumer errors

### Processing Metrics
- `events_consumed_total` - Events consumed by type
- `events_failed_total` - Failed events
- `event_processing_duration_seconds` - Processing latency
- `batch_size` - Current batch size
- `batch_flush_duration_seconds` - Flush time

### Data Lake Metrics
- `datalake_writes_total` - Total writes
- `datalake_write_duration_seconds` - Write latency
- `datalake_file_size_bytes` - File sizes

### WebSocket Metrics
- `websocket_connections_active` - Active connections
- `websocket_messages_sent_total` - Messages sent
- `websocket_errors_total` - WebSocket errors

## Query Performance Optimization

### Indexing
- Time-based partitioning
- Player ID indexing
- Game ID indexing
- Tenant ID indexing

### Caching
- Redis cache for hot queries
- TTL-based invalidation
- Cache warming on startup

### Query Optimization
- Predicate pushdown (Parquet)
- Column pruning
- Parallel query execution
- Query result pagination

## Security

### Authentication
- JWT-based for REST/GraphQL
- Token-based for WebSocket
- Internal API key for service-to-service

### Data Access Control
- Tenant isolation enforced
- Row-level security
- Column-level encryption for PII
- Audit logging for data access

### Data Privacy
- GDPR compliance
- Data anonymization options
- PII masking in logs
- Right to deletion support

## Common Operations

### Query Player Analytics
```bash
curl -X GET "http://data-hub:3010/api/analytics/player/player-123?from=2025-01-01&to=2025-01-15" \
  -H "Authorization: Bearer <token>"
```

### Subscribe to Real-Time Events (WebSocket)
```javascript
const ws = new WebSocket('ws://data-hub:3011');
ws.send(JSON.stringify({
  action: 'subscribe',
  channel: 'player.activity',
  playerId: 'player-123',
  token: '<jwt_token>'
}));
```

### Export Data
```bash
curl -X POST http://data-hub:3010/api/export/csv \
  -H "Authorization: Bearer <token>" \
  -d '{
    "query": {
      "from": "2025-01-01",
      "to": "2025-01-15",
      "eventTypes": ["game.round.completed"]
    }
  }'
```

## Error Handling

Common errors:
- `400`: Invalid query parameters
- `401`: Authentication failure
- `403`: Insufficient permissions (tenant access)
- `404`: Data not found
- `429`: Rate limit exceeded
- `500`: Processing error
- `503`: Kafka unavailable

## Deployment Notes

### Kafka Dependency
- Data Hub requires Kafka to be running
- Graceful degradation if Kafka unavailable
- Reconnection logic with exponential backoff

### Scaling
- Horizontally scalable (consumer group)
- Each instance processes partition subset
- Coordinate via Kafka consumer group
- WebSocket connections distributed

### High Availability
- Multiple consumer instances
- Redis cluster for hot data
- MinIO/S3 replication for data lake
- Kafka topic replication

### Data Recovery
- Kafka offset management allows replay
- Reprocess from specific offset if needed
- Data lake immutable for audit trail

## Future Enhancements

- Real-time OLAP with ClickHouse
- Machine learning pipeline integration
- Predictive analytics
- Automated anomaly detection
- Data quality monitoring
- Streaming SQL queries
- Time-series database integration (InfluxDB)
- Data lineage tracking
- Advanced data visualization
- Custom dashboard builder
