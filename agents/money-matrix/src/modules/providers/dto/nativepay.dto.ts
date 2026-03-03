import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsNotEmpty,
  IsObject,
  Min,
} from 'class-validator';
import { Expose, Transform } from 'class-transformer';

// ===== Enums =====

export enum NativePayTransactionStatus {
  PENDING = 'PENDING',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

// ===== Config Interface =====

export interface NativePayConfig {
  apiKey: string;
  merchantId: string;
  baseUrl: string;
  returnUrl: string;
  webhookSecret?: string;
}

// ===== API Request Interfaces =====

export interface NativePayCreatePaymentRequest {
  amount: number;
  currency: string;
  merchant_id: string;
  return_url: string;
  custom_user_id: string;
  custom_transaction_id: string;
  payment_system?: string;
  data?: Record<string, any>;
}

export interface NativePayCreateWithdrawalRequest {
  amount: number;
  currency: string;
  merchant_id: string;
  payment_system: string;
  custom_user_id: string;
  custom_transaction_id: string;
  data: Record<string, any>;
}

// ===== API Response Interfaces =====

export interface NativePayCreatePaymentResponse {
  success: boolean;
  order_id?: string;
  payment_page_url?: string;
  status?: string;
  message?: string;
  code?: number;
}

export interface NativePayCreateWithdrawalResponse {
  success: boolean;
  order_id?: string;
  status?: string;
  message?: string;
  code?: number;
}

export interface NativePayStatusResponse {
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

// ===== Provider Response Interface =====

export interface NativePayProviderResponse {
  success: boolean;
  externalId?: string;
  redirectUrl?: string;
  status?: string;
  metadata?: Record<string, any>;
  errorCode?: string;
  errorMessage?: string;
}

export interface NativePayProviderHealth {
  healthy: boolean;
  latency?: number;
  lastCheck: Date;
  errorMessage?: string;
}

// ===== Webhook DTO =====

export class NativePayWebhookDto {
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
  @Expose({ name: 'merchant_id' })
  merchantId?: string;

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

  @IsEnum(NativePayTransactionStatus)
  @IsOptional()
  status?: NativePayTransactionStatus;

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

export class NativePayDepositRequestDto {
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

export class NativePayWithdrawalRequestDto {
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
