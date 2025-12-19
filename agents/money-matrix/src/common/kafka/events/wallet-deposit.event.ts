/**
 * Event emitted when a deposit is successfully completed
 * Topic: wallet.transactions.deposit
 *
 * Consumed by:
 * - Bonus Engine: Check for deposit match bonuses
 * - Analytics/Data Hub: Track revenue metrics
 * - Gammatrix Core: Audit logging
 */
export interface WalletDepositEvent {
  eventId: string;
  eventType: 'wallet.transactions.deposit';
  timestamp: string;

  payload: {
    /** Money Matrix transaction ID */
    transactionId: string;

    /** Player ID from Gammatrix Core */
    playerId: string;

    /** Tenant ID for multi-tenancy */
    tenantId: string;

    /** Gammatrix Core wallet ID */
    walletId: string;

    /** Gross deposit amount (before fees) */
    amount: string;

    /** Net amount credited to wallet (after fees) */
    netAmount: string;

    /** Fee amount deducted */
    feeAmount: string;

    /** Currency code (USD, EUR, etc.) */
    currency: string;

    /** Payment method used (credit_card, bank_transfer, crypto) */
    paymentMethod: string;

    /** Payment provider code (stripe, paypal, crypto) */
    providerCode: string;

    /** Provider's external transaction ID */
    externalTransactionId: string;

    /** Timestamp when deposit was completed */
    completedAt: string;

    /** Additional metadata */
    metadata: {
      /** User's IP address */
      userIp?: string;
      /** Device fingerprint */
      deviceFingerprint?: string;
      /** Fraud score at time of deposit */
      fraudScore?: number;
      /** First deposit flag */
      isFirstDeposit?: boolean;
      /** Source of deposit (web, mobile, api) */
      source?: string;
      /** Promotional code used */
      promoCode?: string;
      /** Any additional data */
      [key: string]: any;
    };
  };
}

/**
 * Factory function to create a deposit event payload
 */
export function createDepositEventPayload(
  transaction: any,
  walletId: string,
  tenantId: string,
  additionalMetadata?: Record<string, any>,
): WalletDepositEvent['payload'] {
  return {
    transactionId: transaction.id,
    playerId: transaction.userId,
    tenantId,
    walletId,
    amount: transaction.amount,
    netAmount: transaction.netAmount,
    feeAmount: transaction.fee,
    currency: transaction.currency,
    paymentMethod: transaction.paymentMethod,
    providerCode: transaction.provider?.code || 'unknown',
    externalTransactionId: transaction.externalTransactionId || '',
    completedAt: transaction.completedAt?.toISOString() || new Date().toISOString(),
    metadata: {
      userIp: transaction.userIp,
      deviceFingerprint: transaction.deviceFingerprint,
      fraudScore: transaction.fraudScore,
      isFirstDeposit: additionalMetadata?.isFirstDeposit || false,
      source: additionalMetadata?.source || 'api',
      promoCode: additionalMetadata?.promoCode,
      ...additionalMetadata,
    },
  };
}
