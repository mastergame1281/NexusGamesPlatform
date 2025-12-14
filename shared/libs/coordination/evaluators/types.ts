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
