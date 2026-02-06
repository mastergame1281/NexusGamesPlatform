/**
 * SMS Provider Abstraction Layer
 *
 * Defines the contract for SMS providers (Twilio, AWS SNS, etc.)
 * Supports multi-tenant provider routing and fallback.
 */

export interface SmsOptions {
  /** Sender ID or phone number override */
  senderId?: string;
  /** Maximum message segments (for long messages) */
  maxSegments?: number;
  /** Message encoding: 'GSM' (160 chars) or 'UCS2' (70 chars for unicode) */
  encoding?: 'GSM' | 'UCS2';
  /** Provider-specific metadata */
  metadata?: Record<string, unknown>;
  /** Tenant ID for multi-tenant routing */
  tenantId?: string;
  /** Callback URL for delivery status updates */
  statusCallbackUrl?: string;
}

export interface SmsResult {
  /** Whether the send request was accepted by the provider */
  success: boolean;
  /** Provider-assigned message ID */
  messageId: string;
  /** Provider name that handled the message */
  provider: string;
  /** Current status of the message */
  status: SmsDeliveryStatus;
  /** Number of message segments used */
  segments?: number;
  /** Provider-specific raw response */
  providerResponse?: Record<string, unknown>;
  /** Error message if send failed */
  error?: string;
}

export enum SmsDeliveryStatus {
  QUEUED = 'queued',
  SENT = 'sent',
  DELIVERED = 'delivered',
  UNDELIVERED = 'undelivered',
  FAILED = 'failed',
  UNKNOWN = 'unknown',
}

export interface DeliveryStatus {
  /** Provider-assigned message ID */
  messageId: string;
  /** Current delivery status */
  status: SmsDeliveryStatus;
  /** Timestamp of the status update */
  updatedAt: Date;
  /** Error code if delivery failed */
  errorCode?: string;
  /** Error message if delivery failed */
  errorMessage?: string;
  /** Provider-specific raw status data */
  providerData?: Record<string, unknown>;
}

/**
 * Abstract SMS provider interface.
 * All SMS providers must implement this contract.
 */
export interface SmsProvider {
  /**
   * Send an SMS message
   * @param to Recipient phone number in E.164 format (e.g., +1234567890)
   * @param message Message body text
   * @param options Optional send parameters
   * @returns Result with message ID and initial status
   */
  sendSms(to: string, message: string, options?: SmsOptions): Promise<SmsResult>;

  /**
   * Get the delivery status of a previously sent message
   * @param messageId Provider-assigned message ID
   * @returns Current delivery status
   */
  getDeliveryStatus(messageId: string): Promise<DeliveryStatus>;

  /**
   * Get the provider name identifier
   * @returns Provider name string (e.g., 'twilio', 'aws-sns')
   */
  getProviderName(): string;

  /**
   * Check if the provider is properly configured and ready to send
   * @returns Whether the provider can accept send requests
   */
  isConfigured(): boolean;
}
