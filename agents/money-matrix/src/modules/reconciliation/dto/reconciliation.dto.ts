import { IsString, IsEnum, IsOptional, IsDate, IsNumber, IsObject, Min, Max, IsBoolean, IsArray } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BatchStatus, BatchType, FileFormat } from '../entities/reconciliation-batch.entity';
import { DiscrepancyStatus, DiscrepancyType, DiscrepancySeverity, ResolutionType } from '../entities/discrepancy.entity';
import { RecordMatchStatus } from '../entities/reconciliation-record.entity';

// Batch DTOs
export class CreateBatchDto {
  @ApiProperty()
  @IsString()
  providerId: string;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  periodStart: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  periodEnd: Date;

  @ApiPropertyOptional({ enum: BatchType })
  @IsOptional()
  @IsEnum(BatchType)
  type?: BatchType;

  @ApiPropertyOptional({ enum: FileFormat })
  @IsOptional()
  @IsEnum(FileFormat)
  fileFormat?: FileFormat;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourceFileUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parserConfig?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tenantId?: string;
}

export class BatchFilterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  providerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tenantId?: string;

  @ApiPropertyOptional({ enum: BatchStatus })
  @IsOptional()
  @IsEnum(BatchStatus)
  status?: BatchStatus;

  @ApiPropertyOptional({ enum: BatchType })
  @IsOptional()
  @IsEnum(BatchType)
  type?: BatchType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  fromDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  toDate?: Date;

  @ApiPropertyOptional({ description: 'Page number (0-indexed)', default: 0 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit?: number;
}

// Discrepancy DTOs
export class DiscrepancyFilterDto {
  @ApiPropertyOptional({ enum: DiscrepancyStatus, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(DiscrepancyStatus, { each: true })
  status?: DiscrepancyStatus[];

  @ApiPropertyOptional({ enum: DiscrepancyType, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(DiscrepancyType, { each: true })
  type?: DiscrepancyType[];

  @ApiPropertyOptional({ enum: DiscrepancySeverity, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(DiscrepancySeverity, { each: true })
  severity?: DiscrepancySeverity[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  providerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tenantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assignedTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  batchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  fromDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  toDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  minAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  maxAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  overdue?: boolean;

  @ApiPropertyOptional({ description: 'Page number (0-indexed)', default: 0 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit?: number;
}

export class AssignDiscrepancyDto {
  @ApiProperty()
  @IsString()
  assignTo: string;

  @ApiProperty()
  @IsString()
  assignedBy: string;
}

export class UpdateDiscrepancyStatusDto {
  @ApiProperty({ enum: DiscrepancyStatus })
  @IsEnum(DiscrepancyStatus)
  status: DiscrepancyStatus;

  @ApiProperty()
  @IsString()
  updatedBy: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ResolveDiscrepancyDto {
  @ApiProperty({ enum: ResolutionType })
  @IsEnum(ResolutionType)
  resolutionType: ResolutionType;

  @ApiProperty()
  @IsString()
  resolutionNotes: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resolutionAmount?: string;

  @ApiProperty()
  @IsString()
  resolvedBy: string;
}

export class EscalateDiscrepancyDto {
  @ApiProperty()
  @IsString()
  escalatedBy: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  escalateTo?: string;

  @ApiProperty()
  @IsString()
  reason: string;
}

export class AddCommentDto {
  @ApiProperty()
  @IsString()
  comment: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;
}

export class AddEvidenceDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  url: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  uploadedBy: string;
}

export class ManualMatchDto {
  @ApiProperty()
  @IsString()
  internalRecordId: string;

  @ApiProperty()
  @IsString()
  externalRecordId: string;

  @ApiProperty()
  @IsString()
  matchedBy: string;
}

// Response DTOs
export class BatchSummaryDto {
  @ApiProperty()
  totalBatches: number;

  @ApiProperty()
  byStatus: Record<BatchStatus, number>;

  @ApiProperty()
  totalMatched: number;

  @ApiProperty()
  totalUnmatched: number;

  @ApiProperty()
  totalDiscrepancies: number;

  @ApiProperty()
  averageMatchRate: number;

  @ApiProperty()
  totalAmountReconciled: string;

  @ApiProperty()
  totalDifference: string;
}

export class DiscrepancyStatsDto {
  @ApiProperty()
  total: number;

  @ApiProperty()
  byStatus: Record<DiscrepancyStatus, number>;

  @ApiProperty()
  byType: Record<DiscrepancyType, number>;

  @ApiProperty()
  bySeverity: Record<DiscrepancySeverity, number>;

  @ApiProperty()
  overdue: number;

  @ApiProperty()
  totalAmountAtRisk: string;

  @ApiProperty()
  avgResolutionDays: number;

  @ApiProperty()
  resolvedToday: number;
}

export class ReconciliationReportDto {
  @ApiProperty()
  periodStart: Date;

  @ApiProperty()
  periodEnd: Date;

  @ApiProperty()
  batchSummary: BatchSummaryDto;

  @ApiProperty()
  discrepancyStats: DiscrepancyStatsDto;

  @ApiProperty()
  byProvider: Array<{
    providerId: string;
    providerName: string;
    batches: number;
    matchRate: number;
    discrepancies: number;
    amountDifference: string;
  }>;

  @ApiProperty()
  trends: {
    dailyMatchRates: Array<{ date: string; rate: number }>;
    dailyDiscrepancies: Array<{ date: string; count: number }>;
  };
}
