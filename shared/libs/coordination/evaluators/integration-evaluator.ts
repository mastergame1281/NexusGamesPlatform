import { IntegrationProgress } from '../types';
import { MetricResult, MetricStatus } from './types';

/**
 * Evaluates integration metrics
 */
export class IntegrationEvaluator {
  /**
   * Evaluate all integration metrics
   */
  evaluate(integration: IntegrationProgress): MetricResult[] {
    return [
      this.evaluateContractCompliance(integration),
      this.evaluateIntegrationTests(integration),
      this.evaluateEventPropagation(integration),
      this.evaluateCrossServiceCommunication(integration),
    ];
  }

  private evaluateContractCompliance(integration: IntegrationProgress): MetricResult {
    const contractCompliance =
      integration.contractsTotal > 0
        ? (integration.contractsCompliant / integration.contractsTotal) * 100
        : 0;

    return {
      name: 'API Contract Compliance',
      value: contractCompliance,
      threshold: 100,
      status: contractCompliance === 100 ? 'excellent' : 'critical',
      message: `${integration.contractsCompliant}/${integration.contractsTotal} contracts compliant`,
    };
  }

  private evaluateIntegrationTests(integration: IntegrationProgress): MetricResult {
    return {
      name: 'Integration Tests',
      value: integration.integrationTestsPassing ? 100 : 0,
      threshold: 100,
      status: integration.integrationTestsPassing ? 'excellent' : 'critical',
      message: integration.integrationTestsPassing
        ? 'All integration tests passing'
        : 'Integration tests failing',
    };
  }

  private evaluateEventPropagation(integration: IntegrationProgress): MetricResult {
    return {
      name: 'Event Propagation',
      value: integration.eventPropagationWorking ? 100 : 0,
      threshold: 100,
      status: integration.eventPropagationWorking ? 'excellent' : 'critical',
      message: integration.eventPropagationWorking
        ? 'Event propagation working'
        : 'Event propagation issues',
    };
  }

  private evaluateCrossServiceCommunication(integration: IntegrationProgress): MetricResult {
    return {
      name: 'Cross-Service Communication',
      value: this.getCommunicationScore(integration.crossServiceCommunication),
      threshold: 100,
      status: this.getCommunicationStatus(integration.crossServiceCommunication),
      message: `Cross-service communication: ${integration.crossServiceCommunication}`,
    };
  }

  private getCommunicationScore(status: 'working' | 'degraded' | 'failing'): number {
    switch (status) {
      case 'working':
        return 100;
      case 'degraded':
        return 50;
      case 'failing':
        return 0;
    }
  }

  private getCommunicationStatus(status: 'working' | 'degraded' | 'failing'): MetricStatus {
    switch (status) {
      case 'working':
        return 'excellent';
      case 'degraded':
        return 'warning';
      case 'failing':
        return 'critical';
    }
  }
}
