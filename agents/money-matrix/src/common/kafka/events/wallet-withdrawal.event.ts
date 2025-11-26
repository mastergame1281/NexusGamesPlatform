/**
 * Event emitted when a withdrawal status changes
 * Topic: wallet.transactions.withdrawal
 *
 * Consumed by:
 * - Analytics/Data Hub: Track cash-out metrics
 * - Gammatrix Core: Audit logging
 * - Compliance Engine: AML monitoring
 */
export interface WalletWithdrawalEvent {
  eventId: string;
  eventType: 'wallet.transactions.withdrawal';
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

    /** Withdrawal amount requested */
    amount: string;

    /** Net amount to be paid out (after fees) */
    netAmount: string;

    /** Fee amount deducted */
    feeAmount: string;

    /** Currency code */
    currency: string;

    /** Current status of withdrawal */
    status: WithdrawalStatus;

    /** Payment method for payout */
    paymentMethod: string;

    /** Payment provider code */
    providerCode: string;

    /** Provider's external transaction ID (when available) */
    externalTransactionId?: string;

    /** Timestamp when withdrawal was initiated */
    initiatedAt: string;

    /** Timestamp when withdrawal was completed (if applicable) */
    completedAt?: string;

    /** Additional metadata */
    metadata: {
      /** User's IP address */
      userIp?: string;
      /** Bank account or destination details (masked) */
      destinationMasked?: string;
      /** KYC verification status at withdrawal time */
      kycVerified?: boolean;
      /** Estimated processing time in hours */
      estimatedProcessingTime?: number;
      /** Reason for rejection/failure (if applicable) */
      failureReason?: string;
      /** Any additional data */
      [key: string]: any;
    };
  };
}

export type WithdrawalStatus =
  | 'INITIATED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED'
  | 'REJECTED';

/**
 * Factory function to create a withdrawal event payload
 */
export function createWithdrawalEventPayload(
  transaction: any,
  walletId: string,
  tenantId: string,
  status: WithdrawalStatus,
  additionalMetadata?: Record<string, any>,
): WalletWithdrawalEvent['payload'] {
  return {
    transactionId: transaction.id,
    playerId: transaction.userId,
    tenantId,
    walletId,
    amount: transaction.amount,
    netAmount: transaction.netAmount,
    feeAmount: transaction.fee,
    currency: transaction.currency,
    status,
    paymentMethod: transaction.paymentMethod,
    providerCode: transaction.provider?.code || 'unknown',
    externalTransactionId: transaction.externalTransactionId,
    initiatedAt: transaction.createdAt?.toISOString() || new Date().toISOString(),
    completedAt: transaction.completedAt?.toISOString(),
    metadata: {
      userIp: transaction.userIp,
      kycVerified: additionalMetadata?.kycVerified,
      estimatedProcessingTime: additionalMetadata?.estimatedProcessingTime,
      failureReason: transaction.errorMessage,
      ...additionalMetadata,
    },
  };
}
