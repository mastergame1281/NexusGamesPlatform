export interface PaymentRequest {
  paymentId: string;
  affiliateId: string;
  amount: number;
  currency: string;
  accountDetails: any;
  reference: string;
}

export interface PaymentResponse {
  success: boolean;
  transactionId?: string;
  error?: string;
  metadata?: any;
}

export interface IPaymentAdapter {
  /**
   * Process a payment using the specific payment method
   */
  processPayment(request: PaymentRequest): Promise<PaymentResponse>;

  /**
   * Validate account details for the payment method
   */
  validateAccountDetails(details: any): boolean;

  /**
   * Get the name of the payment method
   */
  getMethodName(): string;
}
