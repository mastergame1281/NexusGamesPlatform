# NexusGames Microservices - Deployment Status

**Date**: 2025-11-18
**Status**: ✅ **ALL SERVICES OPERATIONAL WITH KONG GATEWAY**

## Success Summary

All 5 NexusGames microservices + Kong API Gateway are now fully deployed and operational in Minikube!

### Service Status Overview

| Service | Status | Age | Restarts | Port | Health |
|---------|--------|-----|----------|------|--------|
| **kong-gateway** | ✅ Running | 2h | 0 | 8000/8001 | Healthy |
| **gammatrix-core** | ✅ Running | 11h | 2 | 8001 | Healthy |
| **money-matrix** | ✅ Running | 10h | 1 | 8002 | Healthy |
| **partner-matrix** | ✅ Running | 23m | 0 | 8003 | Healthy |
| **casino-engine** | ✅ Running | 30m | 0 | 3001 | Healthy |
| **data-hub** | ✅ Running | 15m | 0 | 8007 | Healthy |

---

## 0. Kong API Gateway

**Status**: ✅ **OPERATIONAL** (Stable - 2h runtime)

### What Was Deployed
- **Version**: Kong Gateway 3.4 (OSS)
- **Database**: PostgreSQL backend for configuration
- **Namespace**: gateway
- **Deployment**: Kubernetes with NodePort services

### What Was Fixed
- **Resource Limits**: Increased memory from 1Gi to 2Gi to prevent OOM kills
- **Health Probes**: Extended initialDelaySeconds to 90s (readiness) and 120s (liveness)
- **Routes Configured**:
  - `/casino/*` → `casino-engine.applications.svc.cluster.local:3001`

### What's Working
- Admin API responding on port 8001
- Proxy API responding on port 8000
- PostgreSQL connection pool healthy
- Casino routes configured and operational
- All health checks passing

### Access
```bash
# Via Minikube service
minikube service kong-gateway -n gateway --url
# Returns: http://127.0.0.1:58773 (proxy) and http://127.0.0.1:58774 (admin)

# Test casino routes
curl http://127.0.0.1:58773/casino/games/featured
curl http://127.0.0.1:58773/casino/games/popular
curl http://127.0.0.1:58773/casino/games/new

# Admin API
curl http://127.0.0.1:58774/services
curl http://127.0.0.1:58774/routes
```

### Kong Configuration
```yaml
Resources:
  requests: { memory: "1Gi", cpu: "250m" }
  limits: { memory: "2Gi", cpu: "1500m" }

Environment:
  KONG_DATABASE: postgres
  KONG_PG_HOST: postgres.data.svc.cluster.local
  KONG_PG_DATABASE: kong
  KONG_PROXY_LISTEN: 0.0.0.0:8000
  KONG_ADMIN_LISTEN: 0.0.0.0:8001
```

---

## 1. GamMatrix Core

**Status**: ✅ **OPERATIONAL** (Stable - 11h runtime)

### What Was Fixed
- **Root Cause**: Duplicate index on `PlayerBonus.campaignId`
- **Solution**: Removed duplicate column-level `@Index()` decorator
- **File Modified**: `agents/gammatrix-core/src/modules/bonus/entities/player-bonus.entity.ts:31`

### What's Working
- 18 TypeORM entities properly registered
- Database schema with 18 tables created
- All modules initialized successfully
- Kafka consumer connected
- Health endpoints responding

### Access
```bash
# Port forward
kubectl port-forward -n applications svc/gammatrix-core 8001:8001

# Endpoints
Health: http://localhost:8001/api/v1/health/live
Swagger: http://localhost:8001/api/docs
GraphQL: http://localhost:8001/graphql
```

---

## 2. Money-Matrix

**Status**: ✅ **OPERATIONAL** (Stable - 10h runtime)

### What Was Fixed
- **Root Cause**: 20 TypeScript build errors preventing deployment
- **Solution**: Fixed type annotations, null checks, and method signatures
- **Files Modified**:
  - `kyc.service.ts:147` - Added `!!` operator for boolean coercion
  - `fraud.service.ts:5,139` - Imported and used `TransactionStatus.FAILED`
  - `stripe.provider.ts:27` - Added `Record<string, string>` type
  - `provider.service.ts:75,83` - Added null checks with error throwing
  - `reconciliation.service.ts:58,159,220` - Fixed implicit any types
  - `routing.service.ts:93,195` - Replaced deprecated `findByIds`, added null checks
  - `transaction.service.ts:70,96,107,108` - Added fallback values for undefined

