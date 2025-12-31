import { IsString, IsEnum, IsOptional, IsArray, IsNumber, IsDate, IsBoolean, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ApprovalStatus,
  ApprovalTier,
  RejectionReason,
} from '../entities/withdrawal-approval.entity';

export class ApproveWithdrawalDto {
  @ApiProperty({ description: 'ID of the user approving' })
  @IsString()
  approvedBy: string;

  @ApiPropertyOptional({ description: 'Optional comment' })
  @IsOptional()
  @IsString()
  comment?: string;
}

export class RejectWithdrawalDto {
  @ApiProperty({ description: 'ID of the user rejecting' })
  @IsString()
  rejectedBy: string;

  @ApiProperty({ enum: RejectionReason })
  @IsEnum(RejectionReason)
  reason: RejectionReason;

  @ApiPropertyOptional({ description: 'Detailed rejection reason' })
  @IsOptional()
  @IsString()
  details?: string;

  @ApiPropertyOptional({ description: 'Optional comment' })
  @IsOptional()
  @IsString()
  comment?: string;
}

export class EscalateWithdrawalDto {
  @ApiProperty({ description: 'ID of the user escalating' })
  @IsString()
  escalatedBy: string;

  @ApiPropertyOptional({ description: 'ID of user to escalate to' })
  @IsOptional()
  @IsString()
  escalateTo?: string;

  @ApiProperty({ description: 'Reason for escalation' })
  @IsString()
  reason: string;
}

export class AssignWithdrawalDto {
  @ApiProperty({ description: 'ID of user to assign to' })
  @IsString()
  assignTo: string;

  @ApiProperty({ description: 'ID of user making assignment' })
  @IsString()
  assignedBy: string;
}

export class AddCommentDto {
  @ApiProperty({ description: 'Comment text' })
  @IsString()
  comment: string;

  @ApiPropertyOptional({ description: 'Whether comment is internal only', default: true })
  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;
}

