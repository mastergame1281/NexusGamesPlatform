import * as crypto from 'crypto';

/**
 * GSC Signature Utility
 *
 * Generates and verifies MD5 signatures for GSC API communication.
 *
 * IMPORTANT: Different signature formats for different API types:
 * - Operator APIs (outgoing): md5(request_time + secret_key + action + operator_code)
 * - Wallet/Callback APIs (incoming): md5(operator_code + request_time + action + secret_key)
 */
export class GscSignatureUtil {
  /**
   * Generate signature for Operator API requests (outgoing calls to GSC)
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
   * Generate signature for Wallet/Callback API verification (incoming calls from GSC)
   * Format: md5(operator_code + request_time + action + secret_key)
   */
  static generateCallbackSignature(
    operatorCode: string,
    secretKey: string,
    action: string,
    requestTime: number
  ): string {
    const payload = `${operatorCode}${requestTime}${action}${secretKey}`;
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
    const expectedSignature = GscSignatureUtil.generateCallbackSignature(
      operatorCode,
      secretKey,
      action,
      requestTime
    );
    try {
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature),
        Buffer.from(providedSignature)
      );
    } catch {
      // timingSafeEqual throws when buffers have different lengths — signatures don't match
      return false;
    }
  }

  /**
   * Generate current timestamp in seconds (for callback APIs)
   */
  static getCurrentTimestamp(): number {
    return Math.floor(Date.now() / 1000);
  }

  /**
   * Generate current timestamp in milliseconds (for operator APIs)
   */
  static getCurrentTimestampMs(): number {
    return Date.now();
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