### What's Working
- All TypeScript errors resolved
- Payment provider integrations active
- Fraud detection system operational
- Transaction routing functional
- Reconciliation services running

### Access
```bash
# Port forward
kubectl port-forward -n applications svc/money-matrix 8002:8002

# Endpoints
Health: http://localhost:8002/api/v1/health/live
Swagger: http://localhost:8002/api/docs
```

---

## 3. Partner-Matrix

**Status**: ✅ **OPERATIONAL** (Stable - 23m runtime)

### What Was Fixed
- Previous deployment fixes for entity registration and TypeORM configuration
- Health probe timing adjustments

### What's Working
- Partner management system active
- Integration endpoints functional
- Database schema created successfully
- All partner APIs responding

### Access
```bash
# Port forward
kubectl port-forward -n applications svc/partner-matrix 8003:8003

# Endpoints
Health: http://localhost:8003/api/v1/health/live
Swagger: http://localhost:8003/api/docs
```

---

## 4. Casino-Engine

**Status**: ✅ **OPERATIONAL** (Stable - 30m runtime, 0 restarts)

### What Was Fixed

**Root Cause**: TypeORM entity mapping issues causing "column does not exist" errors
- **Location**: Entity definitions missing `@JoinColumn` decorators
- **Impact**: SQL queries using camelCase (`providerId`) instead of snake_case (`provider_id`)
- **Files Modified**:
  - `game.entity.ts:14` - Added `@JoinColumn({ name: 'provider_id' })` to provider relation
  - `category.entity.ts:18` - Added `@JoinColumn({ name: 'parent_id' })` to parent relation
  - `game.controller.ts:20,27,34,41,48` - Fixed query parameter type conversion (string → number)
  - `game.service.ts:22` - Rewrote search() to use `findAndCount()` instead of query builder

**Architecture Changes**:
- Removed internal API gateway service from casino-engine
- All routing now through Kong Gateway at `/casino/*`
- Updated deployment to expose game-catalog service on port 3001

