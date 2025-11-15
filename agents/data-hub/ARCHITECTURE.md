# DataHub Architecture

## System Overview

DataHub is a distributed streaming platform designed to handle 8 billion events per month with real-time processing, analytics, and data lake capabilities.

## Components

### 1. Kafka Cluster

**Purpose**: Distributed event streaming backbone

**Configuration**:
- 3 broker cluster for high availability
- 12 partitions per topic for parallelism
- 3x replication factor
- Snappy compression
- 7-day retention in Kafka

**Topics**:
- `game-events`: Player game interactions
- `transactions`: Financial transactions
- `player-sessions`: Session lifecycle
- `metrics`: Aggregated metrics
- `dead-letter-queue`: Failed events

### 2. Schema Registry

**Purpose**: Schema management and evolution

**Features**:
- Avro schema format
- Schema versioning
- Compatibility checking
- Schema caching

**Schemas**:
- GameEvent
- TransactionEvent
- PlayerSessionEvent
- MetricEvent

### 3. Stream Processing

**Architecture**: Event Sourcing + CQRS

**Processors**:
```
GameEvent → StreamProcessor → [
  ├─ GGR Calculation
  ├─ Player Metrics
  ├─ Anomaly Detection
  └─ Window Aggregation
]
```

**Windows**:
- Tumbling: Fixed-size, non-overlapping
- Sliding: Overlapping windows
- Session: Dynamic based on activity

**Processing Guarantees**:
- Exactly-once semantics
- Transactional producers
- Idempotent consumers

### 4. Real-Time Analytics

**Storage**: Redis

**Data Structures**:
- Hashes: Player/game stats
- HyperLogLog: Unique player counts
- Sorted Sets: Leaderboards
- Time-series: Windowed metrics

**Metrics Tracked**:
- Player: bets, wagered, winnings
- Game: rounds, players, revenue
- Partner: events, transactions
- Windows: 5-min aggregates

### 5. API Layer

**REST API**:
- Event publishing
- Batch operations
- Synchronous responses

**WebSocket**:
- Real-time event streaming
- Topic subscriptions
- Player filtering
- Live updates

**GraphQL**:
- Event subscriptions
- Flexible queries
- Real-time data

### 6. Data Lake

**Storage**: MinIO (S3-compatible)

**Format**: Parquet

**Partitioning**:
```
bucket/
└── {event-type}/
    └── year={YYYY}/
        └── month={MM}/
            └── day={DD}/
                └── {timestamp}.parquet
```

**Batch Processing**:
- 1000 events per batch
- 60-second flush interval
- Async writes

**Benefits**:
- Columnar storage
- Compression (avg 10x)
- Schema evolution
- Query optimization

### 7. Monitoring

**Metrics Export**: Prometheus

**Key Metrics**:
- Events published/consumed
- Processing latency
- Error rates
- Queue depths
- Active connections

**Observability**:
- Structured logging (Winston)
- Distributed tracing ready
- Health checks

## Data Flow

### Ingestion Flow
```
Client → REST API → EventProducer → Schema Registry
  ↓
Kafka Cluster → Consumer Groups → Event Handlers
  ↓
[Stream Processor] + [Analytics] + [Data Lake]
```

### Consumption Flow
```
Kafka → EventConsumer → MessageHandler
  ↓
StreamProcessor → Metrics/Aggregations
  ↓
Redis (real-time) + Parquet (historical)
  ↓
API Layer → WebSocket/REST/GraphQL → Client
```

### Analytics Flow
```
Event → Redis Pipeline
  ├─ Player stats (HINCRBY)
  ├─ Game metrics (HINCRBY)
  ├─ Unique counts (PFADD)
  └─ Window metrics (HINCRBY + EXPIRE)
```

## Scalability

### Horizontal Scaling

**Kafka**:
- Add brokers to cluster
- Rebalance partitions
- Increase replication

**Consumers**:
- Add consumer instances
- Automatic partition assignment
- Load balancing

**API**:
- Stateless design
- Load balancer ready
- No session affinity

### Vertical Scaling

**Memory**:
- Redis for hot data
- Kafka page cache
- Consumer buffers

**CPU**:
- Parallel partition processing
- Async I/O
- Non-blocking operations

## Fault Tolerance

### High Availability

**Kafka**:
- 3x replication
- ISR (In-Sync Replicas)
- Leader election

**Services**:
- Health checks
- Graceful shutdown
- Connection pooling

### Error Handling

**Levels**:
1. Retry with backoff
2. Dead letter queue
3. Alerting
4. Manual intervention

**Recovery**:
- Offset management
- Replay capability
- State reconstruction

## Performance Optimization

### Batching
- Producer batching (500 events)
- Consumer batching (parallel partitions)
- Data lake batching (1000 events)

### Compression
- Kafka: Snappy
- Data Lake: Parquet columnar

### Caching
- Schema cache (in-memory)
- Redis (analytics)
- Connection pooling

### Partitioning
- Key-based routing
- Parallelism per partition
- Load distribution

## Security Considerations

**Authentication** (Production):
- SASL/SCRAM for Kafka
- API keys for REST
- JWT for WebSocket

**Authorization**:
- ACLs for topics
- Role-based API access

**Encryption**:
- TLS in transit
- Encryption at rest (S3)

**Validation**:
- Schema validation
- Input sanitization
- Rate limiting

## Future Enhancements

1. **Query Engine**: Presto/Trino for data lake
2. **ML Pipeline**: Real-time predictions
3. **CDC**: Database change capture
4. **Multi-region**: Geographic distribution
5. **Kubernetes**: Container orchestration
6. **Service Mesh**: Istio integration
