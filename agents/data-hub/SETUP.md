# DataHub Setup Guide

## System Requirements

### Hardware
- CPU: 4+ cores recommended
- RAM: 16GB minimum, 32GB recommended
- Disk: 100GB+ available space
- Network: 1Gbps+ for production

### Software
- Docker 20.10+
- Docker Compose 2.0+
- Node.js 18.x or 20.x
- npm 9.x+

## Installation Steps

### 1. Environment Setup

Create `.env` file:
```bash
cp .env.example .env
```

Edit `.env` for your environment:
```bash
# Production example
NODE_ENV=production
KAFKA_BROKERS=kafka-1.internal:9092,kafka-2.internal:9092,kafka-3.internal:9092
REDIS_URL=redis://redis-cluster.internal:6379
```

### 2. Start Infrastructure

```bash
npm run kafka:up
```

Verify all services are running:
```bash
docker-compose ps
```

Expected output:
```
NAME                      STATUS
datahub-kafka-1          Up
datahub-kafka-2          Up
datahub-kafka-3          Up
datahub-kafka-ui         Up
datahub-minio            Up
datahub-postgres         Up
datahub-redis            Up
datahub-schema-registry  Up
datahub-zookeeper        Up
```

### 3. Verify Services

**Kafka UI**: http://localhost:8080
- Check all 3 brokers are online
- Verify connection to Schema Registry

**MinIO Console**: http://localhost:9001
- Login: minioadmin / minioadmin123
- Verify bucket creation

**Schema Registry**: http://localhost:8081
```bash
curl http://localhost:8081/subjects
# Should return: []
```

### 4. Create Topics

```bash
npm run build
node dist/scripts/create-topics.js
```

Verify in Kafka UI:
- game-events (12 partitions, RF=3)
- transactions (12 partitions, RF=3)
- player-sessions (6 partitions, RF=3)
- metrics (6 partitions, RF=3)
- dead-letter-queue (3 partitions, RF=3)

### 5. Register Schemas

```bash
npm run schema:register
```

Expected output:
```
✓ Registered game-events-value: ID 1
✓ Registered transactions-value: ID 2
✓ Registered player-sessions-value: ID 3
✓ Registered metrics-value: ID 4
```

Verify:
```bash
curl http://localhost:8081/subjects
```

### 6. Start Application

Development:
```bash
npm run dev
```

Production:
```bash
npm run build
npm start
```

### 7. Verify Application

**Health Check**:
```bash
curl http://localhost:3000/health
# {"status":"healthy","timestamp":...}

curl http://localhost:9090/health
# {"status":"healthy","timestamp":...}
```

**Send Test Event**:
```bash
curl -X POST http://localhost:3000/api/events/game \
  -H "Content-Type: application/json" \
  -d '{
    "eventType": "BET_PLACED",
    "playerId": "test-player",
    "sessionId": "test-session",
    "gameId": "test-game",
    "partnerId": "test-partner",
    "currency": "USD",
    "betAmount": 100,
    "balance": 1000,
    "metadata": {}
  }'
```

Check Kafka UI for the event in `game-events` topic.

## Troubleshooting

### Kafka Connection Issues

**Problem**: "Connection timeout to broker"

**Solution**:
```bash
# Check broker logs
docker logs datahub-kafka-1

# Verify network
docker network inspect data-hub_default

# Restart brokers
docker-compose restart kafka-1 kafka-2 kafka-3
```

### Schema Registry Issues

**Problem**: "Failed to register schema"

**Solution**:
```bash
# Check Schema Registry logs
docker logs datahub-schema-registry

# Verify connectivity
curl http://localhost:8081/config

# Check Kafka topics
docker exec datahub-kafka-1 kafka-topics --list --bootstrap-server localhost:9092 | grep _schemas
```

### Memory Issues

**Problem**: "JavaScript heap out of memory"

