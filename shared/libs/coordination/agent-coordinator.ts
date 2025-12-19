import { EventEmitter } from 'events';
import {
  DevelopmentAgent,
  AgentMetadata,
  APIContract,
  HealthStatus,
  AgentProgress,
  CoordinationEventType,
  CoordinationEvent,
  AgentEvent,
} from './types';
import { DependencyGraphManager } from './dependency-graph';
import { ContractValidator } from './contract-validator';
import { SDKGenerator, GeneratedSDK } from './sdk-generator';

/**
 * Configuration for the coordinator
 */
export interface CoordinatorConfig {
  syncIntervalMs: number;
  healthCheckIntervalMs: number;
  enableAutoRecovery: boolean;
  enableMetrics: boolean;
  kafkaConfig?: {
    brokers: string[];
    clientId: string;
  };
  redisConfig?: {
    host: string;
    port: number;
  };
}

/**
 * Coordinates multiple development agents
 */
export class AgentCoordinator {
  private agents: Map<string, DevelopmentAgent>;
  private dependencyGraph: DependencyGraphManager;
  private contractValidator: ContractValidator;
  private sdkGenerator: SDKGenerator;
  private communicationBus: EventEmitter;
  private contracts: Map<string, APIContract>;
  private generatedSdks: Map<string, GeneratedSDK>;
  private config: CoordinatorConfig;
  private syncInterval?: NodeJS.Timeout;
  private healthCheckInterval?: NodeJS.Timeout;

  constructor(config: CoordinatorConfig) {
    this.agents = new Map();
    this.dependencyGraph = new DependencyGraphManager();
    this.contractValidator = new ContractValidator();
    this.sdkGenerator = new SDKGenerator({
      outputDir: './generated-sdk',
      language: 'typescript',
      includeTypes: true,
      includeExamples: true,
    });
    this.communicationBus = new EventEmitter();
    this.contracts = new Map();
    this.generatedSdks = new Map();
    this.config = config;
  }

  /**
   * Start the coordinator
   */
  async start(): Promise<void> {
    console.log('🚀 Starting Agent Coordinator...');

    // Setup communication bus handlers
    this.setupCommunicationBus();

    // Schedule daily sync meetings
    this.scheduleDailySync();

    // Setup continuous integration
    this.setupContinuousIntegration();

    // Monitor progress
    this.monitorProgress();

    console.log('✅ Agent Coordinator started');
  }

  /**
   * Stop the coordinator
   */
  async stop(): Promise<void> {
    console.log('🛑 Stopping Agent Coordinator...');

    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    // Stop all agents in proper order
    const shutdownOrder = this.dependencyGraph.getShutdownOrder();
    for (const agentId of shutdownOrder) {
      const agent = this.agents.get(agentId);
      if (agent) {
        await agent.stop();
      }
    }

    console.log('✅ Agent Coordinator stopped');
  }

  /**
   * Register a new agent
   */
  registerAgent(agent: DevelopmentAgent): void {
    this.agents.set(agent.metadata.id, agent);
    this.dependencyGraph.addAgent(agent.metadata);

    // Add dependencies to graph
    for (const depId of agent.metadata.dependencies) {
      this.dependencyGraph.addDependency({
        from: agent.metadata.id,
        to: depId,
        type: 'sync',
        required: true,
      });
    }

    // Emit event
    this.emitEvent({
      id: this.generateId(),
      type: CoordinationEventType.AGENT_STARTED,
      source: 'coordinator',
      timestamp: new Date(),
      data: { agentId: agent.metadata.id },
    });

    console.log(`📝 Registered agent: ${agent.metadata.name} (${agent.metadata.id})`);
  }

  /**
   * Unregister an agent
   */
  unregisterAgent(agentId: string): void {
    this.agents.delete(agentId);
    this.dependencyGraph.removeAgent(agentId);

    this.emitEvent({
      id: this.generateId(),
      type: CoordinationEventType.AGENT_STOPPED,
      source: 'coordinator',
      timestamp: new Date(),
      data: { agentId },
    });

    console.log(`🗑️  Unregistered agent: ${agentId}`);
  }

  /**
   * Register an API contract
   */
  async registerContract(contract: APIContract): Promise<void> {
    // Validate contract
    const validation = await this.contractValidator.validate(contract);
    if (!validation.valid) {
      throw new Error(
        `Contract validation failed: ${validation.errors.map((e) => e.message).join(', ')}`
      );
    }

    // Check for breaking changes if updating
    const existingContract = this.contracts.get(contract.id);
    if (existingContract) {
      const comparison = await this.contractValidator.compareContracts(
        existingContract,
        contract
      );
      if (!comparison.compatible) {
        console.warn(
          `⚠️  Breaking changes detected in contract ${contract.id}:`,
          comparison.breakingChanges
        );
      }
    }

    this.contracts.set(contract.id, contract);

    // Update dependency graph
    this.dependencyGraph.addDependency({
      from: contract.consumer,
      to: contract.provider,
      type: 'sync',
      required: true,
      contract: contract.id,
    });

    // Emit event
    this.emitEvent({
      id: this.generateId(),
      type: CoordinationEventType.CONTRACT_UPDATED,
      source: 'coordinator',
      timestamp: new Date(),
      data: { contractId: contract.id },
    });

    console.log(
      `📋 Registered contract: ${contract.id} (${contract.provider} -> ${contract.consumer})`
    );
  }

