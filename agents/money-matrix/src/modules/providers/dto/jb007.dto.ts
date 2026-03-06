/**
 * JB007 Payment Gateway DTOs
 * https://secure.jb007.cloud - Redirect-based payment gateway
 */

export interface JB007Config {
  apiKey: string;
  baseUrl: string;       // https://secure.jb007.cloud
  successUrl: string;
  cancelUrl: string;
}

export interface JB007CreatePaymentRequest {
  amount: string;
  success_url: string;
  cancel_url: string;
  metadata?: Record<string, any>;
}

export interface JB007CreatePaymentResponse {
  status: number;        // 1 = success, 0 = fail
  message: string;
  payment_url?: string;
}

export interface JB007VerifyRequest {
  transaction_id: string;
}

export interface JB007VerifyResponse {
  status: string;        // 'COMPLETED' | 'PENDING' | 'ERROR'
  amount: string;
  transaction_id: string;
  metadata: string;
  payment_method: string;
}

export interface JB007WithdrawalRequest {
  amount: string;
  transaction_id: string;
  user_id: string;
  user_mobile: string;
  wallet_name: string;
  domain_name: string;
}

export interface JB007WithdrawalResponse {
  callback_url?: string;
  status?: number;       // 0 = error
  message?: string;
}

export interface JB007WithdrawalCallbackPayload {
  transactionId: string;
  wallet: string;
  Amount: string;
  mobile: string;
  status: string;        // 'pending' | 'completed' | 'failed'
}
