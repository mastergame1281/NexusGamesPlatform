import { QualityMetrics } from '../types';
import { MetricResult, MetricStatus, MetricsThresholds } from './types';

/**
 * Evaluates code quality metrics
 */
export class CodeQualityEvaluator {
  constructor(private thresholds: MetricsThresholds) {}

  /**
   * Evaluate all code quality metrics
   */
  evaluate(quality: QualityMetrics): MetricResult[] {
    return [
      this.evaluateTestCoverage(quality.testCoverage),
      this.evaluateCodeComplexity(quality.codeComplexity),
      this.evaluateDocumentationCoverage(quality.documentationCoverage),
      this.evaluateApiResponseTime(quality.apiResponseTime),
      this.evaluateErrorRate(quality.errorRate),
    ];
  }

  private evaluateTestCoverage(value: number): MetricResult {
    return {
      name: 'Test Coverage',
      value,
      threshold: this.thresholds.testCoverage,
      status: this.getStatus(value, this.thresholds.testCoverage, 'higher'),
      message: this.getMessage('Test coverage', value, this.thresholds.testCoverage, '%', 'higher'),
    };
  }

  private evaluateCodeComplexity(value: number): MetricResult {
    return {
      name: 'Code Complexity',
      value,
      threshold: this.thresholds.codeComplexity,
      status: this.getStatus(value, this.thresholds.codeComplexity, 'lower'),
      message: this.getMessage('Code complexity', value, this.thresholds.codeComplexity, '', 'lower'),
    };
  }

  private evaluateDocumentationCoverage(value: number): MetricResult {
    return {
      name: 'Documentation Coverage',
      value,
      threshold: this.thresholds.documentationCoverage,
      status: this.getStatus(value, this.thresholds.documentationCoverage, 'higher'),
      message: this.getMessage('Documentation coverage', value, this.thresholds.documentationCoverage, '%', 'higher'),
    };
  }

  private evaluateApiResponseTime(value: number): MetricResult {
    return {
      name: 'API Response Time',
      value,
      threshold: this.thresholds.apiResponseTime,
      status: this.getStatus(value, this.thresholds.apiResponseTime, 'lower'),
      message: this.getMessage('API response time', value, this.thresholds.apiResponseTime, 'ms', 'lower'),
    };
  }

  private evaluateErrorRate(value: number): MetricResult {
    return {
      name: 'Error Rate',
      value,
      threshold: this.thresholds.errorRate,
      status: this.getStatus(value, this.thresholds.errorRate, 'lower'),
      message: this.getMessage('Error rate', value, this.thresholds.errorRate, '', 'lower'),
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
}