  /**
   * Handle integration point between agents
   */
  async handleIntegrationPoint(
    fromAgent: string,
    toAgent: string,
    contract: APIContract
  ): Promise<void> {
    console.log(`🔗 Handling integration: ${fromAgent} -> ${toAgent}`);

    try {
      // Validate contract
      await this.validateAPIContracts(contract);

      // Generate client SDK
      await this.generateSDK(contract);

      // Update documentation
      await this.updateDocumentation(contract);

      // Notify dependent agents
      await this.notifyAgents([fromAgent, toAgent], {
        type: 'integration.ready',
        contractId: contract.id,
      });

      this.emitEvent({
        id: this.generateId(),
        type: CoordinationEventType.INTEGRATION_SUCCESS,
        source: 'coordinator',
        timestamp: new Date(),
        data: { fromAgent, toAgent, contractId: contract.id },
      });

      console.log(`✅ Integration successful: ${fromAgent} -> ${toAgent}`);
    } catch (error) {
      this.emitEvent({
        id: this.generateId(),
        type: CoordinationEventType.INTEGRATION_FAILURE,
        source: 'coordinator',
        timestamp: new Date(),
        data: {
          fromAgent,
          toAgent,
          error: error instanceof Error ? error.message : String(error),
        },
      });

      console.error(`❌ Integration failed: ${fromAgent} -> ${toAgent}`, error);
      throw error;
    }
  }

  /**
   * Get health status of all agents
   */
  async getHealthStatus(): Promise<Map<string, HealthStatus>> {
    const healthMap = new Map<string, HealthStatus>();

    for (const [agentId, agent] of this.agents) {
      try {
        const health = await agent.getHealth();
        healthMap.set(agentId, health);
        this.dependencyGraph.updateAgentStatus(agentId, health.status);
      } catch (error) {
        console.error(`Failed to get health for agent ${agentId}:`, error);
        this.dependencyGraph.updateAgentStatus(agentId, 'down');
      }
    }

    return healthMap;
  }

  /**
   * Get progress of all agents
   */
  async getProgress(): Promise<Map<string, AgentProgress>> {
    const progressMap = new Map<string, AgentProgress>();

    for (const [agentId, agent] of this.agents) {
      try {
        const progress = await agent.getProgress();
        progressMap.set(agentId, progress);
      } catch (error) {
        console.error(`Failed to get progress for agent ${agentId}:`, error);
      }
    }

    return progressMap;
  }

  /**
   * Get overall system metrics
   */
  async getMetrics() {
    const health = await this.getHealthStatus();
    const progress = await this.getProgress();
    const graphStats = this.dependencyGraph.getStats();

    const totalFeatures = Array.from(progress.values()).reduce(
      (sum, p) => sum + p.features.length,
      0
    );
    const completedFeatures = Array.from(progress.values()).reduce(
      (sum, p) => sum + p.features.filter((f) => f.status === 'completed').length,
      0
    );

    const avgTestCoverage =
      Array.from(progress.values()).reduce(
        (sum, p) => sum + p.quality.testCoverage,
        0
      ) / progress.size;

    const allTestsPassing = Array.from(progress.values()).every(
      (p) =>
        p.tests.unit.passing === p.tests.unit.total &&
        p.tests.integration.passing === p.tests.integration.total
    );

    return {
      agents: graphStats,
      features: {
        total: totalFeatures,
        completed: completedFeatures,
        completionRate: totalFeatures > 0 ? completedFeatures / totalFeatures : 0,
      },
      quality: {
        avgTestCoverage,
        allTestsPassing,
        totalContracts: this.contracts.size,
      },
      health: {
        healthy: Array.from(health.values()).filter((h) => h.status === 'healthy').length,
        degraded: Array.from(health.values()).filter((h) => h.status === 'degraded')
          .length,
        down: Array.from(health.values()).filter((h) => h.status === 'down').length,
      },
    };
  }

  /**
   * Setup communication bus event handlers
   */
  private setupCommunicationBus(): void {
    this.communicationBus.on('agent.message', (event: AgentEvent) => {
      console.log(`📨 Agent message from ${event.source}:`, event.type);
    });

    this.communicationBus.on('contract.violation', (event: AgentEvent) => {
      console.error(`⚠️  Contract violation detected:`, event.data);
      this.emitEvent({
        id: this.generateId(),
        type: CoordinationEventType.CONTRACT_VIOLATED,
        source: 'coordinator',
        timestamp: new Date(),
        data: event.data,
      });
    });
  }

