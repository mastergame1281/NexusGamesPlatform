import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsObject,
  Min,
  IsNotEmpty,
} from 'class-validator';
import { Currency } from '@modules/transactions/entities/transaction.entity';

export class InitiateDepositDto {
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsEnum(Currency)
  currency: Currency;

  @IsString()
  @IsNotEmpty()
  paymentMethodId: string;

  @IsString()
  @IsOptional()
  walletId?: string; // Optional - will be resolved by currency if not provided

  @IsObject()
  @IsOptional()
  paymentDetails?: Record<string, any>;

  @IsString()
  @IsOptional()
  returnUrl?: string; // For redirect-based payment methods

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}

export class InitiateWithdrawalDto {
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsEnum(Currency)
  currency: Currency;

  @IsString()
  @IsNotEmpty()
  paymentMethodId: string;

  @IsString()
  @IsOptional()
  walletId?: string;

  @IsObject()
  @IsNotEmpty()
  withdrawalDetails: {
    // Bank transfer details
    bankName?: string;
    accountNumber?: string;
    routingNumber?: string;
    iban?: string;
    swift?: string;
    // Crypto details
    walletAddress?: string;
    network?: string;
    // E-wallet details
    email?: string;
    phone?: string;
  };

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}

export class ConfirmPaymentDto {
  @IsString()
  @IsNotEmpty()
  transactionId: string;

  @IsObject()
  @IsOptional()
  confirmationDetails?: Record<string, any>;
}

export class PaymentStatusResponse {
  transactionId: string;
  status: string;
  amount: string;
  currency: string;
  fee: string;
  netAmount: string;
  paymentMethod: string;
  createdAt: Date;
  processedAt?: Date;
  completedAt?: Date;
  redirectUrl?: string;
  requiresAction?: boolean;
  actionType?: 'redirect' | '3ds' | 'otp' | 'manual';
  actionData?: Record<string, any>;
}

export class PaymentSummaryResponse {
  amount: number;
  currency: string;
  fee: {
    percent: string;
    fixed: string;
    total: string;
  };
  netAmount: string;
  paymentMethod: {
    id: string;
    name: string;
    type: string;
  };
  limits: {
    min: string;
    max: string | null;
  };
  processingTime: string | null;
  isValid: boolean;
  validationError?: string;
}
