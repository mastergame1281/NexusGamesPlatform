import { IsString, IsNumber, IsEnum, IsOptional, IsUUID, Min, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { WalletType } from '../entities/wallet.entity';
import { TransactionType } from '../../transaction/entities/transaction.entity';

export class CreateWalletDto {
  @ApiProperty({ description: 'Player ID' })
  @IsUUID()
  playerId: string;

  @ApiProperty({ description: 'Currency code (ISO 4217)', example: 'USD' })
  @IsString()
  currency: string;

  @ApiProperty({ enum: WalletType, default: WalletType.REAL_MONEY })
  @IsEnum(WalletType)
  @IsOptional()
  walletType?: WalletType = WalletType.REAL_MONEY;
}

export class CreditWalletDto {
  @ApiProperty({ description: 'Amount to credit', example: 100.00 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ enum: TransactionType, description: 'Transaction type' })
  @IsEnum(TransactionType)
  type: TransactionType;

  @ApiPropertyOptional({ description: 'External transaction ID for idempotency' })
  @IsString()
  @IsOptional()
  transactionId?: string;

  @ApiPropertyOptional({ description: 'Transaction description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}

export class DebitWalletDto {
  @ApiProperty({ description: 'Amount to debit', example: 50.00 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ enum: TransactionType, description: 'Transaction type' })
  @IsEnum(TransactionType)
  type: TransactionType;

  @ApiPropertyOptional({ description: 'External transaction ID for idempotency' })
  @IsString()
  @IsOptional()
  transactionId?: string;

  @ApiPropertyOptional({ description: 'Transaction description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}

export class LockWalletDto {
  @ApiProperty({ description: 'Reason for locking' })
  @IsString()
  reason: string;

  @ApiPropertyOptional({ description: 'ID of user/service that locked' })
  @IsString()
  @IsOptional()
  lockedBy?: string;
}

export class UnlockWalletDto {
  @ApiPropertyOptional({ description: 'ID of user/service that unlocked' })
  @IsString()
  @IsOptional()
  unlockedBy?: string;
}

export class WalletResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  playerId: string;

  @ApiProperty({ enum: WalletType })
  walletType: WalletType;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  balance: number;

  @ApiProperty()
  availableBalance: number;

  @ApiProperty()
  reservedBalance: number;

  @ApiProperty()
  status: string;

  @ApiProperty()
  createdAt: Date;
}

export class WalletOperationResponseDto {
  @ApiProperty()
  success: boolean;

  @ApiProperty()
  wallet: WalletResponseDto;

  @ApiPropertyOptional()
  transactionId?: string;

  @ApiPropertyOptional()
  message?: string;
}
