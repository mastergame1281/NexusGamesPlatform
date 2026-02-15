import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';

export const WEBHOOK_PROVIDER_KEY = 'webhook_provider';

type IpMode = 'enforce' | 'log' | 'bypass';

/**
 * Decorator to specify which payment provider's IP whitelist to use
 */
export const WebhookProvider = (provider: string) =>
  (target: any, key?: string, descriptor?: PropertyDescriptor) => {
    Reflect.defineMetadata(WEBHOOK_PROVIDER_KEY, provider, descriptor?.value || target);
  };

/**
 * IP whitelist configuration per provider
 * Can be overridden via environment variables
 */
const DEFAULT_WHITELISTS: Record<string, string[]> = {
  pay2local: [
    // Pay2Local non-AWS IPs (DigitalOcean legacy)
    '139.59.37.176',
    // Pay2Local — AWS ap-south-1 broad ranges (IPs change frequently)
    '3.6.0.0/15',
    '3.108.0.0/14',
    '13.126.0.0/15',
    '13.200.0.0/14',
    '13.204.0.0/14',
    '13.232.0.0/14',
    '15.206.0.0/15',
    '35.154.0.0/16',
    '43.204.0.0/15',
    '52.66.0.0/16',
    '65.0.0.0/14',
  ],
  stripe: [
    // Stripe webhook IPs - they publish these
    '3.18.12.63',
    '3.130.192.231',
    '13.235.14.237',
    '13.235.122.149',
    '18.211.135.69',
    '35.154.171.200',
    '52.15.183.38',
    '54.88.130.119',
    '54.88.130.237',
    '54.187.174.169',
    '54.187.205.235',
    '54.187.216.72',
  ],
};

@Injectable()
export class WebhookIpGuard implements CanActivate {
  private readonly logger = new Logger(WebhookIpGuard.name);
  private whitelists: Record<string, string[]> = {};
  private ipModes: Record<string, IpMode> = {};

  constructor(
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
  ) {
    this.loadWhitelists();
  }

  private loadWhitelists() {
    // Load from env or use defaults
    const pay2localIps = this.configService.get<string>('PAY2LOCAL_WEBHOOK_IPS');
    const stripeIps = this.configService.get<string>('STRIPE_WEBHOOK_IPS');

    this.whitelists = {
      pay2local: pay2localIps
        ? pay2localIps.split(',').map((ip) => ip.trim())
        : DEFAULT_WHITELISTS.pay2local,
      stripe: stripeIps
        ? stripeIps.split(',').map((ip) => ip.trim())
        : DEFAULT_WHITELISTS.stripe,
    };

    // Load per-provider IP modes (enforce | log | bypass)
    for (const provider of Object.keys(this.whitelists)) {
      const envKey = `${provider.toUpperCase()}_IP_MODE`;
      const modeValue = this.configService.get<string>(envKey);
      if (modeValue && ['enforce', 'log', 'bypass'].includes(modeValue)) {
        this.ipModes[provider] = modeValue as IpMode;
      } else {
        this.ipModes[provider] = 'enforce';
      }
    }

    // Always allow localhost in development
    const isDev = this.configService.get<string>('NODE_ENV') === 'development';
    if (isDev) {
      Object.keys(this.whitelists).forEach((provider) => {
        this.whitelists[provider].push('127.0.0.1', '::1', '::ffff:127.0.0.1');
      });
    }

    this.logger.log(`Loaded webhook IP whitelists for: ${Object.keys(this.whitelists).join(', ')}`);
    const nonDefault = Object.entries(this.ipModes).filter(([, m]) => m !== 'enforce');
    if (nonDefault.length > 0) {
      this.logger.log(`IP modes: ${nonDefault.map(([p, m]) => `${p}=${m}`).join(', ')}`);
    }
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const provider = this.reflector.get<string>(WEBHOOK_PROVIDER_KEY, context.getHandler());

    if (!provider) {
      this.logger.warn('WebhookIpGuard used without @WebhookProvider decorator');
      return false;
    }

    const providerKey = provider.toLowerCase();
    const clientIp = this.getClientIp(request);
    const whitelist = this.whitelists[providerKey] || [];

    // Check if global bypass is enabled (for testing only - should be false in prod)
    const bypassEnabled = this.configService.get<string>('WEBHOOK_IP_BYPASS') === 'true';
    if (bypassEnabled) {
      this.logger.warn(`IP whitelist bypass enabled for ${provider} webhook from ${clientIp}`);
      return true;
    }

    // Check per-provider mode
    const mode = this.ipModes[providerKey] || 'enforce';

    if (mode === 'bypass') {
      this.logger.warn(`IP check bypassed for ${provider} webhook from ${clientIp} (mode=bypass)`);
      return true;
    }

    const isAllowed = this.isIpAllowed(clientIp, whitelist);

    if (!isAllowed) {
      if (mode === 'log') {
        this.logger.warn(
          `[LOG-ONLY] ${provider} webhook from non-whitelisted IP: ${clientIp} — allowing (mode=log, relying on signature verification)`,
        );
        return true;
      }

      this.logger.warn(
        `Blocked ${provider} webhook from unauthorized IP: ${clientIp}`,
      );
      throw new ForbiddenException(`IP ${clientIp} not allowed for ${provider} webhooks`);
    }

    this.logger.debug(`Allowed ${provider} webhook from IP: ${clientIp}`);
    return true;
  }

