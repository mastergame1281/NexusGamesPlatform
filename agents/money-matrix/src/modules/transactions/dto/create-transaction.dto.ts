import { IsString, IsNumber, IsEnum, IsOptional, IsObject, Min } from 'class-validator';
import { TransactionType, Currency } from '../entities/transaction.entity';

export class CreateTransactionDto {
  @IsString()
  userId: string;

  @IsEnum(TransactionType)
  type: TransactionType;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsEnum(Currency)
  currency: Currency;

  @IsString()
  paymentMethod: string;

  @IsObject()
  @IsOptional()
  paymentDetails?: Record<string, any>;

  @IsString()
  @IsOptional()
  userIp?: string;

  @IsString()
  @IsOptional()
  userAgent?: string;

  @IsString()
  @IsOptional()
  deviceFingerprint?: string;

  @IsString()
  @IsOptional()
  tenantId?: string;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}

export class ProcessTransactionDto {
  @IsString()
  transactionId: string;

  @IsString()
  @IsOptional()
  providerId?: string;
}

export class UpdateTransactionStatusDto {
  @IsString()
  transactionId: string;

  @IsString()
  status: string;

  @IsString()
  @IsOptional()
  externalTransactionId?: string;

  @IsString()
  @IsOptional()
  errorCode?: string;

  @IsString()
  @IsOptional()
  errorMessage?: string;
}

export class RefundTransactionDto {
  @IsNumber()
  @IsOptional()
  @Min(0.01)
  amount?: number; // If not provided, full refund

  @IsString()
  @IsOptional()
  reason?: string;
}

export class CancelTransactionDto {
  @IsString()
  @IsOptional()
  reason?: string;
}
