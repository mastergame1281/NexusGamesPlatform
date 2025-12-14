import { IsString, IsNumber, IsEnum, IsOptional, IsDate, IsObject } from 'class-validator';
import { Type } from 'class-transformer';

export enum TransactionTypeForAML {
  DEPOSIT = 'deposit',
  WITHDRAWAL = 'withdrawal',
  BET = 'bet',
  WIN = 'win',
  P2P_TRANSFER = 'p2p_transfer',
}

export class AnalyzeTransactionDto {
  @IsString()
  transactionId: string;

  @IsString()
  playerId: string;

  @IsString()
  tenantId: string;

  @IsEnum(TransactionTypeForAML)
  type: TransactionTypeForAML;

  @IsNumber()
  amount: number;

  @IsString()
  currency: string;

  @IsString()
  paymentMethod: string;

  @IsString()
  ipAddress: string;

  @IsOptional()
  @IsString()
  deviceFingerprint?: string;

  @IsOptional()
  @IsString()
  countryCode?: string;

  @Type(() => Date)
  @IsDate()
  timestamp: Date;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class AMLAnalysisResponseDto {
  transactionId: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  flags: Array<{
    code: string;
    name: string;
    description: string;
    severity: 'info' | 'warning' | 'alert' | 'critical';
    metadata?: Record<string, any>;
  }>;
  action: 'allow' | 'review' | 'block';
  requiresEDD: boolean;
  requiresSAR: boolean;
  riskScore: number;
}
