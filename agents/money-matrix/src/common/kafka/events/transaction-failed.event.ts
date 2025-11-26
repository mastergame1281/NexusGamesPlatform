/**
 * Event emitted when a transaction fails
 * Topic: wallet.transactions.failed
 *
 * Consumed by:
 * - Analytics/Data Hub: Track failure rates
 * - Support Systems: Create support tickets for large failures
 */
export interface TransactionFailedEvent {
  eventId: string;
  eventType: 'wallet.transactions.failed';
  timestamp: string;

  payload: {
    /** Money Matrix transaction ID */
    transactionId: string;

    /** Player ID */
    playerId: string;

    /** Tenant ID */
    tenantId: string;

    /** Transaction type (deposit, withdrawal) */
    transactionType: string;

    /** Amount that failed */
    amount: string;

    /** Currency */
    currency: string;

    /** Error code from provider or internal */
    errorCode: string;

    /** Human-readable error message */
    errorMessage: string;

    /** Payment provider that was used */
    providerCode: string;

    /** Whether cascading was attempted */
    cascadeAttempted: boolean;

    /** Number of providers tried */
    providersAttempted: number;

    /** Fraud score if available */
    fraudScore?: number;

    /** Whether transaction was flagged */
    isFlagged: boolean;

    /** Failure reason category */
    failureCategory: FailureCategory;

    /** Timestamp of failure */
    failedAt: string;

    /** Additional metadata */
    metadata: {
      userIp?: string;
      paymentMethod?: string;
      [key: string]: any;
    };
  };
}

export type FailureCategory =
  | 'FRAUD_DETECTED'
  | 'PROVIDER_DECLINED'
  | 'INSUFFICIENT_FUNDS'
  | 'CARD_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'KYC_REQUIRED'
  | 'LIMIT_EXCEEDED'
  | 'UNKNOWN';

/**
 * Map error codes to failure categories
 */
export function categorizeFailure(errorCode: string): FailureCategory {
  const normalizedCode = errorCode.toLowerCase();

  if (normalizedCode.includes('fraud') || normalizedCode.includes('suspicious')) {
    return 'FRAUD_DETECTED';
  }
  if (normalizedCode.includes('declined') || normalizedCode.includes('rejected')) {
    return 'PROVIDER_DECLINED';
  }
  if (normalizedCode.includes('insufficient') || normalizedCode.includes('balance')) {
    return 'INSUFFICIENT_FUNDS';
  }
  if (normalizedCode.includes('card') || normalizedCode.includes('expired') || normalizedCode.includes('cvc')) {
    return 'CARD_ERROR';
  }
  if (normalizedCode.includes('network') || normalizedCode.includes('connection')) {
    return 'NETWORK_ERROR';
  }
  if (normalizedCode.includes('timeout')) {
    return 'TIMEOUT';
  }
  if (normalizedCode.includes('kyc') || normalizedCode.includes('verification')) {
    return 'KYC_REQUIRED';
  }
  if (normalizedCode.includes('limit') || normalizedCode.includes('exceeded')) {
    return 'LIMIT_EXCEEDED';
  }

  return 'UNKNOWN';
}

/**
 * Factory function to create a failed transaction event payload
 */
export function createFailedTransactionEventPayload(
  transaction: any,
  tenantId: string,
  cascadeAttempted: boolean,
  providersAttempted: number,
  additionalMetadata?: Record<string, any>,
): TransactionFailedEvent['payload'] {
  return {
    transactionId: transaction.id,
    playerId: transaction.userId,
    tenantId,
    transactionType: transaction.type,
    amount: transaction.amount,
    currency: transaction.currency,
    errorCode: transaction.errorCode || 'UNKNOWN',
    errorMessage: transaction.errorMessage || 'Transaction failed',
    providerCode: transaction.provider?.code || 'unknown',
    cascadeAttempted,
    providersAttempted,
    fraudScore: transaction.fraudScore,
    isFlagged: transaction.isFlagged || false,
    failureCategory: categorizeFailure(transaction.errorCode || ''),
    failedAt: new Date().toISOString(),
    metadata: {
      userIp: transaction.userIp,
      paymentMethod: transaction.paymentMethod,
      ...additionalMetadata,
    },
  };
}
