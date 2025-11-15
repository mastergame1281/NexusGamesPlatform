# Agent Coordination System

## Overview

The Agent Coordination System provides a comprehensive framework for managing multiple development agents, coordinating their interactions, validating API contracts, and monitoring progress against success metrics.

## Architecture

### Core Components

1. **Agent Coordinator** (`shared/libs/coordination/agent-coordinator.ts`)
   - Central orchestration system
   - Manages agent lifecycle
   - Coordinates integration points
   - Monitors health and progress

2. **Dependency Graph Manager** (`shared/libs/coordination/dependency-graph.ts`)
   - Tracks agent dependencies
   - Prevents circular dependencies
   - Determines startup/shutdown order
   - Identifies affected agents on failure

3. **Contract Validator** (`shared/libs/coordination/contract-validator.ts`)
   - Validates API contracts
   - Ensures schema compliance
   - Detects breaking changes
   - Manages contract versions

4. **Metrics Monitor** (`shared/libs/coordination/metrics-monitor.ts`)
   - Tracks code quality metrics
   - Monitors test coverage
   - Validates integration status
   - Generates compliance reports

## Getting Started

### Installation

```bash
# Install coordination library dependencies
cd shared/libs/coordination
npm install

# Build the library
npm run build
```

### Starting the Development Environment

```bash
# Start all agents and shared services
docker-compose -f docker-compose.agents.yml up

# Start specific agents
docker-compose -f docker-compose.agents.yml up agent-gammatrix agent-casino

# View logs
docker-compose -f docker-compose.agents.yml logs -f agent-gammatrix
```

### Stopping the Environment

```bash
# Stop all services
docker-compose -f docker-compose.agents.yml down

# Stop and remove volumes
docker-compose -f docker-compose.agents.yml down -v
```

## Agent Configuration

### Registered Agents

| Agent | Port | Database | Description |
|-------|------|----------|-------------|
| gammatrix-core | 8001 | gammatrix | Player account management |
| casino-engine | 8002 | casino | Game integration & aggregation |
| odds-matrix | 8003 | odds | Sports betting & odds management |
| bonus-engine | 8004 | bonus | Promotions & bonus campaigns |
| money-matrix | 8005 | money | Payment processing & wallets |
| partner-matrix | 8006 | partner | Affiliate management |
| data-hub | 8007 | datahub | Data aggregation & ETL |
| compliance-engine | 8008 | compliance | Regulatory compliance |
| analytics-platform | 8009 | analytics | Business intelligence |
| white-label-engine | 8010 | whitelabel | Multi-brand management |

### Agent Dependencies

```
gammatrix-core (root)
├── casino-engine
├── odds-matrix
├── bonus-engine
├── money-matrix
├── partner-matrix
├── compliance-engine
└── white-label-engine

data-hub (independent)
└── analytics-platform

coordinator (monitors all)
```

## API Contracts

### Defining a Contract

```typescript
import { APIContract } from '@nexusgames/coordination';

const contract: APIContract = {
  id: 'player-wallet-v1',
  version: '1.0.0',
  provider: 'gammatrix',
  consumer: 'casino',
  endpoints: [
    {
      method: 'GET',
      path: '/api/v1/players/:playerId/wallet',
      description: 'Get player wallet balance',
      request: {
        params: {
          playerId: {
            type: 'string',
            required: true,
            description: 'Player unique identifier',
          },
        },
      },
      response: {
        status: 200,
        body: {
          playerId: { type: 'string', required: true },
          balance: { type: 'number', required: true },
          currency: { type: 'string', required: true },
        },
      },
      examples: [
        {
          request: { playerId: 'player-123' },
          response: {
            playerId: 'player-123',
            balance: 1000.50,
            currency: 'USD',
          },
        },
      ],
    },
  ],
  events: [
    {
      name: 'wallet.updated',
      description: 'Emitted when wallet balance changes',
      topic: 'player.wallet.updated',
      required: true,
      schema: {
        playerId: { type: 'string', required: true },
        oldBalance: { type: 'number', required: true },
        newBalance: { type: 'number', required: true },
        currency: { type: 'string', required: true },
        timestamp: { type: 'string', required: true },
      },
    },
  ],
  schema: {},
  validation: {
    strict: true,
    allowAdditionalProperties: false,
    requireExamples: true,
  },
  createdAt: new Date(),
  updatedAt: new Date(),
};
```

### Validating Contracts

```typescript
import { ContractValidator } from '@nexusgames/coordination';

const validator = new ContractValidator();
const result = await validator.validate(contract);

if (!result.valid) {
  console.error('Contract validation failed:', result.errors);
}
```

## Metrics Monitoring

### Success Criteria

| Metric | Threshold | Status |
|--------|-----------|--------|
| Test Coverage | ≥ 80% | Required |
| Code Complexity | ≤ 10 | Required |
| Documentation Coverage | ≥ 90% | Required |
| API Response Time | ≤ 100ms | Required |
| Integration Tests | 100% passing | Required |
| API Contract Compliance | 100% | Required |
| Event Propagation | < 10ms | Required |

### Evaluating Agent Progress

```typescript
import { MetricsMonitor, DEFAULT_THRESHOLDS } from '@nexusgames/coordination';

const monitor = new MetricsMonitor(DEFAULT_THRESHOLDS);
const report = monitor.evaluate(agentProgress);

console.log(monitor.generateSummaryReport(report));

if (!report.passed) {
  console.error('Agent failed metrics:', report.recommendations);
}
```

