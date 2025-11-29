import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsNotEmpty,
  Min,
  IsUrl,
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
