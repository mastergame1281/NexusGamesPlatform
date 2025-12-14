import { IsString, IsOptional, IsEnum } from 'class-validator';
import { AlertStatus } from '../entities/aml-alert.entity';

export class FlagForReviewDto {
  @IsString()
  transactionId: string;

  @IsString()
  reason: string;

  @IsString()
  tenantId: string;
}

export class GenerateSARDto {
  @IsString()
  playerId: string;

  @IsString()
  tenantId: string;

  @IsString()
  reason: string;
}

export class UpdateAlertStatusDto {
  @IsEnum(AlertStatus)
  status: AlertStatus;

  @IsOptional()
  @IsString()
  assignedTo?: string;

  @IsOptional()
  @IsString()
  resolution?: string;
}

export class GetAlertsDto {
  @IsString()
  tenantId: string;

  @IsOptional()
  @IsString()
  playerId?: string;

  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @IsOptional()
  @IsString()
  severity?: string;
}
