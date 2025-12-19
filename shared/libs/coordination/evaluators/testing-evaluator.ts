import { TestProgress, QualityMetrics } from '../types';
import { MetricResult, MetricStatus, MetricsThresholds } from './types';

/**
 * Evaluates testing metrics
 */
export class TestingEvaluator {
  constructor(private thresholds: MetricsThresholds) {}

  /**
   * Evaluate all testing metrics
   */
  evaluate(tests: TestProgress, quality: QualityMetrics): MetricResult[] {
    return [
      this.evaluateUnitTests(tests.unit),
      this.evaluateIntegrationTests(tests.integration),
      this.evaluateE2eTests(tests.e2e),
      this.evaluateTestCoverage(quality.testCoverage),
    ];
  }

  private evaluateUnitTests(unit: { total: number; passing: number }): MetricResult {
    const passRate = unit.total > 0 ? (unit.passing / unit.total) * 100 : 0;
    return {
      name: 'Unit Tests Pass Rate',
      value: passRate,
      threshold: 100,
      status: passRate === 100 ? 'excellent' : 'critical',
      message: `${unit.passing}/${unit.total} unit tests passing`,
    };
  }

  private evaluateIntegrationTests(integration: { total: number; passing: number }): MetricResult {
    const passRate = integration.total > 0 ? (integration.passing / integration.total) * 100 : 0;
    return {
      name: 'Integration Tests Pass Rate',
      value: passRate,
      threshold: this.thresholds.integrationTestPassRate,
      status: passRate === this.thresholds.integrationTestPassRate ? 'excellent' : 'critical',
      message: `${integration.passing}/${integration.total} integration tests passing`,
    };
  }

  private evaluateE2eTests(e2e: { total: number; passing: number }): MetricResult {
    const passRate = e2e.total > 0 ? (e2e.passing / e2e.total) * 100 : 0;
    let status: MetricStatus;

    if (passRate === 100) {
      status = 'excellent';
    } else if (e2e.total === 0) {
      status = 'good';
    } else {
      status = 'warning';
    }

    return {
      name: 'E2E Tests Pass Rate',
      value: passRate,
      threshold: 100,
      status,
      message: `${e2e.passing}/${e2e.total} E2E tests passing`,
    };
  }

  private evaluateTestCoverage(testCoverage: number): MetricResult {
    const status = this.getStatus(testCoverage, this.thresholds.testCoverage, 'higher');
    return {
      name: 'Test Coverage',
      value: testCoverage,
      threshold: this.thresholds.testCoverage,
      status,
      message: `Test coverage at ${testCoverage}%`,
    };
  }

  private getStatus(value: number, threshold: number, direction: 'higher' | 'lower'): MetricStatus {
    const diff = direction === 'higher' ? value - threshold : threshold - value;
    const percentage = (diff / threshold) * 100;

    if (percentage >= 0) return 'excellent';
    if (percentage >= -10) return 'good';
    if (percentage >= -20) return 'warning';
    return 'critical';
  }
}