export class ApprovalQueueFilterDto {
  @ApiPropertyOptional({ enum: ApprovalStatus, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(ApprovalStatus, { each: true })
  status?: ApprovalStatus[];

  @ApiPropertyOptional({ enum: ApprovalTier, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(ApprovalTier, { each: true })
  tier?: ApprovalTier[];

  @ApiPropertyOptional({ description: 'Assigned reviewer ID' })
  @IsOptional()
  @IsString()
  assignedTo?: string;

  @ApiPropertyOptional({ description: 'Tenant ID' })
  @IsOptional()
  @IsString()
  tenantId?: string;

  @ApiPropertyOptional({ description: 'User/Player ID' })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional({ description: 'Minimum amount' })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  minAmount?: number;

  @ApiPropertyOptional({ description: 'Maximum amount' })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  maxAmount?: number;

  @ApiPropertyOptional({ description: 'Currency' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: 'From date' })
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  fromDate?: Date;

  @ApiPropertyOptional({ description: 'To date' })
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  toDate?: Date;

  @ApiPropertyOptional({ description: 'Filter for overdue SLA only' })
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  overdueSla?: boolean;

  @ApiPropertyOptional({ description: 'Page number (0-indexed)', default: 0 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  page?: number;

  @ApiPropertyOptional({ description: 'Items per page', default: 20 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit?: number;
}

export class TriggeredRuleDto {
  @ApiProperty()
  ruleId: string;

  @ApiProperty()
  ruleName: string;

  @ApiProperty()
  ruleType: string;

  @ApiProperty()
  action: string;

  @ApiProperty()
  reason: string;
}

export class RiskFactorDto {
  @ApiProperty()
  factor: string;

  @ApiProperty()
  weight: number;

  @ApiProperty()
  score: number;

  @ApiProperty()
  details: string;
}

export class RiskAssessmentDto {
  @ApiProperty({ enum: ['low', 'medium', 'high', 'critical'] })
  overallRisk: 'low' | 'medium' | 'high' | 'critical';

  @ApiProperty({ type: [RiskFactorDto] })
  factors: RiskFactorDto[];

  @ApiProperty()
  recommendation: string;
}

export class CommentDto {
  @ApiProperty()
  userId: string;

  @ApiProperty()
  userName: string;

  @ApiProperty()
  comment: string;

  @ApiProperty()
  timestamp: Date;

  @ApiProperty()
  isInternal: boolean;
}

export class AuditTrailEntryDto {
  @ApiProperty()
  action: string;

  @ApiProperty()
  performedBy: string;

  @ApiProperty()
  performedAt: Date;

  @ApiPropertyOptional()
  previousStatus?: string;

  @ApiPropertyOptional()
  newStatus?: string;

  @ApiPropertyOptional()
  details?: Record<string, any>;
}

export class PlayerHistoryDto {
  @ApiProperty()
  totalWithdrawals: number;

  @ApiProperty()
  totalWithdrawalAmount: string;

  @ApiProperty()
  successfulWithdrawals: number;

  @ApiProperty()
  rejectedWithdrawals: number;

  @ApiPropertyOptional()
  firstWithdrawalDate?: Date;

  @ApiPropertyOptional()
  lastWithdrawalDate?: Date;

  @ApiProperty()
  averageWithdrawalAmount: string;
}

export class WithdrawalApprovalResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  transactionId: string;

  @ApiProperty()
  userId: string;

  @ApiPropertyOptional()
  tenantId?: string;

  @ApiProperty({ enum: ApprovalStatus })
  status: ApprovalStatus;

  @ApiProperty({ enum: ApprovalTier })
  tier: ApprovalTier;

  @ApiProperty()
  amount: string;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  paymentMethod: string;

  @ApiPropertyOptional()
  fraudScore?: number;

  @ApiPropertyOptional()
  kycLevel?: string;

  @ApiPropertyOptional()
  accountAgeDays?: number;

  @ApiProperty({ type: [TriggeredRuleDto] })
  triggeredRules: TriggeredRuleDto[];

  @ApiProperty()
  triggeredRuleCount: number;

  @ApiProperty({ type: RiskAssessmentDto })
  riskAssessment: RiskAssessmentDto;

  @ApiPropertyOptional()
  assignedTo?: string;

  @ApiPropertyOptional()
  assignedAt?: Date;

  @ApiPropertyOptional()
  reviewedBy?: string;

  @ApiPropertyOptional()
  reviewedAt?: Date;

  @ApiPropertyOptional()
  approvedBy?: string;

  @ApiPropertyOptional()
  approvedAt?: Date;

  @ApiPropertyOptional()
  rejectedBy?: string;

  @ApiPropertyOptional()
  rejectedAt?: Date;

  @ApiPropertyOptional({ enum: RejectionReason })
  rejectionReason?: RejectionReason;

  @ApiPropertyOptional()
  rejectionDetails?: string;

  @ApiProperty({ type: [CommentDto] })
  comments: CommentDto[];

  @ApiPropertyOptional()
  slaDeadline?: Date;

  @ApiPropertyOptional()
  escalatedAt?: Date;

  @ApiPropertyOptional()
  escalatedTo?: string;

  @ApiPropertyOptional()
  escalationReason?: string;

  @ApiProperty()
  priority: number;

  @ApiProperty({ type: PlayerHistoryDto })
  playerHistory: PlayerHistoryDto;

  @ApiProperty({ type: [AuditTrailEntryDto] })
  auditTrail: AuditTrailEntryDto[];

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ApprovalQueueStatsDto {
  @ApiProperty()
  total: number;

  @ApiProperty()
  byStatus: Record<ApprovalStatus, number>;

  @ApiProperty()
  byTier: Record<ApprovalTier, number>;

  @ApiProperty()
  overdueSla: number;

  @ApiProperty()
  avgProcessingTimeMinutes: number;

  @ApiProperty()
  todayApproved: number;

  @ApiProperty()
  todayRejected: number;
}

export class PaginatedApprovalsDto {
  @ApiProperty({ type: [WithdrawalApprovalResponseDto] })
  items: WithdrawalApprovalResponseDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  pages: number;
}
