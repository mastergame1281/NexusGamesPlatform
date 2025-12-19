import { AgentProgress } from './types';
import {
  MetricsThresholds,
  DEFAULT_THRESHOLDS,
  MetricStatus,
  MetricResult,
  MetricsReport,
} from './evaluators/types';
import { CodeQualityEvaluator } from './evaluators/code-quality-evaluator';
import { TestingEvaluator } from './evaluators/testing-evaluator';
import { IntegrationEvaluator } from './evaluators/integration-evaluator';
import { FeatureEvaluator } from './evaluators/feature-evaluator';

// Re-export types for backward compatibility
export {
  MetricsThresholds,
  DEFAULT_THRESHOLDS,
  MetricStatus,
  MetricResult,
  MetricsReport,
};

/**
 * Monitors agent metrics against success criteria
 * Refactored to use focused evaluators for each metric category
 */
export class MetricsMonitor {
  private thresholds: MetricsThresholds;
  private codeQualityEvaluator: CodeQualityEvaluator;
  private testingEvaluator: TestingEvaluator;
  private integrationEvaluator: IntegrationEvaluator;
  private featureEvaluator: FeatureEvaluator;

  constructor(thresholds: MetricsThresholds = DEFAULT_THRESHOLDS) {
    this.thresholds = thresholds;
    this.codeQualityEvaluator = new CodeQualityEvaluator(thresholds);
    this.testingEvaluator = new TestingEvaluator(thresholds);
    this.integrationEvaluator = new IntegrationEvaluator();
    this.featureEvaluator = new FeatureEvaluator();
  }

  /**
   * Evaluate agent progress against metrics
   */
  evaluate(progress: AgentProgress): MetricsReport {
    const codeQuality = this.codeQualityEvaluator.evaluate(progress.quality);
    const testing = this.testingEvaluator.evaluate(progress.tests, progress.quality);
    const integration = this.integrationEvaluator.evaluate(progress.integration);
    const features = this.featureEvaluator.evaluate(progress);

    const allMetrics = [...codeQuality, ...testing, ...integration, ...features];
    const overallStatus = this.determineOverallStatus(allMetrics);
    const recommendations = this.generateRecommendations(allMetrics);

    return {
      agentId: progress.agentId,
      timestamp: new Date(),
      overallStatus,
      codeQuality,
      testing,
      integration,
      features,
      passed: this.checkIfPassed(allMetrics),
      recommendations,
    };
  }

  /**
   * Determine overall status from all metrics
   */
  private determineOverallStatus(metrics: MetricResult[]): MetricStatus {
    if (metrics.some((m) => m.status === 'critical')) return 'critical';
    if (metrics.some((m) => m.status === 'warning')) return 'warning';
    if (metrics.every((m) => m.status === 'excellent')) return 'excellent';
    return 'good';
  }

  /**
   * Check if all critical metrics are passed
   */
  private checkIfPassed(metrics: MetricResult[]): boolean {
    return !metrics.some((m) => m.status === 'critical');
  }

  /**
   * Generate recommendations based on failing metrics
   */
  private generateRecommendations(metrics: MetricResult[]): string[] {
    const recommendations: string[] = [];

    for (const metric of metrics) {
      if (metric.status === 'critical' || metric.status === 'warning') {
        const recommendation = this.getRecommendation(metric);
        if (recommendation) {
          recommendations.push(recommendation);
        }
      }
    }

    return recommendations;
  }

  /**
   * Get recommendation for a specific metric
   */
  private getRecommendation(metric: MetricResult): string | null {
    switch (metric.name) {
      case 'Test Coverage':
        return `Increase test coverage to ${this.thresholds.testCoverage}% (current: ${metric.value}%)`;
      case 'Code Complexity':
        return `Reduce code complexity to ${this.thresholds.codeComplexity} or below (current: ${metric.value})`;
      case 'Documentation Coverage':
        return `Improve documentation coverage to ${this.thresholds.documentationCoverage}% (current: ${metric.value}%)`;
      case 'API Response Time':
        return `Optimize API response time to ${this.thresholds.apiResponseTime}ms or below (current: ${metric.value}ms)`;
      case 'Unit Tests Pass Rate':
      case 'Integration Tests Pass Rate':
      case 'E2E Tests Pass Rate':
        return `Fix failing ${metric.name.toLowerCase()}`;
      case 'API Contract Compliance':
        return 'Ensure all API contracts are compliant';
      case 'Blocked Features':
        return `Unblock ${metric.value} blocked features`;
      default:
        return null;
    }
  }

  /**
   * Generate metrics summary report
   */
  generateSummaryReport(report: MetricsReport): string {
    const statusEmoji = {
      excellent: '🟢',
      good: '🟡',
      warning: '🟠',
      critical: '🔴',
    };

    let summary = `\n${statusEmoji[report.overallStatus]} Agent: ${report.agentId}\n`;
    summary += `Status: ${report.overallStatus.toUpperCase()}\n`;
    summary += `Passed: ${report.passed ? 'YES' : 'NO'}\n\n`;

    summary += '📊 Code Quality:\n';
    for (const metric of report.codeQuality) {
      summary += `  ${statusEmoji[metric.status]} ${metric.message}\n`;
    }

    summary += '\n🧪 Testing:\n';
    for (const metric of report.testing) {
      summary += `  ${statusEmoji[metric.status]} ${metric.message}\n`;
    }

    summary += '\n🔗 Integration:\n';
    for (const metric of report.integration) {
      summary += `  ${statusEmoji[metric.status]} ${metric.message}\n`;
    }

    summary += '\n✨ Features:\n';
    for (const metric of report.features) {
      summary += `  ${statusEmoji[metric.status]} ${metric.message}\n`;
    }

    if (report.recommendations.length > 0) {
      summary += '\n💡 Recommendations:\n';
      for (const rec of report.recommendations) {
        summary += `  - ${rec}\n`;
      }
    }

    return summary;
  }
}
