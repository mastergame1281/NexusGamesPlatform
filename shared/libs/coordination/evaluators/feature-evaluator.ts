import { AgentProgress, FeatureProgress } from '../types';
import { MetricResult, MetricStatus } from './types';

/**
 * Evaluates feature completion metrics
 */
export class FeatureEvaluator {
  /**
   * Evaluate all feature metrics
   */
  evaluate(progress: AgentProgress): MetricResult[] {
    return [
      this.evaluateFeatureCompletion(progress.features),
      this.evaluateUserStories(progress.features),
      this.evaluateBlockedFeatures(progress.features),
    ];
  }

  private evaluateFeatureCompletion(features: FeatureProgress[]): MetricResult {
    const totalFeatures = features.length;
    const completedFeatures = features.filter((f) => f.status === 'completed').length;
    const completionRate = totalFeatures > 0 ? (completedFeatures / totalFeatures) * 100 : 0;

    let status: MetricStatus;
    if (completionRate === 100) {
      status = 'excellent';
    } else if (completionRate >= 80) {
      status = 'good';
    } else {
      status = 'warning';
    }

    return {
      name: 'Feature Completion',
      value: completionRate,
      threshold: 100,
      status,
      message: `${completedFeatures}/${totalFeatures} features completed`,
    };
  }

  private evaluateUserStories(features: FeatureProgress[]): MetricResult {
    const totalUserStories = features.reduce((sum, f) => sum + f.userStories.length, 0);
    const completedUserStories = features.reduce(
      (sum, f) => sum + f.userStories.filter((us) => us.completed).length,
      0
    );
    const userStoryRate = totalUserStories > 0 ? (completedUserStories / totalUserStories) * 100 : 0;

    let status: MetricStatus;
    if (userStoryRate === 100) {
      status = 'excellent';
    } else if (userStoryRate >= 80) {
      status = 'good';
    } else {
      status = 'warning';
    }

    return {
      name: 'User Stories Completed',
      value: userStoryRate,
      threshold: 100,
      status,
      message: `${completedUserStories}/${totalUserStories} user stories completed`,
    };
  }

  private evaluateBlockedFeatures(features: FeatureProgress[]): MetricResult {
    const blockedFeatures = features.filter((f) => f.status === 'blocked').length;

    let status: MetricStatus;
    if (blockedFeatures === 0) {
      status = 'excellent';
    } else if (blockedFeatures <= 2) {
      status = 'warning';
    } else {
      status = 'critical';
    }

    return {
      name: 'Blocked Features',
      value: blockedFeatures,
      threshold: 0,
      status,
      message: blockedFeatures === 0 ? 'No blocked features' : `${blockedFeatures} features blocked`,
    };
  }
}
