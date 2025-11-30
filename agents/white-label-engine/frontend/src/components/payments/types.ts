// Pay2Local Payment Types

export enum Pay2LocalBankType {
  BKASH = 'Bkash',
  NAGAD = 'Nagad',
  UPAY = 'Upay',
  ROCKET = 'Rocket',
}

export enum Pay2LocalServiceType {
  P2P_AGENT = 'p2p_agent',
  P2C_QR = 'p2c_qr',
  P2C_API = 'p2c_api',
}

export interface BankOption {
  code: string;
  name: string;
  icon: string;
  active: boolean;
}

export interface ServiceTypeOption {
  code: string;
  name: string;
  description: string;
  supportedBanks: string[];
}

export interface Pay2LocalOptions {
  bankTypes: BankOption[];
  serviceTypes: ServiceTypeOption[];
  currency: string;
  country: string;
}

export interface PaymentMethod {
  id: string;
  code: string;
  displayName: string;
  type: string;
  iconUrl?: string;
  supportedCurrencies: string[];
  supportsDeposit: boolean;
  supportsWithdrawal: boolean;
  minDeposit: string;
  maxDeposit: string;
  minWithdrawal: string;
  maxWithdrawal: string;
  depositFeePercent: string;
  depositFeeFixed: string;
  withdrawalFeePercent: string;
  withdrawalFeeFixed: string;
  depositProcessingTime: string;
  withdrawalProcessingTime: string;
}

export interface PaymentPreview {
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

export interface DepositRequest {
  amount: number;
  currency: string;
  paymentMethodId: string;
  paymentDetails?: {
    bankType?: string;
    serviceType?: string;
  };
  returnUrl?: string;
}

export interface WithdrawalRequest {
  amount: number;
  currency: string;
  paymentMethodId: string;
  withdrawalDetails: {
    bankType?: string;
    serviceType?: string;
    custPhone?: string;
    phoneNumber?: string;
  };
}

export interface PaymentResponse {
  transactionId: string;
  status: string;
  amount: string;
  currency: string;
  fee: string;
  netAmount: string;
  paymentMethod: string;
  createdAt: string;
  redirectUrl?: string;
  requiresAction?: boolean;
  actionType?: 'redirect' | '3ds' | 'otp' | 'manual';
  actionData?: {
    agentNumber?: string;
    merchantPaymentId?: string;
  };
}

export interface H2HSubmitRequest {
  merchantPaymentId: string;
  transactionId: string;
  customerNumber?: string;
}

export interface H2HSubmitResponse {
  success: boolean;
  status: string;
  message: string;
  requestedAmount?: number;
  merchantPaymentId?: string;
  agentNumber?: string;
}

export interface PaymentStatusResponse {
  requestId: string;
  status: string;
  requestType?: string;
  bankType?: string;
  serviceType?: string;
  amount?: number;
  currency?: string;
  notes?: string;
}
