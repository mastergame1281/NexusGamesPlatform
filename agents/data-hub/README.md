# DataHub - Real-Time Data Streaming Platform

High-performance data streaming platform built to process **8 billion events monthly** with real-time analytics, event sourcing, and data lake capabilities.

## Architecture

- **Kafka Cluster**: 3-node cluster with Schema Registry
- **Stream Processing**: Real-time event processing with CQRS
- **Analytics**: Redis-based real-time analytics
- **Data Lake**: MinIO/S3 with Parquet format
- **APIs**: REST, WebSocket, GraphQL subscriptions

## Features

### Streaming Infrastructure
- Multi-broker Kafka cluster (3 nodes)
- Schema Registry with Avro schemas
- Topic management with partitioning strategies
- Consumer groups with exactly-once semantics

### Event Processing
- Event sourcing architecture
- CQRS implementation
- Stateful stream processing
- Window aggregations (Tumbling, Sliding, Session)
- Dead letter queue handling

### Data Pipeline
- ETL pipelines
- Real-time data transformation
- Data enrichment and validation
- Error handling and retry logic

### Real-Time Analytics
- Stream analytics with Redis
- Live dashboards
- Metric aggregation
- Anomaly detection
- Predictive analytics

### API Access
- REST API for event publishing
- WebSocket streaming
- GraphQL subscriptions
- gRPC support (planned)

### Data Lake
- S3/MinIO storage
- Parquet file format
- Partitioned by date (year/month/day)
- Query engine integration ready

## Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 18+
- 16GB RAM recommended

### Setup

1. **Clone and install**
```bash
cd agents/data-hub
npm install
```

2. **Configure environment**
```bash
cp .env.example .env
# Edit .env with your settings
```

3. **Start infrastructure**
```bash
npm run kafka:up
```

Wait for all services to be healthy (check http://localhost:8080 for Kafka UI)

4. **Create topics**
```bash
npm run build
node dist/scripts/create-topics.js
```

5. **Register schemas**
```bash
npm run schema:register
```

6. **Start application**
```bash
npm run dev
```

## Services

| Service | Port | Description |
|---------|------|-------------|
| Kafka Broker 1 | 19092 | Kafka broker |
| Kafka Broker 2 | 19093 | Kafka broker |
| Kafka Broker 3 | 19094 | Kafka broker |
| Schema Registry | 8081 | Avro schema registry |
| Kafka UI | 8080 | Web UI for Kafka |
| REST API | 3000 | HTTP API |
| WebSocket | 3001 | Real-time streaming |
| Metrics | 9090 | Prometheus metrics |
| Redis | 6379 | Analytics cache |
| PostgreSQL | 5432 | Metadata storage |
| MinIO | 9000 | S3-compatible storage |
| MinIO Console | 9001 | MinIO web UI |

## Usage Examples

### Publishing Events (REST API)

**Game Event**
```bash
curl -X POST http://localhost:3000/api/events/game \
  -H "Content-Type: application/json" \
  -d '{
    "eventType": "BET_PLACED",
    "playerId": "player-123",
    "sessionId": "session-456",
    "gameId": "game-789",
    "partnerId": "partner-1",
    "currency": "USD",
    "betAmount": 1000,
    "balance": 50000,
    "metadata": {}
  }'
```

**Transaction Event**
```bash
curl -X POST http://localhost:3000/api/events/transaction \
  -H "Content-Type: application/json" \
  -d '{
    "transactionId": "txn-123",
    "transactionType": "BET",
    "playerId": "player-123",
    "partnerId": "partner-1",
    "currency": "USD",
    "amount": 1000,
    "balanceBefore": 51000,
    "balanceAfter": 50000,
    "status": "COMPLETED",
    "metadata": {}
  }'
```

### WebSocket Streaming

```javascript
const ws = new WebSocket('ws://localhost:3001');

ws.on('open', () => {
  // Subscribe to topics
  ws.send(JSON.stringify({
    type: 'subscribe',
    topics: ['game-events', 'transactions']
  }));

  // Filter by player
  ws.send(JSON.stringify({
    type: 'filter',
    playerId: 'player-123'
  }));
});

ws.on('message', (data) => {
  const event = JSON.parse(data);
  console.log('Event:', event);
});
```

### GraphQL Subscriptions

```graphql
subscription {
  gameEvents(playerId: "player-123") {
    eventId
    eventType
    timestamp
    betAmount
    winAmount
    balance
  }
}
```

## Event Schemas

### Game Event
```typescript
{
  eventId: string;
  eventType: "BET_PLACED" | "BET_SETTLED" | "SPIN_COMPLETED" | ...;
  timestamp: number;
  playerId: string;
  sessionId: string;
  gameId: string;
  partnerId: string;
  currency: string;
  betAmount?: number;
  winAmount?: number;
  balance: number;
  metadata: Record<string, string>;
}
```

### Transaction Event
```typescript
{
  transactionId: string;
  transactionType: "DEPOSIT" | "WITHDRAWAL" | "BET" | "WIN" | ...;
  timestamp: number;
  playerId: string;
  partnerId: string;
  currency: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  status: "PENDING" | "COMPLETED" | "FAILED" | "REVERSED";
}
```

## Performance

- **Throughput**: 10K+ events/second per broker
- **Latency**: <10ms p99 for event processing
- **Retention**: 7 days in Kafka, indefinite in data lake
- **Partitions**: 12 per topic for parallelism
- **Replication**: 3x for high availability

## Monitoring

Access metrics at `http://localhost:9090/metrics`

Key metrics:
- `datahub_events_published_total` - Events published count
- `datahub_events_consumed_total` - Events consumed count
- `datahub_event_processing_duration_seconds` - Processing latency
- `datahub_active_connections` - WebSocket connections

## Data Lake

Events are automatically batched and stored in MinIO as Parquet files:

```
datahub-lake/
├── game-events/
│   └── year=2024/
│       └── month=01/
│           └── day=15/
│               └── 1705334400000.parquet
└── transactions/
    └── year=2024/
        └── month=01/
            └── day=15/
                └── 1705334400000.parquet
```

Access MinIO console at `http://localhost:9001` (minioadmin / minioadmin123)

## Development

```bash
# Install dependencies
npm install

# Run in dev mode
npm run dev

# Build
npm run build

# Run tests
npm test

# Lint
npm run lint
```

## Production Deployment

1. Configure external Kafka cluster
2. Set up Redis cluster
3. Configure S3 or MinIO cluster
4. Enable SSL/TLS
5. Set up monitoring (Prometheus + Grafana)
6. Configure backup strategy
7. Set appropriate retention policies

## Roadmap

**Week 1** ✅
- Kafka infrastructure
- Schema registry
- Event definitions

**Week 2** ✅
- Stream processing pipelines
- Data transformations
- API development

**Week 3** ✅
- Real-time analytics
- Dashboard creation
- Alerting system

**Week 4** (In Progress)
- Data lake optimization
- Query engine (Presto/Trino)
- Comprehensive documentation

## License

Proprietary - NexusGames Platform
