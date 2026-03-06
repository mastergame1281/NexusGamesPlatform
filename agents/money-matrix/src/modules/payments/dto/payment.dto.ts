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
    // Pay2Local (Bangladesh) details
    bankType?: string; // Bkash, Nagad, Upay, Rocket
    serviceType?: string; // p2p_agent, p2c_qr, p2c_api
    custPhone?: string; // Customer's wallet phone number
    phoneNumber?: string; // Alias for custPhone
    // JB007Cloud (Bangladesh) details
    walletName?: string; // bkash, nagad, rocket, upay
    userMobile?: string; // Customer's wallet mobile number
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
  agentNumber?: string; // For H2H deposits (p2p_agent service type)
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

/**
 * H2H (Host-to-Host) Submit DTO for Pay2Local
 * Used when customer has sent money to agent_number and provides their transaction ID
 */
export class H2HSubmitDto {
  @IsString()
  @IsNotEmpty()
  merchantPaymentId: string; // Format: TXN_<uuid>

  @IsString()
  @IsNotEmpty()
  transactionId: string; // Customer's transaction ID from their wallet

  @IsString()
  @IsOptional()
  customerNumber?: string; // Customer's phone number (optional)
}
