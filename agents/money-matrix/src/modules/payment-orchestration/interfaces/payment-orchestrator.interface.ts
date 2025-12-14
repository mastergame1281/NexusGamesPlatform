import {
  DepositRequest,
  DepositResult,
  WithdrawalRequest,
  WithdrawalResult,
  PaymentMethod,
  ProviderSelection,
  ProviderHealth,
} from '../types';

export interface IPaymentOrchestrator {
  /**
   * Initiate deposit with smart provider routing
   */
  initiateDeposit(request: DepositRequest): Promise<DepositResult>;

  /**
   * Get available payment methods for player
   * Filtered by: country, currency, KYC level, limits
   */
  getAvailableDepositMethods(
    playerId: string,
    tenantId: string,
    amount?: number,
    currency?: string,
  ): Promise<PaymentMethod[]>;

  /**
   * Handle payment callback/webhook
   */
  handlePaymentCallback(
    provider: string,
    payload: unknown,
  ): Promise<CallbackResult>;

  /**
   * Initiate withdrawal with validation
   */
  initiateWithdrawal(request: WithdrawalRequest): Promise<WithdrawalResult>;

  /**
   * Get available withdrawal methods
   * Prefers: same method as deposit (AML requirement)
   */
  getAvailableWithdrawalMethods(
    playerId: string,
    tenantId: string,
    amount: number,
    currency: string,
  ): Promise<PaymentMethod[]>;

  /**
   * Cancel pending withdrawal
   */
  cancelWithdrawal(
    withdrawalId: string,
    playerId: string,
    tenantId: string,
  ): Promise<CancellationResult>;

  /**
   * Get optimal provider for transaction
   */
  selectProvider(
    method: string,
    amount: number,
    currency: string,
    country: string,
    tenantId: string,
  ): Promise<ProviderSelection>;

  /**
   * Check provider health
   */
  getProviderHealth(provider: string): Promise<ProviderHealth>;
}

export interface CallbackResult {
  success: boolean;
  transactionId?: string;
  status?: string;
  message?: string;
}

export interface CancellationResult {
  success: boolean;
  withdrawalId: string;
  message?: string;
}
