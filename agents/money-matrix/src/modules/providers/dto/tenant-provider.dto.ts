import { IsString, IsOptional, IsNumber, IsBoolean, IsArray, IsEnum, IsObject, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TenantProviderStatus } from '../entities/tenant-provider.entity';

export class EnableProviderDto {
  @ApiPropertyOptional({ description: 'Provider credentials (encrypted)' })
  @IsOptional()
  @IsObject()
  credentials?: Record<string, string>;

  @ApiPropertyOptional({ description: 'Deposit fee percentage override' })
  @IsOptional()
  @IsString()
  depositFeePercent?: string;

  @ApiPropertyOptional({ description: 'Fixed deposit fee override' })
  @IsOptional()
  @IsString()
  depositFeeFixed?: string;

  @ApiPropertyOptional({ description: 'Withdrawal fee percentage override' })
  @IsOptional()
  @IsString()
  withdrawalFeePercent?: string;

  @ApiPropertyOptional({ description: 'Fixed withdrawal fee override' })
  @IsOptional()
  @IsString()
  withdrawalFeeFixed?: string;

  @ApiPropertyOptional({ description: 'Minimum deposit amount override' })
  @IsOptional()
  @IsString()
  minDeposit?: string;

  @ApiPropertyOptional({ description: 'Maximum deposit amount override' })
  @IsOptional()
  @IsString()
  maxDeposit?: string;

  @ApiPropertyOptional({ description: 'Minimum withdrawal amount override' })
  @IsOptional()
  @IsString()
  minWithdrawal?: string;

  @ApiPropertyOptional({ description: 'Maximum withdrawal amount override' })
  @IsOptional()
  @IsString()
  maxWithdrawal?: string;

  @ApiPropertyOptional({ description: 'Daily deposit limit' })
  @IsOptional()
  @IsString()
  dailyDepositLimit?: string;

  @ApiPropertyOptional({ description: 'Daily withdrawal limit' })
  @IsOptional()
  @IsString()
  dailyWithdrawalLimit?: string;

  @ApiPropertyOptional({ description: 'Enabled currencies (null = use global)' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  enabledCurrencies?: string[];

  @ApiPropertyOptional({ description: 'Enabled countries (null = use global)' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  enabledCountries?: string[];

  @ApiPropertyOptional({ description: 'Enabled payment methods (null = use global)' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  enabledMethods?: string[];

  @ApiPropertyOptional({ description: 'Priority for routing (lower = higher priority)', default: 100 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  priority?: number;

  @ApiPropertyOptional({ description: 'Set as default provider for tenant' })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class UpdateProviderConfigDto extends EnableProviderDto {
  @ApiPropertyOptional({ description: 'Provider status', enum: TenantProviderStatus })
  @IsOptional()
  @IsEnum(TenantProviderStatus)
  status?: TenantProviderStatus;
}

export class ProviderFiltersDto {
  @ApiPropertyOptional({ description: 'Filter by status', enum: TenantProviderStatus })
  @IsOptional()
  @IsEnum(TenantProviderStatus)
  status?: TenantProviderStatus;

  @ApiPropertyOptional({ description: 'Filter by provider type' })
  @IsOptional()
  @IsString()
  type?: string;
}

export class PaymentMethodOptionsDto {
  @ApiPropertyOptional({ description: 'Filter by currency' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: 'Filter by country' })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional({ description: 'Transaction type', enum: ['deposit', 'withdrawal'] })
  @IsOptional()
  @IsString()
  type?: 'deposit' | 'withdrawal';
}
