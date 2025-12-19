import { Logger } from '@nestjs/common';

const logger = new Logger('URLSecurityUtil');

/**
 * Validates that a URL is safe to send HTTP requests to
 * Protects against SSRF (Server-Side Request Forgery) attacks
 *
 * @param url - The URL to validate
 * @returns true if the URL is safe, false otherwise
 */
export function isUrlSafe(url: string): boolean {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();

    // Only allow HTTP and HTTPS protocols
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      logger.warn(`Blocked postback URL - invalid protocol: ${parsed.protocol}`);
      return false;
    }

    // Block localhost and loopback addresses
    if (hostname === 'localhost' || hostname.startsWith('127.')) {
      logger.warn(`Blocked postback URL - localhost/loopback: ${hostname}`);
      return false;
    }

    // Block private IP ranges (RFC 1918)
    // 10.0.0.0/8 - Private network
    if (/^10\./.test(hostname)) {
      logger.warn(`Blocked postback URL - private IP range 10.x: ${hostname}`);
      return false;
    }

    // 172.16.0.0/12 - Private network
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) {
      logger.warn(`Blocked postback URL - private IP range 172.16-31.x: ${hostname}`);
      return false;
    }

    // 192.168.0.0/16 - Private network
    if (/^192\.168\./.test(hostname)) {
      logger.warn(`Blocked postback URL - private IP range 192.168.x: ${hostname}`);
      return false;
    }

    // Block link-local addresses (169.254.0.0/16)
    if (/^169\.254\./.test(hostname)) {
      logger.warn(`Blocked postback URL - link-local address: ${hostname}`);
      return false;
    }

    // Block internal/local domain names
    const blockedDomains = [
      '.local',
      '.internal',
      '.localhost',
      '.lan',
      '.corp',
    ];

    for (const blocked of blockedDomains) {
      if (hostname.endsWith(blocked) || hostname === blocked.slice(1)) {
        logger.warn(`Blocked postback URL - internal domain: ${hostname}`);
        return false;
      }
    }

    // In production, enforce HTTPS only
    if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
      logger.warn(`Blocked postback URL - non-HTTPS in production: ${parsed.protocol}//${hostname}`);
      return false;
    }

    // URL is safe
    return true;
  } catch (error) {
    logger.error(`Invalid URL format: ${url}`, error);
    return false;
  }
}

/**
 * Masks sensitive values for logging
 * Shows only the first 4 characters, rest replaced with asterisks
 *
 * @param value - The sensitive value to mask
 * @returns Masked string (e.g., "abcd********")
 */
export function maskSecret(value: string | undefined): string {
  if (!value) {
    return '****';
  }

  if (value.length <= 4) {
    return '****';
  }

  const visible = value.slice(0, 4);
  const masked = '*'.repeat(Math.min(value.length - 4, 8));
  return `${visible}${masked}`;
}
