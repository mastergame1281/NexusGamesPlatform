import {
  AgentProgress,
  QualityMetrics,
  TestProgress,
  IntegrationProgress,
} from './types';

/**
 * Success metrics thresholds
 */
export interface MetricsThresholds {
  testCoverage: number;
  codeComplexity: number;
  documentationCoverage: number;
  apiResponseTime: number;
  errorRate: number;
  integrationTestPassRate: number;
}

/**
 * Default thresholds based on requirements
 */
export const DEFAULT_THRESHOLDS: MetricsThresholds = {
  testCoverage: 80,
  codeComplexity: 10,
  documentationCoverage: 90,
  apiResponseTime: 100,
  errorRate: 0.01,
  integrationTestPassRate: 100,
};

/**
 * Metrics status
 */
export type MetricStatus = 'excellent' | 'good' | 'warning' | 'critical';

/**
 * Individual metric result
 */
export interface MetricResult {
  name: string;
  value: number;
  threshold: number;
  status: MetricStatus;
  message: string;
}

/**
 * Overall metrics report
 */
export interface MetricsReport {
  agentId: string;
  timestamp: Date;
  overallStatus: MetricStatus;
  codeQuality: MetricResult[];
  testing: MetricResult[];
  integration: MetricResult[];
  features: MetricResult[];
  passed: boolean;
  recommendations: string[];
}

/**
 * Monitors agent metrics against success criteria
 */
export class MetricsMonitor {
  private thresholds: MetricsThresholds;

  constructor(thresholds: MetricsThresholds = DEFAULT_THRESHOLDS) {
    this.thresholds = thresholds;
  }