### Metrics Report Example

```
🟢 Agent: gammatrix-core
Status: EXCELLENT
Passed: YES

📊 Code Quality:
  🟢 ✓ Test coverage: 85% (threshold: ≥80%)
  🟢 ✓ Code complexity: 8 (threshold: ≤10)
  🟢 ✓ Documentation coverage: 92% (threshold: ≥90%)
  🟢 ✓ API response time: 75ms (threshold: ≤100ms)
  🟢 ✓ Error rate: 0.005 (threshold: ≤0.01)

🧪 Testing:
  🟢 50/50 unit tests passing
  🟢 25/25 integration tests passing
  🟢 10/10 E2E tests passing
  🟢 Test coverage at 85%

🔗 Integration:
  🟢 5/5 contracts compliant
  🟢 All integration tests passing
  🟢 Event propagation working
  🟢 Cross-service communication: working

✨ Features:
  🟢 15/15 features completed
  🟢 45/45 user stories completed
  🟢 No blocked features
```

## Using the Coordinator

### Basic Setup

```typescript
import { AgentCoordinator, DevelopmentAgent } from '@nexusgames/coordination';

const coordinator = new AgentCoordinator({
  syncIntervalMs: 86400000, // Daily (24 hours)
  healthCheckIntervalMs: 30000, // Every 30 seconds
  enableAutoRecovery: true,
  enableMetrics: true,
  kafkaConfig: {
    brokers: ['kafka:9092'],
    clientId: 'coordinator',
  },
  redisConfig: {
    host: 'redis',
    port: 6379,
  },
});

// Start coordinator
await coordinator.start();

// Register agents
coordinator.registerAgent(gammatrixAgent);
coordinator.registerAgent(casinoAgent);

// Register contracts
await coordinator.registerContract(playerWalletContract);

// Handle integration point
await coordinator.handleIntegrationPoint(
  'gammatrix',
  'casino',
  playerWalletContract
);

// Get metrics
const metrics = await coordinator.getMetrics();
console.log('System Metrics:', metrics);

// Subscribe to events
coordinator.on(CoordinationEventType.CONTRACT_VIOLATED, (event) => {
  console.error('Contract violation:', event.data);
});
```

## Shared Services

### PostgreSQL

- **Host:** postgres:5432
- **User:** postgres
- **Password:** postgres
- **Databases:** Auto-created for each agent

### Redis

- **Host:** redis:6379
- **Usage:** Caching, sessions, real-time data

### Kafka

- **Brokers:** kafka:9092
- **UI:** http://localhost:8080
- **Usage:** Event streaming, agent communication

### Coordinator Dashboard

- **URL:** http://localhost:9000
- **Features:**
  - Real-time agent status
  - Dependency graph visualization
  - Contract compliance monitoring
  - Metrics dashboard

## Development Workflow

### Daily Sync Process

1. **Automated sync** runs every 24 hours
2. **Health checks** every 30 seconds
3. **Metrics collection** continuous
4. **Contract validation** on every change

### Integration Process

1. Define API contract
2. Validate contract schema
3. Register contract with coordinator
4. Generate client SDK (TODO)
5. Update documentation
6. Notify dependent agents
7. Run integration tests

### Troubleshooting

#### Agent Won't Start

```bash
# Check logs
docker-compose -f docker-compose.agents.yml logs agent-gammatrix

# Check dependencies
docker-compose -f docker-compose.agents.yml ps

# Restart specific agent
docker-compose -f docker-compose.agents.yml restart agent-gammatrix
```

#### Contract Validation Failures

```bash
# View contract details
curl http://localhost:9000/api/contracts/player-wallet-v1

# Check validation errors
curl http://localhost:9000/api/contracts/player-wallet-v1/validate
```

#### Health Check Failures

```bash
# Check agent health
curl http://localhost:8001/health

# Check all agents
curl http://localhost:9000/api/health
```

## Best Practices

### Contract Design

1. Use semantic versioning (major.minor.patch)
2. Include examples for all endpoints
3. Document all events
4. Keep contracts backward compatible
5. Use strict validation in production

### Agent Development

1. Implement health check endpoint
2. Subscribe to relevant events
3. Validate all contracts
4. Maintain test coverage ≥ 80%
5. Keep code complexity ≤ 10
6. Document all APIs

### Metrics Monitoring

1. Monitor metrics continuously
2. Address critical issues immediately
3. Fix warnings before they become critical
4. Review recommendations regularly
5. Keep all tests passing

## CI/CD Integration

### GitHub Actions Example

```yaml
name: Agent CI/CD

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2

      - name: Start services
        run: docker-compose -f docker-compose.agents.yml up -d

      - name: Run tests
        run: |
          docker-compose -f docker-compose.agents.yml exec -T agent-gammatrix npm test

      - name: Validate contracts
        run: |
          curl http://localhost:9000/api/contracts/validate-all

      - name: Check metrics
        run: |
          curl http://localhost:9000/api/metrics
```

## API Reference

See individual component documentation:

- [Agent Coordinator API](./shared/libs/coordination/agent-coordinator.ts)
- [Dependency Graph API](./shared/libs/coordination/dependency-graph.ts)
- [Contract Validator API](./shared/libs/coordination/contract-validator.ts)
- [Metrics Monitor API](./shared/libs/coordination/metrics-monitor.ts)

## Support

For issues and questions:
- Check the troubleshooting section
- Review agent logs
- Check the coordinator dashboard
- Consult the API documentation

## License

MIT License - NexusGames Platform
