import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsUUID,
  IsDateString,
  IsBoolean,
  IsObject,
  Min,
  Max,
  ValidateNested,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { AlertStatus, AlertSeverity, AlertType } from '../entities/aml-alert.entity';
import { ScreeningStatus } from '../entities/screening-result.entity';
import { SOFSource, SOFStatus } from '../entities/sof-verification.entity';

// Transaction evaluation DTOs
export class TransactionDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty({ enum: ['deposit', 'withdrawal'] })
  @IsEnum(['deposit', 'withdrawal'])
  type: 'deposit' | 'withdrawal';

  @ApiProperty()
  @IsNumber()
  amount: number;

  @ApiProperty()
  @IsString()
  currency: string;

  @ApiProperty()
  @IsString()
  method: string;

  @ApiProperty()
  @IsDateString()
  timestamp: string;
}

export class PlayerContextDto {
  @ApiProperty()
  @IsString()
  kycStatus: string;

  @ApiProperty()
  @IsNumber()
  accountAge: number;

  @ApiProperty()
  @IsNumber()
  totalDeposits: number;

  @ApiProperty()
  @IsNumber()
  totalWithdrawals: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  riskScore: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isVIP?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pepStatus?: string;
}

export class TransactionHistoryDto {
  @ApiProperty()
  @IsNumber()
  last24h: number;

  @ApiProperty()
  @IsNumber()
  last7d: number;

  @ApiProperty()
  @IsNumber()
  last30d: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  transactionCount24h?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  transactionCount7d?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  averageTransaction?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  largestTransaction?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  uniquePaymentMethods?: number;
}

export class EvaluateTransactionDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty()
  @IsString()
  jurisdiction: string;

  @ApiProperty({ type: TransactionDto })
  @ValidateNested()
  @Type(() => TransactionDto)
  transaction: TransactionDto;

  @ApiProperty({ type: PlayerContextDto })
  @ValidateNested()
  @Type(() => PlayerContextDto)
  player: PlayerContextDto;

  @ApiProperty({ type: TransactionHistoryDto })
  @ValidateNested()
  @Type(() => TransactionHistoryDto)
  history: TransactionHistoryDto;
}

// Alert DTOs
export class AlertFiltersDto {
  @ApiPropertyOptional({ enum: AlertStatus })
  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @ApiPropertyOptional({ enum: AlertSeverity })
  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;

  @ApiPropertyOptional({ enum: AlertType })
  @IsOptional()
  @IsEnum(AlertType)
  alertType?: AlertType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  playerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value, 10))
  page?: number = 0;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value, 10))
  limit?: number = 20;
}

export class UpdateAlertStatusDto {
  @ApiProperty({ enum: AlertStatus })
  @IsEnum(AlertStatus)
  status: AlertStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sarReferenceNumber?: string;
}

export class AssignAlertDto {
  @ApiProperty()
  @IsString()
  assignedTo: string;
}

// Screening DTOs
export class ScreenPlayerDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty()
  @IsString()
  firstName: string;

  @ApiProperty()
  @IsString()
  lastName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nationality?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  countryOfResidence?: string;
}

export class UpdateScreeningStatusDto {
  @ApiProperty({ enum: ScreeningStatus })
  @IsEnum(ScreeningStatus)
  status: ScreeningStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

// SOF DTOs
export class RequestSOFDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty()
  @IsString()
  reason: string;

  @ApiProperty()
  @IsNumber()
  triggerAmount: number;

  @ApiProperty()
  @IsString()
  triggerCurrency: string;

  @ApiProperty()
  @IsString()
  jurisdiction: string;
}

export class SubmitSOFDeclarationDto {
  @ApiProperty({ enum: SOFSource })
  @IsEnum(SOFSource)
  source: SOFSource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourceDetails?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  annualIncome?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  incomeCurrency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  additionalInfo?: Record<string, any>;
}

export class AddSOFDocumentDto {
  @ApiProperty()
  @IsString()
  documentId: string;

  @ApiProperty()
  @IsString()
  documentType: string;

  @ApiProperty()
  @IsString()
  fileName: string;
}

export class ReviewSOFDto {
  @ApiProperty()
  @IsBoolean()
  approved: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CheckSOFRequiredDto {
  @ApiProperty()
  @IsString()
  playerId: string;

  @ApiProperty()
  @IsString()
  jurisdiction: string;

  @ApiProperty()
  @IsNumber()
  totalDeposits: number;

  @ApiProperty()
  @IsString()
  currency: string;
}
