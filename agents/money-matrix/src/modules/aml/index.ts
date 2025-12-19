/**
 * AML Transaction Monitoring Module
 * Exports for easy importing across the application
 */

// Module
export { AMLModule } from './aml.module';

// Service
export { AMLMonitoringService } from './services/aml-monitoring.service';

// Controller
export { AMLController } from './controllers/aml.controller';

// Entities
export { AMLAlert, AlertSeverity, AlertStatus } from './entities/aml-alert.entity';
export { PlayerRiskProfile, RiskLevel } from './entities/player-risk-profile.entity';
export { SARReport, SARStatus } from './entities/sar-report.entity';

// DTOs
export {
  AnalyzeTransactionDto,
  AMLAnalysisResponseDto,
  TransactionTypeForAML,
} from './dto/analyze-transaction.dto';
export {
  GetPlayerRiskScoreDto,
  PlayerRiskScoreResponseDto,
  VelocityMetricsResponseDto,
} from './dto/player-risk.dto';
export {
  FlagForReviewDto,
  GenerateSARDto,
  UpdateAlertStatusDto,
  GetAlertsDto,
} from './dto/alert.dto';

// Interfaces
export {
  AMLMonitoringService as IAMLMonitoringService,
  TransactionForAnalysis,
  AMLAnalysisResult,
  AMLFlag,
  PlayerRiskScore,
  RiskFactor,
  VelocityMetrics,
  VelocityPeriod,
  SARReport as ISARReport,
  AML_RULES,
  VELOCITY_THRESHOLDS,
  SMURFING_CONFIG,
  RAPID_WITHDRAWAL_CONFIG,
} from './interfaces/aml-monitoring.interface';
