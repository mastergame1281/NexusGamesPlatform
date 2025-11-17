# GamMatrix Core - Deployment Status

**Date**: 2025-11-17
**Status**: ✅ **FULLY OPERATIONAL**

## Success Summary

The GamMatrix Core API is now fully deployed and operational in Minikube!

### What Was Fixed

**Root Cause**: Duplicate index definition in `PlayerBonus` entity
- The `campaignId` field had TWO index declarations:
  1. Class-level: `@Index(['campaignId'])`
  2. Column-level: `@Index()` decorator on the field itself
- This caused TypeORM to attempt creating index `IDX_286a8272ef9b1361422733974a` twice

**Solution**: Removed the duplicate column-level `@Index()` decorator from line 31 in `agents/gammatrix-core/src/modules/bonus/entities/player-bonus.entity.ts`

## What's Working ✅

1. **Minikube Setup**: Fully operational
   - Postgres database running in `data` namespace
   - Kafka and other infrastructure services running

2. **GamMatrix Core Application**: **FULLY RUNNING**
   - Pod: `gammatrix-core-fc87f7546-ngskj`
   - Docker image built successfully with all fixes
   - All TypeORM entities properly registered (18 entities)
   - Database schema created successfully (18 tables)
   - All modules initialized
   - Kafka consumer connected and operational
   - Scheduled jobs running
   - Health endpoints responding

3. **Database Schema**: **CREATED SUCCESSFULLY**
   - All 18 tables created:
     - players, wallets, transactions, sessions
     - kyc_documents, audit_logs
     - bonus_templates, player_bonuses, wagering_progress
     - campaigns, achievements, player_achievements
     - loyalty_tiers, player_loyalty
     - leaderboards, missions, player_missions
     - notifications
   - All indexes created properly (no duplicates)
   - All foreign key constraints applied

4. **API Endpoints**: **ACCESSIBLE**
   - Port forwarding active on `localhost:8001`
   - Health check: http://localhost:8001/api/v1/health/live ✅
   - Swagger docs: http://localhost:8001/api/docs
   - GraphQL: http://localhost:8001/graphql

5. **Postman Collection**: Ready to use
   - Location: `postman/GamMatrix-Core-API.postman_collection.json`
   - Environment: `postman/GamMatrix-Core.postman_environment.json`
   - README: `postman/README.md`

## Access Information

### Current Port Forwarding
```bash
# Already running in background
kubectl port-forward -n applications svc/gammatrix-core 8001:8001
```

### API Endpoints
- **Base URL**: http://localhost:8001
- **Health**: http://localhost:8001/api/v1/health/live
- **Swagger UI**: http://localhost:8001/api/docs
- **GraphQL**: http://localhost:8001/graphql

### Test Registration
```bash
curl -X POST http://localhost:8001/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "username": "testuser",
    "password": "Test123!@#",
    "firstName": "Test",
    "lastName": "User",
    "dateOfBirth": "1990-01-01",
    "country": "US",
    "phone": "+1234567890",
    "currency": "USD",
    "locale": "en-US",
    "timezone": "America/New_York"
  }'
```

## Files Modified

1. **`agents/gammatrix-core/src/modules/bonus/entities/player-bonus.entity.ts`**
   - **Line 31**: Removed duplicate `@Index()` decorator from `campaignId` field
   - Class-level index on line 19 remains: `@Index(['campaignId'])`

2. **`agents/gammatrix-core/src/app.module.ts`** (from previous fixes)
   - Explicitly imported all 18 entities
   - Fixed boolean parsing for DB_SYNC/DB_LOGGING
   - Added dropSchema configuration

3. **`infrastructure/local/agents/gammatrix-core.yaml`** (from previous fixes)
   - Set DB_DROP_SCHEMA="true"
   - Set DB_SYNC="true"
   - Increased health check delays to 180s/150s

## Current Configuration

### Database
```yaml
Host: postgres.data.svc.cluster.local
Port: 5432
Database: gammatrix
User: postgres
Password: postgres
```

### Deployment Settings
```yaml
DB_DROP_SCHEMA: "true"
DB_SYNC: "true"
DB_LOGGING: "true"
initialDelaySeconds: 180
readinessProbe initialDelaySeconds: 150
```

## Useful Commands

### Check Application Status
```bash
# Pod status
kubectl get pods -n applications -l app=gammatrix-core

# View logs
kubectl logs -n applications -l app=gammatrix-core --tail=100
kubectl logs -n applications -l app=gammatrix-core --follow

# Check health
curl http://localhost:8001/api/v1/health/live
```

### Database Operations
```bash
# List all tables
kubectl exec -n data postgres-0 -- psql -U postgres -d gammatrix -c "\dt"

# Connect to database
kubectl exec -it -n data postgres-0 -- psql -U postgres -d gammatrix

# Check table counts
kubectl exec -n data postgres-0 -- psql -U postgres -d gammatrix -c "SELECT COUNT(*) FROM players;"
```

### Restart Application
```bash
# Rebuild and redeploy
powershell -ExecutionPolicy Bypass -File scripts/deploy-agents-local.ps1 gammatrix-core

# Or just restart pod
kubectl delete pod -n applications -l app=gammatrix-core
```

### Access Swagger UI
```bash
# Ensure port forwarding is running
kubectl port-forward -n applications svc/gammatrix-core 8001:8001

# Then open in browser
start http://localhost:8001/api/docs
```

## Next Steps (Optional Improvements)

1. **Disable Schema Synchronization for Production**
   - Once schema is stable, set `DB_SYNC: "false"` and `DB_DROP_SCHEMA: "false"`
   - Use TypeORM migrations for schema changes

2. **Create Migrations**
   ```bash
   cd agents/gammatrix-core
   npm run migration:generate -- -n InitialSchema
   ```

3. **Test All Endpoints**
   - Import Postman collection
   - Test user registration, login, wallets, transactions
   - Test bonus system, loyalty, achievements

4. **Monitor Application**
   ```bash
   kubectl logs -n applications -l app=gammatrix-core --follow
   ```

## Troubleshooting

### If port forwarding stops:
```bash
kubectl port-forward -n applications svc/gammatrix-core 8001:8001
```

### If pod is not responding:
```bash
# Check logs
kubectl logs -n applications -l app=gammatrix-core --tail=100

# Restart pod
kubectl delete pod -n applications -l app=gammatrix-core
```

### If database needs reset:
```bash
kubectl scale deployment gammatrix-core -n applications --replicas=0
kubectl exec -n data postgres-0 -- psql -U postgres -c "DROP DATABASE gammatrix;"
kubectl exec -n data postgres-0 -- psql -U postgres -c "CREATE DATABASE gammatrix;"
kubectl scale deployment gammatrix-core -n applications --replicas=1
```

## Background Processes

Active background processes:
- ✅ Port forwarding on localhost:8001 (kubectl port-forward)

To stop:
```bash
# Find process
netstat -ano | findstr :8001

# Kill by PID
taskkill /PID <pid> /F
```

## Service Endpoints (Internal)

- Database: `postgres.data.svc.cluster.local:5432`
- Kafka: `kafka.messaging.svc.cluster.local:9092`
- GamMatrix Core: `gammatrix-core.applications.svc.cluster.local:8001`
- External Access: `localhost:8001` (via port-forward)

---

**🎉 Deployment Complete!** The GamMatrix Core API is ready to accept requests.
