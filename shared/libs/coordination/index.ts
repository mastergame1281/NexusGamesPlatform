/**
 * Agent Coordination Library
 * @version 1.0.1
 *
 * Provides tools for coordinating multiple development agents,
 * managing dependencies, validating contracts, and monitoring progress.
 */

// Types
export * from './types';

// Core Components
export { AgentCoordinator, CoordinatorConfig } from './agent-coordinator';
export { DependencyGraphManager } from './dependency-graph';
export { ContractValidator } from './contract-validator';
export {
  MetricsMonitor,
  MetricsThresholds,
  MetricsReport,
  MetricResult,
  MetricStatus,
  DEFAULT_THRESHOLDS,
} from './metrics-monitor';
