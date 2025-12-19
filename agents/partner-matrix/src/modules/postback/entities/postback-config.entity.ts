export interface PostbackConfig {
  url: string;
  method: 'GET' | 'POST';
  enabled: boolean;
  events: PostbackEvent[];
  parameters: Record<string, string>; // Macro templates like {playerId}, {amount}
  headers?: Record<string, string>;
  securityConfig?: PostbackSecurityConfig;
  retryConfig?: PostbackRetryConfig;
}

export interface PostbackSecurityConfig {
  type: 'signature' | 'token' | 'none';
  secret?: string; // For signature generation
  token?: string; // For bearer token auth
  ipWhitelist?: string[]; // Optional IP whitelist for webhooks
}

export interface PostbackRetryConfig {
  maxAttempts: number; // Default: 3
  backoffMultiplier: number; // Default: 2 (exponential)
  initialDelay: number; // Default: 60000 (1 minute)
  maxDelay: number; // Default: 3600000 (1 hour)
}

export enum PostbackEvent {
  REGISTRATION = 'registration',
  FIRST_DEPOSIT = 'first_deposit',
  DEPOSIT = 'deposit',
  QUALIFYING_DEPOSIT = 'qualifying_deposit',
  WITHDRAWAL = 'withdrawal',
  CONVERSION = 'conversion',
}

export interface PostbackData {
  affiliateId: string;
  affiliateCode: string;
  playerId: string;
  clickId?: string;
  event: PostbackEvent;
  amount?: number;
  currency?: string;
  transactionId?: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

export interface PostbackResponse {
  success: boolean;
  statusCode?: number;
  response?: string;
  error?: string;
  attemptNumber: number;
  nextRetryAt?: Date;
}
