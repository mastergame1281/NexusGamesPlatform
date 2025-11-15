# Quick Start Guide - Agent Coordination System

## Prerequisites

- Docker & Docker Compose
- Node.js 20+
- Git

## 5-Minute Setup

### 1. Start All Services

```bash
# Navigate to project root
cd nexusgames

# Start all agents and services
docker-compose -f docker-compose.agents.yml up -d

# View startup logs
docker-compose -f docker-compose.agents.yml logs -f
```

### 2. Verify Services

```bash
# Check all containers are running
docker-compose -f docker-compose.agents.yml ps

# Expected output:
# - All agents (10 services)
# - PostgreSQL
# - Redis
# - Kafka + Zookeeper
# - Kafka UI
# - Coordinator
```

### 3. Access Dashboards

- **Coordinator Dashboard**: http://localhost:9000
- **Kafka UI**: http://localhost:8080
- **GamMatrix API**: http://localhost:8001/health
- **Casino Engine**: http://localhost:8002/health

### 4. Test Agent Communication

```bash
# Check gammatrix health
curl http://localhost:8001/health

# Should return:
# {"status":"healthy","uptime":..., ...}
```

## Basic Usage Examples

### Example 1: Register an Agent

```typescript
import { AgentCoordinator } from '@nexusgames/coordination';

const coordinator = new AgentCoordinator({
  syncIntervalMs: 86400000,
  healthCheckIntervalMs: 30000,
  enableAutoRecovery: true,
  enableMetrics: true,
});

await coordinator.start();

// Agent automatically registered via Docker config
```

### Example 2: Define an API Contract

```typescript
import { APIContract } from '@nexusgames/coordination';

const contract: APIContract = {
  id: 'player-balance-v1',
  version: '1.0.0',
  provider: 'gammatrix',
  consumer: 'casino',
  endpoints: [{
    method: 'GET',
    path: '/api/v1/players/:playerId/balance',
    description: 'Get player balance',
    request: {
      params: {
        playerId: { type: 'string', required: true }
      }
    },
    response: {
      status: 200,
      body: {
        balance: { type: 'number', required: true },
        currency: { type: 'string', required: true }
      }
    },
    examples: [{
      request: { playerId: '123' },
      response: { balance: 100, currency: 'USD' }
    }]
  }],
  events: [],
  schema: {},
  validation: {
    strict: true,
    allowAdditionalProperties: false,
    requireExamples: true
  },
  createdAt: new Date(),
  updatedAt: new Date()
};

await coordinator.registerContract(contract);
```

### Example 3: Monitor Metrics

```typescript
import { MetricsMonitor } from '@nexusgames/coordination';

const monitor = new MetricsMonitor();
const progress = await coordinator.getProgress();

for (const [agentId, agentProgress] of progress) {
  const report = monitor.evaluate(agentProgress);
  console.log(monitor.generateSummaryReport(report));
}
```

## Common Commands

### Start/Stop

```bash
# Start all
docker-compose -f docker-compose.agents.yml up -d

# Stop all
docker-compose -f docker-compose.agents.yml down

# Restart specific agent
docker-compose -f docker-compose.agents.yml restart agent-casino
```

### View Logs

```bash
# All logs
docker-compose -f docker-compose.agents.yml logs -f

# Specific agent
docker-compose -f docker-compose.agents.yml logs -f agent-gammatrix

# Last 100 lines
docker-compose -f docker-compose.agents.yml logs --tail=100 agent-casino
```

### Database Access

```bash
# Connect to PostgreSQL
docker exec -it nexus-postgres psql -U postgres -d gammatrix

# Connect to Redis
docker exec -it nexus-redis redis-cli
```

### Health Checks

```bash
# Check all agents
for port in {8001..8010}; do
  echo "Agent on port $port:"
  curl -s http://localhost:$port/health | jq
done
```

## Troubleshooting

### Ports Already in Use

```bash
# Check what's using the port
netstat -ano | findstr :8001  # Windows
lsof -i :8001                  # macOS/Linux

# Change port in docker-compose.agents.yml
ports:
  - "18001:8001"  # Use 18001 instead
```

### Services Won't Start

```bash
# Check Docker resources
docker system df

# Clean up
docker system prune -a

# Remove volumes and restart
docker-compose -f docker-compose.agents.yml down -v
docker-compose -f docker-compose.agents.yml up -d
```

### Agent Shows Unhealthy

```bash
# View logs
docker-compose -f docker-compose.agents.yml logs agent-gammatrix

# Check dependencies
docker-compose -f docker-compose.agents.yml ps postgres redis kafka

# Restart agent
docker-compose -f docker-compose.agents.yml restart agent-gammatrix
```

## Next Steps

1. Read the [full documentation](./AGENT_COORDINATION.md)
2. Explore the [coordinator API](./shared/libs/coordination/README.md)
3. Set up your development environment
4. Create your first API contract
5. Implement agent integration

## Support Resources

- **Documentation**: [AGENT_COORDINATION.md](./AGENT_COORDINATION.md)
- **API Reference**: [shared/libs/coordination/](./shared/libs/coordination/)
- **Examples**: Coming soon
- **Issues**: GitHub Issues

## Success Metrics Checklist

Before deploying to production, ensure:

- [ ] Test coverage ≥ 80%
- [ ] Code complexity ≤ 10
- [ ] Documentation coverage ≥ 90%
- [ ] API response time ≤ 100ms
- [ ] All integration tests passing
- [ ] 100% API contract compliance
- [ ] Event propagation < 10ms
- [ ] All health checks passing
- [ ] Zero blocked features
- [ ] All user stories completed

## Quick Reference

### Service URLs

| Service | URL | Purpose |
|---------|-----|---------|
| Coordinator | http://localhost:9000 | Dashboard & API |
| Kafka UI | http://localhost:8080 | Message monitoring |
| GamMatrix | http://localhost:8001 | Player management |
| Casino | http://localhost:8002 | Game integration |
| Odds | http://localhost:8003 | Sports betting |
| Bonus | http://localhost:8004 | Promotions |
| Money | http://localhost:8005 | Payments |
| Partner | http://localhost:8006 | Affiliates |
| DataHub | http://localhost:8007 | Analytics |
| Compliance | http://localhost:8008 | Regulatory |
| Analytics | http://localhost:8009 | BI |
| WhiteLabel | http://localhost:8010 | Multi-brand |

### Environment Variables

Set in `docker-compose.agents.yml`:

- `NODE_ENV`: development/production
- `AGENT_NAME`: Agent identifier
- `DATABASE_URL`: PostgreSQL connection
- `REDIS_URL`: Redis connection
- `KAFKA_BROKERS`: Kafka brokers list

## Learn More

- Architecture overview: [AGENT_COORDINATION.md](./AGENT_COORDINATION.md)
- Contract design: [Contract Validator docs](./shared/libs/coordination/contract-validator.ts)
- Metrics: [Metrics Monitor docs](./shared/libs/coordination/metrics-monitor.ts)
- Dependencies: [Dependency Graph docs](./shared/libs/coordination/dependency-graph.ts)
