import { IsNumber, IsOptional, IsDateString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ResponsibleGamingLimitsDto {
  @ApiPropertyOptional({ description: 'Daily deposit limit in player currency' })
  @IsNumber()
  @IsOptional()
  @Min(0)
  dailyDepositLimit?: number;

  @ApiPropertyOptional({ description: 'Weekly deposit limit in player currency' })
  @IsNumber()
  @IsOptional()
  @Min(0)
  weeklyDepositLimit?: number;

  @ApiPropertyOptional({ description: 'Monthly deposit limit in player currency' })
  @IsNumber()
  @IsOptional()
  @Min(0)
  monthlyDepositLimit?: number;

  @ApiPropertyOptional({ description: 'Session time limit in minutes' })
  @IsNumber()
  @IsOptional()
  @Min(1)
  sessionTimeLimit?: number;
}

export class SelfExclusionDto {
  @ApiPropertyOptional({ description: 'Self-exclusion end date (ISO 8601)' })
  @IsDateString()
  @IsOptional()
  until?: string;

  @ApiPropertyOptional({ description: 'Cooling-off period end date (ISO 8601)' })
  @IsDateString()
  @IsOptional()
  coolingOffUntil?: string;

  @ApiPropertyOptional({ description: 'Reason for self-exclusion' })
  @IsOptional()
  reason?: string;
}

export class CheckDepositLimitDto {
  @ApiPropertyOptional({ description: 'Deposit amount to check' })
  @IsNumber()
  @Min(0.01)
  amount: number;
}

export class CheckDepositLimitResponseDto {
  allowed: boolean;
  remainingDaily?: number;
  remainingWeekly?: number;
  remainingMonthly?: number;
  reason?: string;
}
