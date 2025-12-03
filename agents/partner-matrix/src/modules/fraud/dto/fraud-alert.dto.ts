import { IsString, IsOptional, IsEnum, IsInt, Min, Max, IsDateString, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum FraudAlertStatus {
  PENDING = 'PENDING',
  INVESTIGATING = 'INVESTIGATING',
  RESOLVED = 'RESOLVED',
  FALSE_POSITIVE = 'FALSE_POSITIVE',
  ESCALATED = 'ESCALATED',
}

export enum FraudAlertType {
  DUPLICATE_ACCOUNT = 'DUPLICATE_ACCOUNT',
  SUSPICIOUS_PATTERN = 'SUSPICIOUS_PATTERN',
  BONUS_ABUSE = 'BONUS_ABUSE',
  COLLUSION = 'COLLUSION',
  VELOCITY = 'VELOCITY',
  CLICK_FRAUD = 'CLICK_FRAUD',
  HIGH_STAKE = 'HIGH_STAKE',
  RAPID_BETTING = 'RAPID_BETTING',
  UNUSUAL_PATTERN = 'UNUSUAL_PATTERN',
}

export enum FraudSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export class ListFraudAlertsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  page?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: FraudAlertStatus })
  @IsOptional()
  @IsEnum(FraudAlertStatus)
  status?: FraudAlertStatus;

  @ApiPropertyOptional({ enum: FraudAlertType })
  @IsOptional()
  @IsEnum(FraudAlertType)
  type?: FraudAlertType;

  @ApiPropertyOptional({ enum: FraudSeverity })
  @IsOptional()
  @IsEnum(FraudSeverity)
  severity?: FraudSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  affiliateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  playerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
}

export class UpdateFraudAlertStatusDto {
  @ApiProperty({ enum: FraudAlertStatus })
  @IsEnum(FraudAlertStatus)
  status: FraudAlertStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resolution?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  actionTaken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assignedTo?: string;
}

export class VerifyTransactionDto {
  @ApiProperty()
  @IsUUID()
  alertId: string;

  @ApiProperty({ enum: ['APPROVE', 'BLOCK', 'FLAG'] })
  @IsEnum(['APPROVE', 'BLOCK', 'FLAG'])
  action: 'APPROVE' | 'BLOCK' | 'FLAG';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CreateFraudAlertDto {
  @ApiProperty({ enum: FraudAlertType })
  @IsEnum(FraudAlertType)
  type: FraudAlertType;

  @ApiProperty({ enum: FraudSeverity })
  @IsEnum(FraudSeverity)
  severity: FraudSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  affiliateId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  playerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transactionId?: string;

  @ApiProperty()
  @IsString()
  ipAddress: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  data?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  riskScore?: number;
}

export interface FraudAlertResponse {
  id: string;
  type: string;
  alertType: FraudAlertType | null;
  severity: string;
  severityLevel: FraudSeverity | null;
  status: FraudAlertStatus;
  affiliateId: string | null;
  playerId: string | null;
  transactionId: string | null;
  ipAddress: string;
  description: string;
  data: any;
  actionTaken: string | null;
  assignedTo: string | null;
  assignedAt: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolution: string | null;
  riskScore: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedFraudAlertsResponse {
  data: FraudAlertResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface FraudAlertStats {
  total: number;
  byStatus: Record<FraudAlertStatus, number>;
  bySeverity: Record<FraudSeverity, number>;
  byType: Record<string, number>;
  last24Hours: number;
  last7Days: number;
}
