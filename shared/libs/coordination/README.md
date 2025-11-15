# @nexusgames/coordination

Agent coordination library for NexusGames platform.

## Installation

```bash
npm install @nexusgames/coordination
```

## Features

- 🤝 **Agent Coordination**: Centralized management of multiple development agents
- 📊 **Dependency Management**: Automatic dependency resolution and cycle detection
- ✅ **Contract Validation**: Ensure API contracts are valid and compatible
- 📈 **Metrics Monitoring**: Track code quality, test coverage, and integration health
- 🔄 **Event Bus**: Real-time communication between agents
- 🏥 **Health Monitoring**: Continuous health checks and auto-recovery

## Quick Start

### Basic Setup

```typescript
import { AgentCoordinator } from '@nexusgames/coordination';

const coordinator = new AgentCoordinator({
  syncIntervalMs: 86400000,        // Daily sync
  healthCheckIntervalMs: 30000,     // Every 30s
  enableAutoRecovery: true,
  enableMetrics: true,
});

await coordinator.start();
```

### Register an Agent

```typescript
import { DevelopmentAgent } from '@nexusgames/coordination';

const agent: DevelopmentAgent = {
  metadata: {
    id: 'my-agent',
    name: 'My Agent',
    version: '1.0.0',
    description: 'Agent description',
    port: 8001,
    baseUrl: 'http://localhost:8001',
    healthEndpoint: '/health',
    capabilities: ['feature1', 'feature2'],
    dependencies: ['other-agent'],
    apiVersion: '1.0.0',
  },
  // ... implement required methods
};

coordinator.registerAgent(agent);
```

### Define an API Contract

```typescript
import { APIContract } from '@nexusgames/coordination';

const contract: APIContract = {
  id: 'my-contract-v1',
  version: '1.0.0',
  provider: 'provider-agent',
  consumer: 'consumer-agent',
  endpoints: [
    {
      method: 'GET',
      path: '/api/resource/:id',
      description: 'Get resource by ID',
      request: {
        params: {
          id: { type: 'string', required: true },
        },
      },
      response: {
        status: 200,
        body: {
          id: { type: 'string', required: true },
          name: { type: 'string', required: true },
        },
      },
      examples: [
        {
          request: { id: '123' },
          response: { id: '123', name: 'Resource' },
        },
      ],
    },
  ],
  events: [],
  schema: {},
  validation: {
    strict: true,
    allowAdditionalProperties: false,
    requireExamples: true,
  },
  createdAt: new Date(),
  updatedAt: new Date(),
};

await coordinator.registerContract(contract);
```

### Monitor Metrics

```typescript
import { MetricsMonitor, DEFAULT_THRESHOLDS } from '@nexusgames/coordination';

const monitor = new MetricsMonitor(DEFAULT_THRESHOLDS);
const progress = await agent.getProgress();
const report = monitor.evaluate(progress);

console.log(monitor.generateSummaryReport(report));

if (!report.passed) {
  console.error('Metrics failed:', report.recommendations);
}
```

## API Reference

### AgentCoordinator

Central coordination system for managing multiple agents.

#### Methods

- `start()` - Start the coordinator
- `stop()` - Stop the coordinator
- `registerAgent(agent)` - Register a new agent
- `unregisterAgent(agentId)` - Remove an agent
- `registerContract(contract)` - Register an API contract
- `handleIntegrationPoint(from, to, contract)` - Handle integration
- `getHealthStatus()` - Get health of all agents
- `getProgress()` - Get progress of all agents
- `getMetrics()` - Get system-wide metrics
- `on(eventType, handler)` - Subscribe to events
- `getDependencyGraph()` - Get dependency graph

#### Events

- `AGENT_STARTED` - Agent has started
- `AGENT_STOPPED` - Agent has stopped
- `AGENT_HEALTH_CHANGED` - Agent health changed
- `CONTRACT_UPDATED` - Contract was updated
- `CONTRACT_VIOLATED` - Contract violation detected
- `INTEGRATION_SUCCESS` - Integration succeeded
- `INTEGRATION_FAILURE` - Integration failed
- `SYNC_MEETING` - Daily sync occurred
- `PROGRESS_UPDATE` - Progress updated

### DependencyGraphManager

Manages dependencies between agents and prevents circular dependencies.

#### Methods

- `addAgent(metadata)` - Add agent to graph
- `removeAgent(agentId)` - Remove agent from graph
- `addDependency(edge)` - Add dependency between agents
- `removeDependency(from, to)` - Remove dependency
- `getDependencies(agentId)` - Get agent's dependencies
- `getDependents(agentId)` - Get agents depending on this one
- `getStartupOrder()` - Get optimal startup order
- `getShutdownOrder()` - Get optimal shutdown order
- `updateAgentStatus(agentId, status)` - Update agent health
- `getAffectedAgents(agentId)` - Get agents affected by failure
- `getCriticalPath()` - Get longest dependency path
- `export()` - Export graph for visualization
- `getStats()` - Get graph statistics

