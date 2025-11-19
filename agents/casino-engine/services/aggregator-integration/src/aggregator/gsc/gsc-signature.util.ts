import * as crypto from 'crypto';

/**
 * GSC Signature Utility
 *
 * Generates and verifies MD5 signatures for GSC API communication.
 * Signature format: md5(request_time + secret_key + action + operator_code)
 */
export class GscSignatureUtil {
  /**
   * Generate signature for outgoing API requests
   * Format: md5(request_time + secret_key + action + operator_code)
   */
  static generateSignature(
    operatorCode: string,
    secretKey: string,
    action: string,
    requestTime: number
  ): string {
    const payload = `${requestTime}${secretKey}${action}${operatorCode}`;
    return crypto.createHash('md5').update(payload).digest('hex');
  }

  /**
   * Verify signature from incoming callbacks
   * Format: md5(operator_code + request_time + action + secret_key)
   */
  static verifyCallbackSignature(
    operatorCode: string,
    secretKey: string,
    action: string,
    requestTime: number,
    providedSignature: string
  ): boolean {
    const payload = `${operatorCode}${requestTime}${action}${secretKey}`;
    const expectedSignature = crypto.createHash('md5').update(payload).digest('hex');
    return expectedSignature === providedSignature;
  }

  /**
   * Generate current timestamp in seconds
   */
  static getCurrentTimestamp(): number {
    return Math.floor(Date.now() / 1000);
  }

  /**
   * Check if request time is within acceptable window
   * Default: 5 minutes
   */
  static isRequestTimeValid(requestTime: number, windowMinutes: number = 5): boolean {
    const now = GscSignatureUtil.getCurrentTimestamp();
    const windowSeconds = windowMinutes * 60;
    return Math.abs(now - requestTime) <= windowSeconds;
  }
}
