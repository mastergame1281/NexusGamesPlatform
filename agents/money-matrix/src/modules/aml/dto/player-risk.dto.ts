import { IsString } from 'class-validator';

export class GetPlayerRiskScoreDto {
  @IsString()
  playerId: string;

  @IsString()
  tenantId: string;
}

export class PlayerRiskScoreResponseDto {
  playerId: string;
  tenantId: string;
  overallScore: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  factors: Array<{
    name: string;
    weight: number;
    score: number;
    description: string;
  }>;
  lastUpdated: Date;
}

export class VelocityMetricsResponseDto {
  playerId: string;
  tenantId: string;
  periods: {
    hourly: {
      depositCount: number;
      depositAmount: number;
      withdrawalCount: number;
      withdrawalAmount: number;
      threshold?: number;
      breached?: boolean;
    };
    daily: {
      depositCount: number;
      depositAmount: number;
      withdrawalCount: number;
      withdrawalAmount: number;
      threshold?: number;
      breached?: boolean;
    };
    weekly: {
      depositCount: number;
      depositAmount: number;
      withdrawalCount: number;
      withdrawalAmount: number;
      threshold?: number;
      breached?: boolean;
    };
    monthly: {
      depositCount: number;
      depositAmount: number;
      withdrawalCount: number;
      withdrawalAmount: number;
      threshold?: number;
      breached?: boolean;
    };
  };
  anomalies: string[];
  isAnomalous: boolean;
}