**Solution**:
```bash
# Increase Node.js memory
export NODE_OPTIONS="--max-old-space-size=4096"
npm start
```

### Topic Creation Fails

**Problem**: Replication factor error

**Solution**:
```bash
# Reduce replication factor for single-broker dev setup
# Edit src/scripts/create-topics.ts
# Change replicationFactor: 3 → replicationFactor: 1
```

### Data Lake Issues

**Problem**: MinIO connection refused

**Solution**:
```bash
# Check MinIO status
docker logs datahub-minio

# Verify bucket
docker exec datahub-minio mc ls local/

# Recreate bucket
docker exec datahub-minio mc mb local/datahub-lake
```

## Development Tips

### Quick Reset

```bash
# Stop all services
npm run kafka:down

# Remove volumes (⚠️ deletes all data)
docker-compose down -v

# Fresh start
npm run kafka:up
node dist/scripts/create-topics.js
npm run schema:register
```

### Inspect Kafka Messages

```bash
# View messages in topic
docker exec datahub-kafka-1 kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic game-events \
  --from-beginning \
  --max-messages 10
```

### Check Consumer Lag

```bash
docker exec datahub-kafka-1 kafka-consumer-groups \
  --bootstrap-server localhost:9092 \
  --describe \
  --group datahub-consumer-group
```

### Monitor Redis

```bash
# Connect to Redis
docker exec -it datahub-redis redis-cli

# Check keys
KEYS *

# View player stats
HGETALL player:test-player:stats

# Monitor commands
MONITOR
```

### View Parquet Files

```bash
# List files in MinIO
docker exec datahub-minio mc ls local/datahub-lake/game-events/ --recursive

# Download file
docker exec datahub-minio mc cp \
  local/datahub-lake/game-events/year=2024/month=01/day=15/1705334400000.parquet \
  /tmp/
```

## Production Deployment

### Pre-deployment Checklist

- [ ] External Kafka cluster configured
- [ ] Redis cluster with persistence
- [ ] S3 or MinIO cluster setup
- [ ] SSL/TLS certificates installed
- [ ] Monitoring stack (Prometheus + Grafana)
- [ ] Log aggregation (ELK/Loki)
- [ ] Backup strategy defined
- [ ] Disaster recovery plan
- [ ] Security audit completed
- [ ] Load testing performed

### Environment Variables (Production)

```bash
NODE_ENV=production
LOG_LEVEL=warn

# Kafka
KAFKA_BROKERS=kafka-prod-1:9092,kafka-prod-2:9092,kafka-prod-3:9092
KAFKA_CLIENT_ID=datahub-prod
KAFKA_GROUP_ID=datahub-prod-consumers

# Redis Cluster
REDIS_URL=redis://redis-cluster:6379

# PostgreSQL
POSTGRES_HOST=postgres-prod.internal
POSTGRES_PASSWORD=<strong-password>

# MinIO/S3
MINIO_ENDPOINT=s3.amazonaws.com
MINIO_ACCESS_KEY=<access-key>
MINIO_SECRET_KEY=<secret-key>
MINIO_BUCKET=datahub-prod-lake
MINIO_USE_SSL=true

# Ports
API_PORT=3000
WS_PORT=3001
GRPC_PORT=50051
METRICS_PORT=9090
```

### Kubernetes Deployment

See `k8s/` directory for:
- Deployments
- Services
- ConfigMaps
- Secrets
- HPA (Horizontal Pod Autoscaler)

### Monitoring Setup

**Prometheus**:
```yaml
scrape_configs:
  - job_name: 'datahub'
    static_configs:
      - targets: ['datahub:9090']
```

**Grafana Dashboards**:
- DataHub Overview
- Kafka Metrics
- Stream Processing
- Data Lake Stats

## Support

For issues:
1. Check logs: `docker-compose logs -f`
2. Review Kafka UI: http://localhost:8080
3. Check metrics: http://localhost:9090/metrics
4. Contact platform team