### ContractValidator

Validates API contracts and detects breaking changes.

#### Methods

- `validate(contract)` - Validate contract structure
- `compareContracts(old, new)` - Check compatibility

#### Validation Rules

- Contract ID and version required
- Semantic versioning format (major.minor.patch)
- Provider and consumer required
- Endpoint paths must start with /
- Response schema required
- Schema types must be valid
- Array fields must define items
- Object fields must define properties
- No minLength > maxLength
- No min > max

### MetricsMonitor

Monitors agent metrics against success criteria.

#### Methods

- `evaluate(progress)` - Evaluate agent progress
- `generateSummaryReport(report)` - Generate text report

#### Default Thresholds

```typescript
{
  testCoverage: 80,           // >= 80%
  codeComplexity: 10,         // <= 10
  documentationCoverage: 90,  // >= 90%
  apiResponseTime: 100,       // <= 100ms
  errorRate: 0.01,           // <= 1%
  integrationTestPassRate: 100 // 100%
}
```

#### Metric Categories

1. **Code Quality**
   - Test coverage
   - Code complexity
   - Documentation coverage
   - API response time
   - Error rate

2. **Testing**
   - Unit test pass rate
   - Integration test pass rate
   - E2E test pass rate
   - Test coverage

3. **Integration**
   - API contract compliance
   - Integration tests passing
   - Event propagation working
   - Cross-service communication

4. **Features**
   - Feature completion rate
   - User stories completed
   - Blocked features

## Types

### AgentMetadata

```typescript
interface AgentMetadata {
  id: string;
  name: string;
  version: string;
  description: string;
  port: number;
  baseUrl: string;
  healthEndpoint: string;
  capabilities: string[];
  dependencies: string[];
  apiVersion: string;
}
```

### APIContract

```typescript
interface APIContract {
  id: string;
  version: string;
  provider: string;
  consumer: string;
  endpoints: ContractEndpoint[];
  events: ContractEvent[];
  schema: Record<string, any>;
  validation: ValidationRules;
  createdAt: Date;
  updatedAt: Date;
}
```

### AgentProgress

```typescript
interface AgentProgress {
  agentId: string;
  features: FeatureProgress[];
  tests: TestProgress;
  quality: QualityMetrics;
  integration: IntegrationProgress;
  lastUpdated: Date;
}
```

## Examples

### Complete Agent Implementation

```typescript
import {
  DevelopmentAgent,
  AgentMetadata,
  HealthStatus,
  AgentProgress,
  APIContract,
  ValidationResult,
  AgentEvent,
} from '@nexusgames/coordination';

class MyAgent implements DevelopmentAgent {
  metadata: AgentMetadata = {
    id: 'my-agent',
    name: 'My Agent',
    version: '1.0.0',
    description: 'My development agent',
    port: 8001,
    baseUrl: 'http://localhost:8001',
    healthEndpoint: '/health',
    capabilities: ['feature1', 'feature2'],
    dependencies: [],
    apiVersion: '1.0.0',
  };

  async start(): Promise<void> {
    // Start agent logic
  }

  async stop(): Promise<void> {
    // Stop agent logic
  }

  async getHealth(): Promise<HealthStatus> {
    return {
      agentId: this.metadata.id,
      status: 'healthy',
      timestamp: new Date(),
      uptime: process.uptime(),
      metrics: {
        responseTime: 50,
        errorRate: 0.001,
        requestCount: 1000,
      },
      dependencies: [],
    };
  }

  async getProgress(): Promise<AgentProgress> {
    return {
      agentId: this.metadata.id,
      features: [],
      tests: {
        unit: { total: 100, passing: 100, coverage: 85 },
        integration: { total: 50, passing: 50 },
        e2e: { total: 20, passing: 20 },
      },
      quality: {
        codeComplexity: 8,
        testCoverage: 85,
        documentationCoverage: 92,
        apiResponseTime: 75,
        errorRate: 0.005,
        lintIssues: 0,
        securityIssues: 0,
      },
      integration: {
        contractsCompliant: 5,
        contractsTotal: 5,
        integrationTestsPassing: true,
        eventPropagationWorking: true,
        crossServiceCommunication: 'working',
      },
      lastUpdated: new Date(),
    };
  }

  async validateContract(contract: APIContract): Promise<ValidationResult> {
    // Validate contract implementation
    return { valid: true, errors: [], warnings: [] };
  }

  async publishEvent(event: AgentEvent): Promise<void> {
    // Publish event to message bus
  }

  subscribe(eventName: string, handler: EventHandler): void {
    // Subscribe to events
  }
}
```

## Testing

```bash
npm test
```

## Building

```bash
npm run build
```

## License

MIT