  private getClientIp(request: Request): string {
    // Cloudflare sets cf-connecting-ip to the true client IP
    const cfIp = request.headers['cf-connecting-ip'];
    if (cfIp) {
      return Array.isArray(cfIp) ? cfIp[0] : cfIp;
    }

    // Check various headers for the real client IP
    const forwardedFor = request.headers['x-forwarded-for'];
    const realIp = request.headers['x-real-ip'];

    if (forwardedFor) {
      // x-forwarded-for can be comma-separated list, first is the client
      const ips = Array.isArray(forwardedFor)
        ? forwardedFor[0]
        : forwardedFor.split(',')[0];
      return ips.trim();
    }

    if (realIp) {
      return Array.isArray(realIp) ? realIp[0] : realIp;
    }

    return request.ip || request.socket.remoteAddress || '';
  }

  private isIpAllowed(clientIp: string, whitelist: string[]): boolean {
    // Normalize IPv6-mapped IPv4 addresses
    const normalizedIp = clientIp.replace(/^::ffff:/, '');

    for (const entry of whitelist) {
      if (entry.includes('/')) {
        // CIDR notation
        if (this.isIpInCidr(normalizedIp, entry)) {
          return true;
        }
      } else {
        // Exact match
        const normalizedEntry = entry.replace(/^::ffff:/, '');
        if (normalizedIp === normalizedEntry) {
          return true;
        }
      }
    }

    return false;
  }

  private isIpInCidr(ip: string, cidr: string): boolean {
    try {
      const [range, bits] = cidr.split('/');
      const mask = parseInt(bits, 10);

      const ipNum = this.ipToNumber(ip);
      const rangeNum = this.ipToNumber(range);

      if (ipNum === null || rangeNum === null) {
        return false;
      }

      const maskNum = ~(2 ** (32 - mask) - 1);
      return (ipNum & maskNum) === (rangeNum & maskNum);
    } catch {
      return false;
    }
  }

  private ipToNumber(ip: string): number | null {
    const parts = ip.split('.');
    if (parts.length !== 4) {
      return null;
    }

    let num = 0;
    for (const part of parts) {
      const n = parseInt(part, 10);
      if (isNaN(n) || n < 0 || n > 255) {
        return null;
      }
      num = (num << 8) + n;
    }

    return num >>> 0; // Convert to unsigned
  }
}
