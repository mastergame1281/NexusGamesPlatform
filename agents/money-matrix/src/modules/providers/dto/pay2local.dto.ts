import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsNotEmpty,
  Min,
  IsUrl,
  Matches,
} from 'class-validator';
import { Expose, Transform } from 'class-transformer';

export enum Pay2LocalServiceType {
  P2P_AGENT = 'p2p_agent',
  P2C_QR = 'p2c_qr',
  P2C_API = 'p2c_api',
}

export enum Pay2LocalBankType {
  BKASH = 'Bkash',
  NAGAD = 'Nagad',
  UPAY = 'Upay',
  ROCKET = 'Rocket',
}

export enum Pay2LocalRequestStatus {
  PENDING = 'Pending',
  APPROVED = 'Approved',
  REJECTED = 'Rejected',
  CANCELLED = 'Cancelled',
}

export class Pay2LocalDepositRequestDto {
  @IsNumber()
  @Min(1)
  amount: number;

  @IsUrl()
  @IsNotEmpty()
  @Expose({ name: 'redirect_url' })
  redirectUrl: string;

  @IsString()
  @IsNotEmpty()
  @Expose({ name: 'merchant_payment_id' })
  merchantPaymentId: string;

  @IsString()
  @IsNotEmpty()
  currency: string = 'BDT';

  @IsEnum(Pay2LocalServiceType)
  @Expose({ name: 'service_type' })
  serviceType: Pay2LocalServiceType;

  @IsEnum(Pay2LocalBankType)
  @Expose({ name: 'bank_type' })
  bankType: Pay2LocalBankType;
}

export class Pay2LocalDepositResponseDto {
  @Expose({ name: 'requested_amount' })
  requestedAmount: number;

  @Expose({ name: 'merchant_payment_id' })
  merchantPaymentId: string;

  @Expose({ name: 'request_type' })
  requestType: string;

  @Expose({ name: 'bank_type' })
  bankType: string;

  @Expose({ name: 'service_type' })
  serviceType: string;

  currency: string;

  @Expose({ name: 'redirect_url' })
  redirectUrl: string;

  @Expose({ name: 'request_id' })
  requestId: string;

  @Expose({ name: 'agent_number' })
  @IsOptional()
  agentNumber?: string;

  message: string;

  status: number;
}

export class Pay2LocalWebhookDto {
  @IsString()
  @IsOptional()
  @Expose({ name: 'merchant_payment_id' })
  merchantPaymentId?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'request_id' })
  requestId?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsNumber()
  @IsOptional()
  amount?: number;

  @IsString()
  @IsOptional()
  @Expose({ name: 'bank_type' })
  bankType?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'service_type' })
  serviceType?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  message?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'transaction_id' })
  transactionId?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'paid_amount' })
  paidAmount?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'sender_number' })
  senderNumber?: string;
}

// ===== API Request Interfaces =====

export interface Pay2LocalDepositApiRequest {
  amount: number;
  redirect_url: string;
  merchant_payment_id: string;
  currency: string;
  service_type: string;
  bank_type?: string; // Optional for all-in-one method
}

export interface Pay2LocalWithdrawApiRequest {
  amount: string;
  redirect_url: string;
  merchant_payment_id: string;
  currency: string;
  service_type: string;
  bank_type?: string; // Optional for all-in-one method
  cust_phone?: string; // Required for single method withdrawal
}

export interface Pay2LocalH2HSubmitApiRequest {
  merchant_payment_id: string;
  transaction_id: string;
  customer_number?: string;
}

export interface Pay2LocalStatusApiRequest {
  request_id: string;
  currency: string;
}

// ===== API Response Interfaces =====

export interface Pay2LocalDepositApiResponse {
  requested_amount: number;
  merchant_payment_id: string;
  request_type: string;
  bank_type?: string;
  service_type: string;
  currency: string;
  redirect_url: string;
  request_id: string;
  agent_number?: string;
  message: string;
  status: number;
}

export interface Pay2LocalWithdrawApiResponse {
  requested_amount: number;
  merchant_payment_id: string;
  bank_type?: string;
  request_type: string;
  check_status_api_url?: string;
  request_id: string;
  currency: string;
  service_type: string;
  message: string;
  status: number;
}

export interface Pay2LocalStatusApiResponse {
  requested_amount: number;
  merchant_payment_id: string;
  cust_phone?: string;
  request_type: string;
  service_type: string;
  bank_type?: string;
  currency: string;
  request_status: string;
  notes?: string;
  status: number;
}

