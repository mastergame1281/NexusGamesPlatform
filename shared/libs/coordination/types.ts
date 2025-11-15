import { EventEmitter } from 'events';

/**
 * Agent metadata and configuration
 */
export interface AgentMetadata {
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

/**
 * API Contract definition between agents
 */
export interface APIContract {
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

export interface ContractEndpoint {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  description: string;
  request?: {
    params?: Record<string, FieldSchema>;
    query?: Record<string, FieldSchema>;
    body?: Record<string, FieldSchema>;
    headers?: Record<string, FieldSchema>;
  };
  response: {
    status: number;
    body: Record<string, FieldSchema>;
    headers?: Record<string, string>;
  };
  examples: Array<{
    request: any;
    response: any;
  }>;
}

export interface ContractEvent {
  name: string;
  description: string;
  schema: Record<string, FieldSchema>;
  topic: string;
  required: boolean;
}

export interface FieldSchema {
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  required?: boolean;
  description?: string;
  enum?: any[];
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  items?: FieldSchema;
  properties?: Record<string, FieldSchema>;
}

export interface ValidationRules {
  strict: boolean;
  allowAdditionalProperties: boolean;
  requireExamples: boolean;
}

/**
 * Dependency graph for agent relationships
 */
export interface DependencyGraph {
  nodes: Map<string, DependencyNode>;
  edges: DependencyEdge[];
}

export interface DependencyNode {
  agentId: string;
  metadata: AgentMetadata;
  status: 'healthy' | 'degraded' | 'down';
  lastHealthCheck: Date;
}

export interface DependencyEdge {
  from: string;
  to: string;
  type: 'sync' | 'async' | 'event';
  required: boolean;
  contract?: string;
}

/**
 * Agent health status
 */
export interface HealthStatus {
  agentId: string;
  status: 'healthy' | 'degraded' | 'down';
  timestamp: Date;
  uptime: number;
  metrics: {
    responseTime: number;
    errorRate: number;
    requestCount: number;
    cpuUsage?: number;
    memoryUsage?: number;
  };
  dependencies: Array<{
    agentId: string;
    status: 'healthy' | 'degraded' | 'down';
  }>;
}

/**
 * Progress tracking for agent development
 */
export interface AgentProgress {
  agentId: string;
  features: FeatureProgress[];
  tests: TestProgress;
  quality: QualityMetrics;
  integration: IntegrationProgress;
  lastUpdated: Date;
}

export interface FeatureProgress {
  id: string;
  name: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'blocked';
  completion: number;
  userStories: Array<{
    id: string;
    description: string;
    completed: boolean;
    acceptanceCriteria: Array<{
      description: string;
      met: boolean;
    }>;
  }>;
}

export interface TestProgress {
  unit: {
    total: number;
    passing: number;
    coverage: number;
  };
  integration: {
    total: number;
    passing: number;
  };
  e2e: {
    total: number;
    passing: number;
  };
}

export interface QualityMetrics {
  codeComplexity: number;
  testCoverage: number;
  documentationCoverage: number;
  apiResponseTime: number;
  errorRate: number;
  lintIssues: number;
  securityIssues: number;
}

export interface IntegrationProgress {
  contractsCompliant: number;
  contractsTotal: number;
  integrationTestsPassing: boolean;
  eventPropagationWorking: boolean;
  crossServiceCommunication: 'working' | 'degraded' | 'failing';
}

/**
 * Development agent interface
 */
export interface DevelopmentAgent {
  metadata: AgentMetadata;
  health: HealthStatus;
  progress: AgentProgress;

  start(): Promise<void>;
  stop(): Promise<void>;
  getHealth(): Promise<HealthStatus>;
  getProgress(): Promise<AgentProgress>;
  validateContract(contract: APIContract): Promise<ValidationResult>;
  publishEvent(event: AgentEvent): Promise<void>;
  subscribe(eventName: string, handler: EventHandler): void;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  field: string;
  message: string;
  code: string;
  severity: 'error';
}

export interface ValidationWarning {
  field: string;
  message: string;
  code: string;
  severity: 'warning';
}

export interface AgentEvent {
  id: string;
  type: string;
  source: string;
  timestamp: Date;
  data: any;
  metadata?: Record<string, any>;
}

export type EventHandler = (event: AgentEvent) => Promise<void> | void;

/**
 * Coordination events
 */
export enum CoordinationEventType {
  AGENT_STARTED = 'agent.started',
  AGENT_STOPPED = 'agent.stopped',
  AGENT_HEALTH_CHANGED = 'agent.health.changed',
  CONTRACT_UPDATED = 'contract.updated',
  CONTRACT_VIOLATED = 'contract.violated',
  DEPENDENCY_ADDED = 'dependency.added',
  DEPENDENCY_REMOVED = 'dependency.removed',
  INTEGRATION_SUCCESS = 'integration.success',
  INTEGRATION_FAILURE = 'integration.failure',
  SYNC_MEETING = 'sync.meeting',
  PROGRESS_UPDATE = 'progress.update',
}

export interface CoordinationEvent extends AgentEvent {
  type: CoordinationEventType;
}
