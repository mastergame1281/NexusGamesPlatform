/**
 * JB007 Payment Gateway DTOs and Interfaces
 * https://jb007.cloud - Redirect-based payment gateway
 */

export interface JB007Config {
  apiKey: string;        // API-KEY header value
  baseUrl: string;       // https://secure.jb007.cloud
  successUrl: string;    // Redirect after success
  cancelUrl: string;     // Redirect after cancel
}

// Payment creation request
export interface JB007CreatePaymentRequest {
  cus_name: string;
  cus_email: string;
  amount: number;
  success_url: string;
  cancel_url: string;
  meta_data?: Record<string, any>;
}

// Payment creation response
export interface JB007CreatePaymentResponse {
  status: boolean;
  message: string;
  payment_url?: string;
}

// Verification request
export interface JB007VerifyRequest {
  transaction_id: string;
}

// Verification response
export interface JB007VerifyResponse {
  status: 'COMPLETED' | 'PENDING' | 'ERROR';
  cus_name: string;
  cus_email: string;
  amount: string;
  transaction_id: string;
  metadata: string;
  payment_method: string;
}

// Redirect callback query params (from success_url/cancel_url)
export interface JB007RedirectParams {
  transactionId: string;
  paymentMethod: string;
  paymentAmount: string;
  paymentFee: string;
  status: string;
}
