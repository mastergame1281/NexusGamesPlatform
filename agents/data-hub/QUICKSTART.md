# DataHub Quick Start - Manual Completion

## Current Status

✅ Dependencies installed
✅ TypeScript compiled
✅ Docker Desktop running
⏳ `docker-compose up -d` is downloading images in background

## Next Steps

### Step 1: Wait for Docker Images

Monitor the download progress:

```bash
# Check if docker-compose process is still running
docker-compose ps

# Watch logs (optional)
docker-compose logs -f
```

**Expected output when ready:**
```
NAME                      STATUS
datahub-kafka-1          Up (healthy)
datahub-kafka-2          Up (healthy)
datahub-kafka-3          Up (healthy)
datahub-zookeeper        Up (healthy)
datahub-schema-registry  Up (healthy)
datahub-redis            Up
datahub-postgres         Up (healthy)
datahub-minio            Up
datahub-kafka-ui         Up
```

All 9 containers should show "Up" status. Wait for all to be healthy (~30-60 seconds after starting).

---

### Step 2: Verify All Services

```bash
cd I:\AgenticDev\nexusgames\agents\data-hub

# Check all containers
docker ps | findstr datahub

# Should see 9 containers running
```

**Quick health checks:**

```bash
# Kafka UI (should open in browser)
start http://localhost:8080

# Schema Registry
curl http://localhost:8081

# MinIO Console
start http://localhost:9001
```

---

### Step 3: Create Kafka Topics

```bash
cd I:\AgenticDev\nexusgames\agents\data-hub

node dist/scripts/create-topics.js
```

**Expected output:**
```
Created topics: game-events, transactions, player-sessions, metrics, dead-letter-queue
Kafka admin connected
```

**Verify in Kafka UI:**
- Go to http://localhost:8080
- Click "Topics"
- Should see 5 topics created

---

### Step 4: Register Avro Schemas

```bash
npm run schema:register
```

**Expected output:**
```
Registering schemas...
✓ Registered game-events-value: ID 1
✓ Registered transactions-value: ID 2
✓ Registered player-sessions-value: ID 3
✓ Registered metrics-value: ID 4
All schemas registered successfully
```

**Verify:**
```bash
curl http://localhost:8081/subjects
```

Should return: `["game-events-value","transactions-value","player-sessions-value","metrics-value"]`

---

### Step 5: Start DataHub Application

```bash
npm run dev
```

**Expected output:**
```
Kafka producer connected
Kafka consumer connected: datahub-consumer-group
Event handlers registered
REST API listening on port 3000
WebSocket server listening on port 3001
Metrics server listening on port 9090
DataHub application started successfully
```

**Verify application is running:**

```bash
# Health check
curl http://localhost:3000/health

# Response: {"status":"healthy","timestamp":...}

# Metrics
curl http://localhost:9090/health
```

---

## Step 6: Test the System

### Send a test event:

```bash
curl -X POST http://localhost:3000/api/events/game ^
  -H "Content-Type: application/json" ^
  -d "{\"eventType\":\"BET_PLACED\",\"playerId\":\"player-123\",\"sessionId\":\"session-456\",\"gameId\":\"slots-mega\",\"partnerId\":\"partner-1\",\"currency\":\"USD\",\"betAmount\":1000,\"balance\":50000,\"metadata\":{}}"
```

**Expected response:**
```json
{"success":true}
```

### Check Kafka UI:

1. Go to http://localhost:8080
2. Click "Topics" → "game-events"
3. Click "Messages"
4. You should see your test event!

### View metrics:

```bash
curl http://localhost:9090/metrics | findstr datahub
```

Should show various metrics like:
- `datahub_events_published_total`
- `datahub_events_consumed_total`
- `datahub_event_processing_duration_seconds`

---

## Troubleshooting

### Docker containers not starting

```bash
# Check logs for specific service
docker logs datahub-kafka-1

# Restart all services
docker-compose restart

# Nuclear option - restart from scratch
docker-compose down -v
docker-compose up -d
```

### Topic creation fails

```bash
# Check if Kafka brokers are ready
docker logs datahub-kafka-1 | findstr "started"

# Wait 30 seconds after containers start, then retry
timeout /t 30 /nobreak
node dist/scripts/create-topics.js
```

### Schema registration fails

```bash
# Check Schema Registry
curl http://localhost:8081

# Check Schema Registry logs
docker logs datahub-schema-registry

# Retry registration
npm run schema:register
```

### Application won't start

```bash
# Check if all services are accessible
curl http://localhost:8081  # Schema Registry
curl http://localhost:6379  # Redis (will show error, but connection works)

# Check environment variables
cat .env

# Copy from example if needed
copy .env.example .env
```

---

## Access Points

Once everything is running:

| Service | URL | Credentials |
|---------|-----|-------------|
| **Kafka UI** | http://localhost:8080 | None |
| **REST API** | http://localhost:3000 | None |
| **WebSocket** | ws://localhost:3001 | None |
| **Metrics** | http://localhost:9090/metrics | None |
| **MinIO Console** | http://localhost:9001 | minioadmin / minioadmin123 |
| **Schema Registry** | http://localhost:8081 | None |

---

## What's Next?

### Try the examples:

```bash
# REST client example
tsx examples/rest-client.ts

# WebSocket streaming
tsx examples/websocket-client.ts

# Load testing
tsx examples/load-test.ts
```

### Explore the platform:

1. **Kafka UI** - View topics, messages, consumer groups
2. **MinIO** - Browse data lake files
3. **Metrics** - Monitor system performance

### Build your integration:

Check `examples/` directory for client examples in TypeScript.

---

## Need Help?

- **README.md** - Full documentation
- **ARCHITECTURE.md** - System design
- **SETUP.md** - Detailed setup guide
- **Logs**: `docker-compose logs -f`

Happy streaming! 🚀
