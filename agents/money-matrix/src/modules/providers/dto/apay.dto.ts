import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsNotEmpty,
  IsObject,
  Min,
  IsUrl,
} from 'class-validator';
import { Expose, Transform } from 'class-transformer';

// ===== Enums =====

export enum APayTransactionStatus {
  PENDING = 'Pending',
  SUCCESS = 'Success',
  FAILED = 'Failed',
}

// ===== Config Interface =====

export interface APayConfig {
  apiKey: string;
  projectId: string;
  baseUrl: string;
  returnUrl: string;
  webhookSecret?: string;
}

// ===== API Request Interfaces =====

export interface APayCreatePaymentPageRequest {
  currency: string;
  return_url: string;
  custom_user_id: string;
  custom_transaction_id: string;
  amount?: number;
  payment_system?: string;
  language?: string;
  webhook_id?: string;
  data?: Record<string, any>;
}

export interface APayCreateDepositRequest {
  amount: number;
  currency: string;
  payment_system: string;
  custom_user_id: string;
  custom_transaction_id: string;
  data?: Record<string, any>;
}

export interface APayCreateWithdrawalRequest {
  amount: number;
  currency: string;
  payment_system: string;
  custom_user_id: string;
  custom_transaction_id: string;
  data: Record<string, any>;
}

// ===== API Response Interfaces =====

export interface APayCreatePaymentPageResponse {
  success: boolean;
  order_id?: string;
  payment_page_url?: string;
  message?: string;
  code?: number;
}

export interface APayCreateDepositResponse {
  success: boolean;
  order_id?: string;
  status?: string;
  message?: string;
  code?: number;
}

export interface APayCreateWithdrawalResponse {
  success: boolean;
  order_id?: string;
  status?: string;
  message?: string;
  code?: number;
}

export interface APayDepositInfoResponse {
  success: boolean;
  order_id?: string;
  custom_transaction_id?: string;
  amount?: number;
  currency?: string;
  payment_system?: string;
  status?: string;
  message?: string;
  code?: number;
}

export interface APayPaymentSystemInfo {
  payment_system: string;
  name: string;
  currency: string;
  country: string;
  deposit_enabled: boolean;
  withdrawal_enabled: boolean;
  min_deposit?: number;
  max_deposit?: number;
  min_withdrawal?: number;
  max_withdrawal?: number;
}

// ===== Provider Response Interface =====

export interface APayProviderResponse {
  success: boolean;
  externalId?: string;
  redirectUrl?: string;
  status?: string;
  metadata?: Record<string, any>;
  errorCode?: string;
  errorMessage?: string;
}

export interface APayProviderHealth {
  healthy: boolean;
  latency?: number;
  lastCheck: Date;
  errorMessage?: string;
}

// ===== Webhook DTO =====

export class APayWebhookDto {
  @IsString()
  @IsOptional()
  @Expose({ name: 'order_id' })
  orderId?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'custom_transaction_id' })
  customTransactionId?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'custom_user_id' })
  customUserId?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'project_id' })
  projectId?: string;

  @IsNumber()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? parseFloat(value) : value))
  amount?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'payment_system' })
  paymentSystem?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  message?: string;

  @IsString()
  @IsOptional()
  timestamp?: string;

  @IsString()
  @IsOptional()
  signature?: string;
}

// ===== Validation DTOs =====

export class APayDepositRequestDto {
  @IsNumber()
  @Min(1)
  amount: number;

  @IsString()
  @IsNotEmpty()
  currency: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'payment_system' })
  paymentSystem?: string;
}

export class APayWithdrawalRequestDto {
  @IsNumber()
  @Min(1)
  amount: number;

  @IsString()
  @IsNotEmpty()
  currency: string;

  @IsString()
  @IsNotEmpty()
  @Expose({ name: 'payment_system' })
  paymentSystem: string;

  @IsObject()
  @IsNotEmpty()
  data: Record<string, any>;
}