  /**
   * Evaluate agent progress against metrics
   */
  evaluate(progress: AgentProgress): MetricsReport {
    const codeQuality = this.evaluateCodeQuality(progress.quality);
    const testing = this.evaluateTesting(progress.tests, progress.quality);
    const integration = this.evaluateIntegration(progress.integration);
    const features = this.evaluateFeatures(progress);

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
   * Evaluate code quality metrics
   */
  private evaluateCodeQuality(quality: QualityMetrics): MetricResult[] {
    return [
      {
        name: 'Test Coverage',
        value: quality.testCoverage,
        threshold: this.thresholds.testCoverage,
        status: this.getStatus(
          quality.testCoverage,
          this.thresholds.testCoverage,
          'higher'
        ),
        message: this.getMessage(
          'Test coverage',
          quality.testCoverage,
          this.thresholds.testCoverage,
          '%',
          'higher'
        ),
      },
      {
        name: 'Code Complexity',
        value: quality.codeComplexity,
        threshold: this.thresholds.codeComplexity,
        status: this.getStatus(
          quality.codeComplexity,
          this.thresholds.codeComplexity,
          'lower'
        ),
        message: this.getMessage(
          'Code complexity',
          quality.codeComplexity,
          this.thresholds.codeComplexity,
          '',
          'lower'
        ),
      },
      {
        name: 'Documentation Coverage',
        value: quality.documentationCoverage,
        threshold: this.thresholds.documentationCoverage,
        status: this.getStatus(
          quality.documentationCoverage,
          this.thresholds.documentationCoverage,
          'higher'
        ),
        message: this.getMessage(
          'Documentation coverage',
          quality.documentationCoverage,
          this.thresholds.documentationCoverage,
          '%',
          'higher'
        ),
      },
      {
        name: 'API Response Time',
        value: quality.apiResponseTime,
        threshold: this.thresholds.apiResponseTime,
        status: this.getStatus(
          quality.apiResponseTime,
          this.thresholds.apiResponseTime,
          'lower'
        ),
        message: this.getMessage(
          'API response time',
          quality.apiResponseTime,
          this.thresholds.apiResponseTime,
          'ms',
          'lower'
        ),
      },
      {
        name: 'Error Rate',
        value: quality.errorRate,
        threshold: this.thresholds.errorRate,
        status: this.getStatus(quality.errorRate, this.thresholds.errorRate, 'lower'),
        message: this.getMessage(
          'Error rate',
          quality.errorRate,
          this.thresholds.errorRate,
          '',
          'lower'
        ),
      },
    ];
  }

  /**
   * Evaluate testing metrics
   */
  private evaluateTesting(tests: TestProgress, quality: QualityMetrics): MetricResult[] {
    const unitPassRate =
      tests.unit.total > 0 ? (tests.unit.passing / tests.unit.total) * 100 : 0;
    const integrationPassRate =
      tests.integration.total > 0
        ? (tests.integration.passing / tests.integration.total) * 100
        : 0;
    const e2ePassRate =
      tests.e2e.total > 0 ? (tests.e2e.passing / tests.e2e.total) * 100 : 0;

    return [
      {
        name: 'Unit Tests Pass Rate',
        value: unitPassRate,
        threshold: 100,
        status: unitPassRate === 100 ? 'excellent' : 'critical',
        message: `${tests.unit.passing}/${tests.unit.total} unit tests passing`,
      },
      {
        name: 'Integration Tests Pass Rate',
        value: integrationPassRate,
        threshold: this.thresholds.integrationTestPassRate,
        status:
          integrationPassRate === this.thresholds.integrationTestPassRate
            ? 'excellent'
            : 'critical',
        message: `${tests.integration.passing}/${tests.integration.total} integration tests passing`,
      },
      {
        name: 'E2E Tests Pass Rate',
        value: e2ePassRate,
        threshold: 100,
        status: e2ePassRate === 100 ? 'excellent' : tests.e2e.total === 0 ? 'good' : 'warning',
        message: `${tests.e2e.passing}/${tests.e2e.total} E2E tests passing`,
      },
      {
        name: 'Test Coverage',
        value: quality.testCoverage,
        threshold: this.thresholds.testCoverage,
        status: this.getStatus(
          quality.testCoverage,
          this.thresholds.testCoverage,
          'higher'
        ),
        message: `Test coverage at ${quality.testCoverage}%`,
      },
    ];
  }

  /**
   * Evaluate integration metrics
   */
  private evaluateIntegration(integration: IntegrationProgress): MetricResult[] {
    const contractCompliance =
      integration.contractsTotal > 0
        ? (integration.contractsCompliant / integration.contractsTotal) * 100
        : 0;

    return [
      {
        name: 'API Contract Compliance',
        value: contractCompliance,
        threshold: 100,
        status: contractCompliance === 100 ? 'excellent' : 'critical',
        message: `${integration.contractsCompliant}/${integration.contractsTotal} contracts compliant`,
      },
      {
        name: 'Integration Tests',
        value: integration.integrationTestsPassing ? 100 : 0,
        threshold: 100,
        status: integration.integrationTestsPassing ? 'excellent' : 'critical',
        message: integration.integrationTestsPassing
          ? 'All integration tests passing'
          : 'Integration tests failing',
      },
      {
        name: 'Event Propagation',
        value: integration.eventPropagationWorking ? 100 : 0,
        threshold: 100,
        status: integration.eventPropagationWorking ? 'excellent' : 'critical',
        message: integration.eventPropagationWorking
          ? 'Event propagation working'
          : 'Event propagation issues',
      },
      {
        name: 'Cross-Service Communication',
        value: this.getCommunicationScore(integration.crossServiceCommunication),
        threshold: 100,
        status: this.getCommunicationStatus(integration.crossServiceCommunication),
        message: `Cross-service communication: ${integration.crossServiceCommunication}`,
      },
    ];
  }

  /**
   * Evaluate feature completion
   */
  private evaluateFeatures(progress: AgentProgress): MetricResult[] {
    const totalFeatures = progress.features.length;
    const completedFeatures = progress.features.filter(
      (f) => f.status === 'completed'
    ).length;
    const blockedFeatures = progress.features.filter((f) => f.status === 'blocked').length;

    const completionRate = totalFeatures > 0 ? (completedFeatures / totalFeatures) * 100 : 0;

    const totalUserStories = progress.features.reduce(
      (sum, f) => sum + f.userStories.length,
      0
    );
    const completedUserStories = progress.features.reduce(
      (sum, f) => sum + f.userStories.filter((us) => us.completed).length,
      0
    );
    const userStoryRate =
      totalUserStories > 0 ? (completedUserStories / totalUserStories) * 100 : 0;

    return [
      {
        name: 'Feature Completion',
        value: completionRate,
        threshold: 100,
        status: completionRate === 100 ? 'excellent' : completionRate >= 80 ? 'good' : 'warning',
        message: `${completedFeatures}/${totalFeatures} features completed`,
      },
      {
        name: 'User Stories Completed',
        value: userStoryRate,
        threshold: 100,
        status: userStoryRate === 100 ? 'excellent' : userStoryRate >= 80 ? 'good' : 'warning',
        message: `${completedUserStories}/${totalUserStories} user stories completed`,
      },
      {
        name: 'Blocked Features',
        value: blockedFeatures,
        threshold: 0,
        status: blockedFeatures === 0 ? 'excellent' : blockedFeatures <= 2 ? 'warning' : 'critical',
        message:
          blockedFeatures === 0 ? 'No blocked features' : `${blockedFeatures} features blocked`,
      },
    ];
  }

  /**
   * Get metric status based on value and threshold
   */
  private getStatus(
    value: number,
    threshold: number,
    direction: 'higher' | 'lower'
  ): MetricStatus {
    const diff = direction === 'higher' ? value - threshold : threshold - value;
    const percentage = (diff / threshold) * 100;

    if (percentage >= 0) return 'excellent';
    if (percentage >= -10) return 'good';
    if (percentage >= -20) return 'warning';
    return 'critical';
  }

  /**
   * Generate status message
   */
  private getMessage(
    name: string,
    value: number,
    threshold: number,
    unit: string,
    direction: 'higher' | 'lower'
  ): string {
    const meets = direction === 'higher' ? value >= threshold : value <= threshold;
    const status = meets ? '✓' : '✗';
    return `${status} ${name}: ${value}${unit} (threshold: ${direction === 'higher' ? '≥' : '≤'}${threshold}${unit})`;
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
        switch (metric.name) {
          case 'Test Coverage':
            recommendations.push(
              `Increase test coverage to ${this.thresholds.testCoverage}% (current: ${metric.value}%)`
            );
            break;
          case 'Code Complexity':
            recommendations.push(
              `Reduce code complexity to ${this.thresholds.codeComplexity} or below (current: ${metric.value})`
            );
            break;
          case 'Documentation Coverage':
            recommendations.push(
              `Improve documentation coverage to ${this.thresholds.documentationCoverage}% (current: ${metric.value}%)`
            );
            break;
          case 'API Response Time':
            recommendations.push(
              `Optimize API response time to ${this.thresholds.apiResponseTime}ms or below (current: ${metric.value}ms)`
            );
            break;
          case 'Unit Tests Pass Rate':
          case 'Integration Tests Pass Rate':
          case 'E2E Tests Pass Rate':
            recommendations.push(`Fix failing ${metric.name.toLowerCase()}`);
            break;
          case 'API Contract Compliance':
            recommendations.push('Ensure all API contracts are compliant');
            break;
          case 'Blocked Features':
            recommendations.push(`Unblock ${metric.value} blocked features`);
            break;
        }
      }
    }

    return recommendations;
  }

  /**
   * Get communication score
   */
  private getCommunicationScore(
    status: 'working' | 'degraded' | 'failing'
  ): number {
    switch (status) {
      case 'working':
        return 100;
      case 'degraded':
        return 50;
      case 'failing':
        return 0;
    }
  }

  /**
   * Get communication status
   */
  private getCommunicationStatus(
    status: 'working' | 'degraded' | 'failing'
  ): MetricStatus {
    switch (status) {
      case 'working':
        return 'excellent';
      case 'degraded':
        return 'warning';
      case 'failing':
        return 'critical';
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