  /**
   * Schedule daily sync meetings
   */
  private scheduleDailySync(): void {
    this.syncInterval = setInterval(async () => {
      console.log('📅 Daily sync meeting started');

      const metrics = await this.getMetrics();
      console.log('📊 System Metrics:', metrics);

      this.emitEvent({
        id: this.generateId(),
        type: CoordinationEventType.SYNC_MEETING,
        source: 'coordinator',
        timestamp: new Date(),
        data: metrics,
      });
    }, this.config.syncIntervalMs);
  }

  /**
   * Setup continuous integration monitoring
   */
  private setupContinuousIntegration(): void {
    this.healthCheckInterval = setInterval(async () => {
      await this.getHealthStatus();

      // Validate all contracts
      for (const contract of this.contracts.values()) {
        await this.validateAPIContracts(contract);
      }
    }, this.config.healthCheckIntervalMs);
  }

  /**
   * Monitor progress of all agents
   */
  private monitorProgress(): void {
    setInterval(async () => {
      const progress = await this.getProgress();

      for (const [agentId, agentProgress] of progress) {
        const blockedFeatures = agentProgress.features.filter(
          (f) => f.status === 'blocked'
        );
        if (blockedFeatures.length > 0) {
          console.warn(
            `⚠️  Agent ${agentId} has ${blockedFeatures.length} blocked features`
          );
        }
      }

      this.emitEvent({
        id: this.generateId(),
        type: CoordinationEventType.PROGRESS_UPDATE,
        source: 'coordinator',
        timestamp: new Date(),
        data: { progress: Array.from(progress.entries()) },
      });
    }, 60000); // Every minute
  }

  /**
   * Validate API contracts
   */
  private async validateAPIContracts(contract: APIContract): Promise<void> {
    const result = await this.contractValidator.validate(contract);
    if (!result.valid) {
      throw new Error(
        `Contract ${contract.id} validation failed: ${result.errors.map((e) => e.message).join(', ')}`
      );
    }
  }

  /**
   * Generate SDK for contract
   */
  private async generateSDK(contract: APIContract): Promise<GeneratedSDK> {
    console.log(`🔧 Generating SDK for contract ${contract.id}`);

    try {
      const sdk = await this.sdkGenerator.generate(contract);
      this.generatedSdks.set(contract.id, sdk);

      this.emitEvent({
        id: this.generateId(),
        type: CoordinationEventType.CONTRACT_UPDATED,
        source: 'coordinator',
        timestamp: new Date(),
        data: {
          contractId: contract.id,
          sdkGenerated: true,
          files: sdk.files.map((f) => f.name),
        },
      });

      console.log(`✅ SDK generated for contract ${contract.id}:`, sdk.files.map((f) => f.name));
      return sdk;
    } catch (error) {
      console.error(`❌ Failed to generate SDK for contract ${contract.id}:`, error);
      throw error;
    }
  }

  /**
   * Get generated SDK for a contract
   */
  getGeneratedSDK(contractId: string): GeneratedSDK | undefined {
    return this.generatedSdks.get(contractId);
  }

  /**
   * Regenerate all SDKs
   */
  async regenerateAllSDKs(): Promise<Map<string, GeneratedSDK>> {
    console.log('🔄 Regenerating all SDKs...');

    for (const contract of this.contracts.values()) {
      try {
        await this.generateSDK(contract);
      } catch (error) {
        console.error(`Failed to regenerate SDK for ${contract.id}:`, error);
      }
    }

    console.log(`✅ Regenerated ${this.generatedSdks.size} SDKs`);
    return this.generatedSdks;
  }

  /**
   * Update documentation (placeholder)
   */
  private async updateDocumentation(contract: APIContract): Promise<void> {
    console.log(`📚 Updating documentation for contract ${contract.id}`);
    // TODO: Implement documentation generation
  }

  /**
   * Notify agents of events
   */
  private async notifyAgents(
    agentIds: string[],
    notification: { type: string; contractId: string }
  ): Promise<void> {
    for (const agentId of agentIds) {
      const agent = this.agents.get(agentId);
      if (agent) {
        await agent.publishEvent({
          id: this.generateId(),
          type: notification.type,
          source: 'coordinator',
          timestamp: new Date(),
          data: notification,
        });
      }
    }
  }

  /**
   * Emit coordination event
   */
  private emitEvent(event: CoordinationEvent): void {
    this.communicationBus.emit(event.type, event);
  }

  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Subscribe to coordination events
   */
  on(eventType: CoordinationEventType, handler: (event: CoordinationEvent) => void): void {
    this.communicationBus.on(eventType, handler);
  }

  /**
   * Get dependency graph for visualization
   */
  getDependencyGraph() {
    return this.dependencyGraph.export();
  }
}