export interface Pay2LocalH2HSubmitApiResponse {
  requested_amount: number;
  merchant_payment_id: string;
  service_type: string;
  request_status: string;
  agent_number?: string;
  transaction_id: string;
  status: number;
  message: string;
}

// ===== Legacy interfaces for backwards compatibility =====
export interface Pay2LocalApiRequest {
  amount: number;
  redirect_url: string;
  merchant_payment_id: string;
  currency: string;
  service_type: string;
  bank_type: string;
}

export interface Pay2LocalApiResponse {
  requested_amount: number;
  merchant_payment_id: string;
  request_type: string;
  bank_type: string;
  service_type: string;
  currency: string;
  redirect_url: string;
  request_id: string;
  agent_number?: string;
  message: string;
  status: number;
}

// ===== Withdrawal DTOs =====

export class Pay2LocalWithdrawRequestDto {
  @IsNumber()
  @Min(1)
  amount: number;

  @IsUrl()
  @IsNotEmpty()
  @Expose({ name: 'redirect_url' })
  redirectUrl: string;

  @IsString()
  @IsNotEmpty()
  @Expose({ name: 'merchant_payment_id' })
  merchantPaymentId: string;

  @IsString()
  @IsNotEmpty()
  currency: string = 'BDT';

  @IsEnum(Pay2LocalServiceType)
  @Expose({ name: 'service_type' })
  serviceType: Pay2LocalServiceType;

  @IsEnum(Pay2LocalBankType)
  @IsOptional()
  @Expose({ name: 'bank_type' })
  bankType?: Pay2LocalBankType;

  @IsString()
  @IsOptional()
  @Matches(/^01[3-9]\d{8}$/, { message: 'Invalid Bangladesh phone number' })
  @Expose({ name: 'cust_phone' })
  custPhone?: string;
}

export class Pay2LocalWithdrawResponseDto {
  @Expose({ name: 'requested_amount' })
  requestedAmount: number;

  @Expose({ name: 'merchant_payment_id' })
  merchantPaymentId: string;

  @Expose({ name: 'bank_type' })
  @IsOptional()
  bankType?: string;

  @Expose({ name: 'request_type' })
  requestType: string;

  @Expose({ name: 'request_id' })
  requestId: string;

  @Expose({ name: 'redirect_url' })
  @IsOptional()
  redirectUrl?: string;

  currency: string;

  @Expose({ name: 'service_type' })
  serviceType: string;

  message: string;

  status: number;
}

// ===== Status Check DTOs =====

export class Pay2LocalStatusRequestDto {
  @IsString()
  @IsNotEmpty()
  @Expose({ name: 'request_id' })
  requestId: string;

  @IsString()
  @IsNotEmpty()
  currency: string = 'BDT';
}

export class Pay2LocalStatusResponseDto {
  @Expose({ name: 'requested_amount' })
  requestedAmount: number;

  @Expose({ name: 'merchant_payment_id' })
  merchantPaymentId: string;

  @Expose({ name: 'cust_phone' })
  @IsOptional()
  custPhone?: string;

  @Expose({ name: 'request_type' })
  requestType: string;

  @Expose({ name: 'service_type' })
  serviceType: string;

  @Expose({ name: 'bank_type' })
  @IsOptional()
  bankType?: string;

  currency: string;

  @Expose({ name: 'request_status' })
  requestStatus: string;

  @IsOptional()
  notes?: string;

  status: number;
}

// ===== H2H Submit DTOs =====

export class Pay2LocalH2HSubmitRequestDto {
  @IsString()
  @IsNotEmpty()
  @Expose({ name: 'merchant_payment_id' })
  merchantPaymentId: string;

  @IsString()
  @IsNotEmpty()
  @Expose({ name: 'transaction_id' })
  transactionId: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'customer_number' })
  customerNumber?: string;
}

export class Pay2LocalH2HSubmitResponseDto {
  @Expose({ name: 'requested_amount' })
  requestedAmount: number;

  @Expose({ name: 'merchant_payment_id' })
  merchantPaymentId: string;

  @Expose({ name: 'service_type' })
  serviceType: string;

  @Expose({ name: 'request_status' })
  requestStatus: string;

  @Expose({ name: 'agent_number' })
  @IsOptional()
  agentNumber?: string;

  @Expose({ name: 'transaction_id' })
  transactionId: string;

  status: number;

  message: string;
}
