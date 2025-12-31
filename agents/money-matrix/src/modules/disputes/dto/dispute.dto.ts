import { IsString, IsEnum, IsOptional, IsNumber, IsBoolean, IsUUID, IsDate, Min, Max, IsArray } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DisputeStatus, DisputeType, DisputePriority, DisputeOutcome } from '../entities/dispute.entity';
import { EvidenceType, EvidenceSource } from '../entities/dispute-evidence.entity';
import { CommentType } from '../entities/dispute-comment.entity';

// Request DTOs

export class CreateDisputeDto {
  @ApiProperty()
  @IsUUID()
  transactionId: string;

  @ApiProperty()
  @IsUUID()
  playerId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  playerEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  playerName?: string;

  @ApiProperty({ enum: DisputeType })
  @IsEnum(DisputeType)
  type: DisputeType;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  disputedAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  metadata?: Record<string, any>;
}

export class UpdateStatusDto {
  @ApiProperty({ enum: DisputeStatus })
  @IsEnum(DisputeStatus)
  status: DisputeStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class AssignDisputeDto {
  @ApiProperty()
  @IsString()
  assignedTo: string;
}

export class EscalateDisputeDto {
  @ApiProperty()
  @IsString()
  escalatedTo: string;

  @ApiProperty()
  @IsString()
  reason: string;
}

export class ResolveDisputeDto {
  @ApiProperty({ enum: DisputeOutcome })
  @IsEnum(DisputeOutcome)
  outcome: DisputeOutcome;

  @ApiProperty()
  @IsString()
  resolutionNotes: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  refundAmount?: number;
}

export class DisputeFilterDto {
  @ApiPropertyOptional({ enum: DisputeStatus, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(DisputeStatus, { each: true })
  status?: DisputeStatus[];

  @ApiPropertyOptional({ enum: DisputeType })
  @IsOptional()
  @IsEnum(DisputeType)
  type?: DisputeType;

  @ApiPropertyOptional({ enum: DisputePriority })
  @IsOptional()
  @IsEnum(DisputePriority)
  priority?: DisputePriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  playerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assignedTo?: string;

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
  @IsBoolean()
  @Type(() => Boolean)
  slaBreached?: boolean;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  @Max(200)
  limit?: number;

  @ApiPropertyOptional({ default: 0, description: 'Offset for pagination' })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  offset?: number;

  @ApiPropertyOptional({ default: 0, description: 'Page number (0-indexed). Converted to offset internally.' })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  page?: number;
}

// Evidence DTOs

export class AddEvidenceDto {
  @ApiProperty({ enum: EvidenceType })
  @IsEnum(EvidenceType)
  type: EvidenceType;

  @ApiPropertyOptional({ enum: EvidenceSource })
  @IsOptional()
  @IsEnum(EvidenceSource)
  source?: EvidenceSource;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fileName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  filePath?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  fileSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fileUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isConfidential?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  metadata?: Record<string, any>;
}

export class VerifyEvidenceDto {
  @ApiProperty()
  @IsBoolean()
  isVerified: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  verificationNotes?: string;
}

// Comment DTOs

export class AddCommentDto {
  @ApiProperty({ enum: CommentType })
  @IsEnum(CommentType)
  type: CommentType;

  @ApiProperty()
  @IsString()
  content: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isVisibleToPlayer?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentCommentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachments?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  metadata?: Record<string, any>;
}

export class UpdateCommentDto {
  @ApiProperty()
  @IsString()
  content: string;
}

export class SendPlayerMessageDto {
  @ApiProperty()
  @IsString()
  content: string;
}

export class AddProviderCommunicationDto {
  @ApiProperty()
  @IsString()
  content: string;

  @ApiProperty({ enum: ['sent', 'received'] })
  @IsEnum(['sent', 'received'])
  direction: 'sent' | 'received';
}

// Response DTOs

export class DisputeSummaryDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  disputeReference: string;

  @ApiProperty()
  transactionId: string;

  @ApiProperty()
  playerId: string;

  @ApiProperty({ enum: DisputeType })
  type: DisputeType;

  @ApiProperty({ enum: DisputeStatus })
  status: DisputeStatus;

  @ApiProperty({ enum: DisputePriority })
  priority: DisputePriority;

  @ApiProperty()
  disputedAmount: number;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  assignedTo: string;

  @ApiProperty()
  slaBreached: boolean;

  @ApiProperty()
  slaDeadline: Date;

  @ApiProperty()
  createdAt: Date;
}

export class DisputeStatsDto {
  @ApiProperty()
  total: number;

  @ApiProperty()
  byStatus: Record<DisputeStatus, number>;

  @ApiProperty()
  byPriority: Record<DisputePriority, number>;

  @ApiProperty()
  byType: Record<DisputeType, number>;

  @ApiProperty()
  slaBreached: number;

  @ApiProperty()
  avgResolutionTimeHours: number;

  @ApiProperty()
  openDisputes: number;
}

export class SlaMetricsDto {
  @ApiProperty()
  totalDisputes: number;

  @ApiProperty()
  withinSla: number;

  @ApiProperty()
  breached: number;

  @ApiProperty()
  slaComplianceRate: number;

  @ApiProperty()
  avgResolutionTimeHours: number;

  @ApiProperty()
  currentAtRisk: number;
}
