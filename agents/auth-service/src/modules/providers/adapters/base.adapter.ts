/**
 * Base Provider Authentication Adapter
 * Abstract interface for external provider authentication
 */
export interface ProviderAuthConfig {
  secretKey: string;
  operatorCode?: string;
  ipWhitelist?: string[];
  timestampWindow?: number; // seconds
  [key: string]: any;
}

export interface VerificationContext {
  valid: boolean;
  providerId?: string;
  metadata?: Record<string, any>;
  error?: string;
}

export abstract class BaseProviderAdapter {
  constructor(protected config: ProviderAuthConfig) {}

  /**
   * Verify incoming request from external provider
   */
  abstract verifyRequest(
    headers: Record<string, string | string[] | undefined>,
    body: any,
  ): Promise<VerificationContext>;

  /**
   * Generate signature for outgoing request to provider
   */
  abstract generateSignature(params: any): string;

  /**
   * Verify IP whitelist
   */
  protected verifyIpWhitelist(clientIp: string): boolean {
    if (!this.config.ipWhitelist || this.config.ipWhitelist.length === 0) {
      return true; // No whitelist = allow all
    }

    return this.config.ipWhitelist.includes(clientIp);
  }

  /**
   * Verify timestamp window
   */
  protected verifyTimestamp(timestamp: number, windowSeconds: number = 300): boolean {
    const now = Math.floor(Date.now() / 1000);
    const diff = Math.abs(now - timestamp);
    return diff <= windowSeconds;
  }

  /**
   * Extract client IP from headers
   */
  protected extractClientIp(headers: Record<string, string | string[] | undefined>): string {
    const forwarded = headers['x-forwarded-for'];
    if (forwarded) {
      const ip = Array.isArray(forwarded) ? forwarded[0] : forwarded;
      return ip.split(',')[0].trim();
    }

    const realIp = headers['x-real-ip'];
    if (realIp && !Array.isArray(realIp)) {
      return realIp;
    }

    return '';
  }
}