**Database Setup**:
- Created casino database with 4 tables (games, providers, categories, game_categories)
- Seeded with 12 test games across 5 providers (Pragmatic Play, Evolution, NetEnt, Play'n GO, Microgaming)
- 6 categories configured (Slots, Table Games, Live Casino, Jackpots, New Games, Popular)

### What's Working
- Game catalog service operational on port 3001
- All API endpoints returning data via Kong Gateway:
  - `GET /casino/games/featured` - 7 featured games
  - `GET /casino/games/new` - 2 new games
  - `GET /casino/games/popular` - 12 popular games
  - `GET /casino/games` - Search with pagination
  - `GET /casino/games/slug/:slug` - Get game by slug
- TypeORM entity relations properly mapped
- Provider and category data loading correctly
- Database queries executing without errors

### Access
```bash
# Via Kong Gateway (Recommended)
curl http://127.0.0.1:58773/casino/games/featured
curl http://127.0.0.1:58773/casino/games/new
curl http://127.0.0.1:58773/casino/games/popular
curl http://127.0.0.1:58773/casino/games?page=1&limit=5
curl http://127.0.0.1:58773/casino/games/slug/crazy-time

# Direct port forward (for debugging)
kubectl port-forward -n applications svc/casino-engine 3001:3001
curl http://localhost:3001/games/featured
```

### Database Information
```bash
Host: postgres.data.svc.cluster.local
Port: 5432
Database: casino
Tables: 4 (games, providers, categories, game_categories)
Sample Games:
  - Crazy Time (Evolution Gaming)
  - Gates of Olympus (Pragmatic Play)
  - Starburst (NetEnt)
  - Book of Dead (Play'n GO)
  - Mega Moolah (Microgaming)
Status: ✅ Schema created, data seeded
```

---

## 5. Data-Hub

**Status**: ✅ **OPERATIONAL** (Fixed and stable - 15m runtime, 0 restarts)

### What Was Fixed

**Root Cause**: Kafka connection failure during startup caused immediate pod crash
- **Location**: `agents/data-hub/src/index.ts:56`
- **Impact**: Synchronous `await this.consumer.start()` would throw after 8 retries (~23s), triggering `process.exit(1)` and causing crash loops
- **Previous Restarts**: 4 restarts in 21h before fix

**Solutions Applied**:

1. **Made Kafka startup non-blocking** (`index.ts`)
   - Before: Blocking `await this.consumer.start()` → crash on failure
   - After: Background retry with `startEventConsumerWithRetry()`
   - 10 attempts × 5s delay = 50s retry window
   - App continues without Kafka, establishes connection asynchronously

2. **Fixed deployment configuration** (`data-hub.yaml`)
   - Service port: 8007 → 3000 (targetPort)
   - Added explicit container ports (3000=http, 3001=websocket, 9090=metrics)
   - Environment variables: Changed `PORT` to `API_PORT`, `WS_PORT`, `METRICS_PORT`
   - Enabled health probes:
     - Liveness: 60s initial delay (allows 50s Kafka retry)
     - Readiness: 30s initial delay
     - Path: `/health` on port 3000

### What's Working
- Data lake initialized successfully
- Metrics server listening on port 9090
- REST API operational on port 3000
- WebSocket server running on port 3001
- Kafka consumer connected (after retry)
- Event handlers registered for:
  - game-events
  - transactions
  - player-sessions
  - metrics
  - dead-letter-queue
- Batch flusher active
- Window cleanup scheduled
- Health endpoint responding: `{"status":"healthy"}`

### Startup Sequence (Successful)
```
01:44:26 [info]: Starting DataHub application...
01:44:26 [info]: Data lake initialized
01:44:26 [info]: Metrics server listening on port 9090
01:44:26 [info]: REST API listening on port 3000
01:44:26 [info]: Kafka consumer connected: ws-consumer-group
01:44:31 [info]: WebSocket server listening on port 3001
01:44:31 [info]: Event handlers registered
01:44:31 [info]: DataHub application started successfully
01:44:36 [info]: Event consumer connected successfully
```

### Access
```bash
# Port forward
kubectl port-forward -n applications svc/data-hub 8007:8007

# Endpoints
Health: http://localhost:8007/health
Metrics: http://localhost:8007:9090/metrics
WebSocket: ws://localhost:8007:3001
```

### Verification Results
- Pod Status: Running (1/1 Ready)
- Restart Count: 0 (was 4 before fix)
- Uptime: 15+ minutes stable
- Health Check: ✅ Passing
- Kafka Connection: ✅ Established after initial retries
- All Services: ✅ Operational

---

## Overall System Health

### Infrastructure Services
```bash
# Gateway namespace
kong-gateway.gateway.svc.cluster.local:8000  ✅ Running (Proxy API)
kong-gateway.gateway.svc.cluster.local:8001  ✅ Running (Admin API)

# Data namespace
postgres.data.svc.cluster.local:5432    ✅ Running
redis.data.svc.cluster.local:6379       ✅ Running
minio.data.svc.cluster.local:9000       ✅ Running

# Messaging namespace
kafka.messaging.svc.cluster.local:9092  ✅ Running (4 restarts, stable)
```

### Kubernetes Cluster
```bash
Cluster: minikube
Context: minikube
Namespaces: applications, data, messaging, gateway
Total Pods Running: 6/6 (5 application services + 1 gateway)
API Gateway: Kong 3.4 with PostgreSQL backend
```

---

## Quick Access Commands

### Check All Services
```bash
# Pod status
kubectl get pods -n applications

# Logs for specific service
kubectl logs -n applications -l app=gammatrix-core --tail=100
kubectl logs -n applications -l app=money-matrix --tail=100
kubectl logs -n applications -l app=partner-matrix --tail=100
kubectl logs -n applications -l app=casino-engine --tail=100
kubectl logs -n applications -l app=data-hub --tail=100
```

### Port Forward All Services
```bash
kubectl port-forward -n applications svc/gammatrix-core 8001:8001 &
kubectl port-forward -n applications svc/money-matrix 8002:8002 &
kubectl port-forward -n applications svc/partner-matrix 8003:8003 &
kubectl port-forward -n applications svc/casino-engine 8004:8004 &
kubectl port-forward -n applications svc/data-hub 8007:8007 &
```

### Test Health Endpoints
```bash
curl http://localhost:8001/api/v1/health/live  # gammatrix-core
curl http://localhost:8002/api/v1/health/live  # money-matrix
curl http://localhost:8003/api/v1/health/live  # partner-matrix
curl http://localhost:8004/api/v1/health/live  # casino-engine
curl http://localhost:8007/health              # data-hub
```

### Rebuild and Redeploy
```bash
# Single service
powershell -ExecutionPolicy Bypass -File scripts/deploy-agents-local.ps1 <service-name>

# All services
powershell -ExecutionPolicy Bypass -File scripts/deploy-agents-local.ps1
```

---

## Database Information

### Kong Gateway Database
```bash
Host: postgres.data.svc.cluster.local
Port: 5432
Database: kong
Purpose: Kong configuration storage
Status: ✅ Active with connection pooling
```

### GamMatrix Core Database
```bash
Host: postgres.data.svc.cluster.local
Port: 5432
Database: gammatrix
Tables: 18
Status: ✅ All tables created
```

### Money-Matrix Database
```bash
Host: postgres.data.svc.cluster.local
Port: 5432
Database: money_matrix
Status: ✅ Schema synchronized
```

### Partner-Matrix Database
```bash
Host: postgres.data.svc.cluster.local
Port: 5432
Database: partner_matrix
Status: ✅ Schema synchronized
```

### Casino-Engine Database
```bash
Host: postgres.data.svc.cluster.local
Port: 5432
Database: casino
Tables: 4 (games, providers, categories, game_categories)
Records: 12 games, 5 providers, 6 categories
Status: ✅ Schema created and seeded
```

---

## Configuration Summary

### Common Environment Variables
```yaml
NODE_ENV: development
DB_HOST: postgres.data.svc.cluster.local
DB_PORT: 5432
DB_SYNC: "true"
DB_LOGGING: "true"
KAFKA_BROKERS: kafka.messaging.svc.cluster.local:9092
REDIS_URL: redis://redis.data.svc.cluster.local:6379
```

### Health Probe Configuration
```yaml
# GamMatrix-Core, Money-Matrix, Partner-Matrix
livenessProbe.initialDelaySeconds: 180
readinessProbe.initialDelaySeconds: 150

# Casino-Engine
livenessProbe.initialDelaySeconds: 120
readinessProbe.initialDelaySeconds: 90

# Data-Hub
livenessProbe.initialDelaySeconds: 60
readinessProbe.initialDelaySeconds: 30
```

---

## Recent Fixes Summary

### Session 1: GamMatrix-Core
- Fixed duplicate index on PlayerBonus entity
- Explicit entity registration in app.module.ts
- Boolean environment variable parsing

### Session 2: Money-Matrix & Partner-Matrix
- Entity registration fixes
- Database configuration updates
- Health probe timing adjustments

### Session 3: Casino-Engine & Data-Hub
- **Data-Hub**: Non-blocking Kafka startup with retry logic
- **Data-Hub**: Fixed port configuration (8007→3000)
- **Data-Hub**: Enabled health probes with appropriate timing
- **Money-Matrix**: Fixed 20 TypeScript build errors
- **All Services**: Verified stability and health checks

### Session 4: Kong Gateway & Casino-Engine TypeORM (Current)
- **Kong Gateway**: Deployed Kong 3.4 with PostgreSQL backend
- **Kong Gateway**: Increased memory limits to prevent OOM (1Gi→2Gi)
- **Kong Gateway**: Configured routes for casino services
- **Casino-Engine**: Fixed TypeORM entity mappings with @JoinColumn decorators
- **Casino-Engine**: Fixed query parameter type conversion in controllers
- **Casino-Engine**: Removed internal API gateway, routing through Kong
- **Casino-Engine**: Created and seeded casino database with test data
- **Casino-Engine**: All game catalog API endpoints operational

---

## Next Steps (Optional)

1. **Production Readiness**
   - Set `DB_SYNC: "false"` for all services
   - Set `DB_DROP_SCHEMA: "false"`
   - Implement TypeORM migrations
   - Add monitoring and alerting

2. **Integration Testing**
   - Test cross-service communication
   - Verify Kafka event flow
   - Test database transactions
   - Load testing

3. **Security Hardening**
   - Add authentication/authorization
   - Secure database credentials (use secrets)
   - Enable TLS for services
   - Network policies

4. **Documentation**
   - API documentation for each service
   - Integration guides
   - Deployment runbooks
   - Troubleshooting guides

---

## Troubleshooting

### If a pod is crashing:
```bash
# Check logs
kubectl logs -n applications -l app=<service-name> --tail=100

# Check previous pod logs
kubectl logs -n applications -l app=<service-name> --previous

# Describe pod for events
kubectl describe pod -n applications -l app=<service-name>
```

### If database needs reset:
```bash
# Scale down service
kubectl scale deployment <service-name> -n applications --replicas=0

# Drop and recreate database
kubectl exec -n data postgres-0 -- psql -U postgres -c "DROP DATABASE <db-name>;"
kubectl exec -n data postgres-0 -- psql -U postgres -c "CREATE DATABASE <db-name>;"

# Scale up service
kubectl scale deployment <service-name> -n applications --replicas=1
```

### If Kafka is causing issues:
```bash
# Restart Kafka
kubectl rollout restart deployment kafka -n messaging

# Check Kafka logs
kubectl logs -n messaging -l app=kafka --tail=100
```

---

**🎉 All Services Deployed Successfully!**

The complete NexusGames microservices stack is operational and ready for development and testing.
