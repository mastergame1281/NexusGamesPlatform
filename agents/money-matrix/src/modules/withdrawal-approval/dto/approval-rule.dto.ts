import { IsString, IsEnum, IsNumber, IsOptional, IsArray, IsBoolean, IsObject, ValidateNested, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ApprovalRuleType,
  ApprovalRuleAction,
  ComparisonOperator,
} from '../entities/approval-rule.entity';

export class RuleConditionDto {
  @ApiProperty({ description: 'Field to evaluate' })
  @IsString()
  field: string;

  @ApiProperty({ enum: ComparisonOperator })
  @IsEnum(ComparisonOperator)
  operator: ComparisonOperator;

  @ApiProperty({ description: 'Value to compare against' })
  value: any;

  @ApiPropertyOptional({ description: 'Secondary value for BETWEEN operator' })
  @IsOptional()
  secondaryValue?: any;
}

export class RuleThresholdsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  amountMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  amountMax?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  dailyLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  weeklyLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  transactionCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  fraudScoreMax?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  accountAgeDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  kycLevel?: string;
}

export class CreateApprovalRuleDto {
  @ApiProperty({ description: 'Rule name' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ description: 'Rule description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ApprovalRuleType })
  @IsEnum(ApprovalRuleType)
  type: ApprovalRuleType;

  @ApiProperty({ enum: ApprovalRuleAction })
  @IsEnum(ApprovalRuleAction)
  action: ApprovalRuleAction;

  @ApiPropertyOptional({ description: 'Rule tier (TIER_1, TIER_2, TIER_3, TIER_4)' })
  @IsOptional()
  @IsString()
  tier?: string;

  @ApiPropertyOptional({ description: 'Rule priority (lower = higher priority)', default: 100 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  priority?: number;

  @ApiPropertyOptional({ type: [RuleConditionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RuleConditionDto)
  conditions?: RuleConditionDto[];

  @ApiPropertyOptional({ type: RuleThresholdsDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RuleThresholdsDto)
  thresholds?: RuleThresholdsDto;

  @ApiPropertyOptional({ description: 'Currencies this rule applies to' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  currencies?: string[];

  @ApiPropertyOptional({ description: 'Payment methods this rule applies to' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  paymentMethods?: string[];

  @ApiPropertyOptional({ description: 'Countries this rule applies to' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  countries?: string[];

  @ApiPropertyOptional({ description: 'Required KYC level' })
  @IsOptional()
  @IsString()
  requiresKycLevel?: string;

  @ApiPropertyOptional({ description: 'Escalation timeout in minutes', default: 60 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  escalationTimeoutMinutes?: number;

  @ApiPropertyOptional({ description: 'Auto-escalate on timeout', default: true })
  @IsOptional()
  @IsBoolean()
  autoEscalate?: boolean;

  @ApiPropertyOptional({ description: 'Tenant ID' })
  @IsOptional()
  @IsString()
  tenantId?: string;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateApprovalRuleDto {
  @ApiPropertyOptional({ description: 'Rule name' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: 'Rule description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ApprovalRuleAction })
  @IsOptional()
  @IsEnum(ApprovalRuleAction)
  action?: ApprovalRuleAction;

  @ApiPropertyOptional({ description: 'Rule tier (TIER_1, TIER_2, TIER_3, TIER_4)' })
  @IsOptional()
  @IsString()
  tier?: string;

  @ApiPropertyOptional({ description: 'Rule priority' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  priority?: number;

  @ApiPropertyOptional({ type: [RuleConditionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RuleConditionDto)
  conditions?: RuleConditionDto[];

  @ApiPropertyOptional({ type: RuleThresholdsDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RuleThresholdsDto)
  thresholds?: RuleThresholdsDto;

  @ApiPropertyOptional({ description: 'Currencies this rule applies to' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  currencies?: string[];

  @ApiPropertyOptional({ description: 'Payment methods this rule applies to' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  paymentMethods?: string[];

  @ApiPropertyOptional({ description: 'Countries this rule applies to' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  countries?: string[];

  @ApiPropertyOptional({ description: 'Required KYC level' })
  @IsOptional()
  @IsString()
  requiresKycLevel?: string;

  @ApiPropertyOptional({ description: 'Escalation timeout in minutes' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  escalationTimeoutMinutes?: number;

  @ApiPropertyOptional({ description: 'Auto-escalate on timeout' })
  @IsOptional()
  @IsBoolean()
  autoEscalate?: boolean;

  @ApiPropertyOptional({ description: 'Active status' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class ApprovalRuleResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ enum: ApprovalRuleType })
  type: ApprovalRuleType;

  @ApiProperty({ enum: ApprovalRuleAction })
  action: ApprovalRuleAction;

  @ApiPropertyOptional()
  tier?: string;

  @ApiProperty()
  priority: number;

  @ApiPropertyOptional()
  conditions?: RuleConditionDto[];

  @ApiPropertyOptional()
  thresholds?: RuleThresholdsDto;

  @ApiPropertyOptional()
  currencies?: string[];

  @ApiPropertyOptional()
  paymentMethods?: string[];

  @ApiPropertyOptional()
  countries?: string[];

  @ApiPropertyOptional()
  requiresKycLevel?: string;

  @ApiProperty()
  escalationTimeoutMinutes: number;

  @ApiProperty()
  autoEscalate: boolean;

  @ApiProperty()
  isActive: boolean;

  @ApiPropertyOptional()
  tenantId?: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
