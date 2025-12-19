export type PaymentMethodType =
  | 'card'           // Visa, Mastercard, Amex
  | 'ewallet'        // Skrill, Neteller, PayPal
  | 'bank_transfer'  // SEPA, ACH, Wire
  | 'open_banking'   // Trustly, iDEAL
  | 'crypto'         // BTC, ETH, USDT
  | 'prepaid'        // Paysafecard, Neosurf
  | 'mobile';        // Apple Pay, Google Pay

export type TransactionStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'chargeback';

export type RoutingDecisionReason =
  | 'HIGHEST_SUCCESS_RATE'
  | 'LOWEST_FEE'
  | 'FASTEST_PROCESSING'
  | 'CURRENCY_SUPPORT'
  | 'COUNTRY_SUPPORT'
  | 'AMOUNT_WITHIN_LIMITS'
  | 'PRIMARY_PROVIDER'
  | 'FALLBACK_PROVIDER'
  | 'CIRCUIT_BREAKER_CLOSED'
  | 'MANUAL_OVERRIDE';

export interface DepositRequest {
  playerId: string;
  tenantId: string;
  amount: number;
  currency: string;
  method: string;
  methodDetails?: {
    cardToken?: string;      // For tokenized cards
    ewalletEmail?: string;   // For e-wallets
    bankAccount?: string;    // For bank transfers
    cryptoAddress?: string;  // For crypto
  };
  returnUrl: string;
  ipAddress: string;
  userAgent: string;
  deviceFingerprint?: string;
  metadata?: Record<string, string>;
}

export interface DepositResult {
  transactionId: string;
  status: TransactionStatus;
  amount: number;
  currency: string;
  provider: string;
  redirectUrl?: string;     // For 3DS, e-wallet redirect
  qrCode?: string;          // For mobile/crypto
  expiresAt?: Date;         // For pending transactions
  requiresSCA?: boolean;    // Strong Customer Authentication
  routingDecision: RoutingDecision;
}

export interface WithdrawalRequest {
  playerId: string;
  tenantId: string;
  amount: number;
  currency: string;
  method: string;
  destination: WithdrawalDestination;
  ipAddress: string;
}

export interface WithdrawalDestination {
  type: PaymentMethodType;
  // Card
  cardToken?: string;
  cardLast4?: string;
  // E-wallet
  ewalletEmail?: string;
  ewalletId?: string;
  // Bank
  iban?: string;
  swift?: string;
  accountNumber?: string;
  routingNumber?: string;
  // Crypto
  cryptoAddress?: string;
  cryptoNetwork?: string;
}

export interface WithdrawalResult {
  withdrawalId: string;
  status: TransactionStatus;
  amount: number;
  currency: string;
  estimatedArrival?: Date;
  provider: string;
  requiresApproval: boolean;
  routingDecision: RoutingDecision;
}

export interface PaymentMethod {
  id: string;
  type: PaymentMethodType;
  name: string;
  displayName: string;
  logo: string;
  minAmount: number;
  maxAmount: number;
  currencies: string[];
  countries: string[];
  processingTime: string;
  fees?: {
    fixed?: number;
    percentage?: number;
  };
  requiresKYCLevel?: number;
}

export interface ProviderSelection {
  provider: string;
  providerId: string;
  priority: number;
  score: number;
  successRate: number;
  avgProcessingTime: number;
  fees: {
    fixed: number;
    percentage: number;
  };
  fallbackProviders: string[];
  reason: RoutingDecisionReason;
}

export interface ProviderHealth {
  provider: string;
  status: 'healthy' | 'degraded' | 'down';
  successRate24h: number;
  avgResponseTime: number;
  lastSuccessfulTransaction?: Date;
  lastError?: string;
}

export interface RoutingDecision {
  selectedProvider: string;
  providerId: string;
  reason: RoutingDecisionReason[];
  score: number;
  alternativeProviders: string[];
  decisionTime: Date;
  routingRulesApplied: string[];
}

export interface RetryConfig {
  maxRetries: number;
  retryDelayMs: number;
  backoffMultiplier: number;
  retryableErrors: string[];
}

export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  retryDelayMs: 1000,
  backoffMultiplier: 2,
  retryableErrors: [
    'TIMEOUT',
    'NETWORK_ERROR',
    'RATE_LIMIT',
    'PROVIDER_UNAVAILABLE',
    '5XX_ERROR',
  ],
};
