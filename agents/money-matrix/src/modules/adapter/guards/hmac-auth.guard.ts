import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { Request } from 'express';

/**
 * HMAC-SHA256 authentication guard for the NativePay adapter endpoints.
 *
 * NativePay signs every request with HMAC-SHA256 over the JSON body using
 * a shared secret (NATIVEPAY_WEBHOOK_SECRET). The signature is transmitted
 * in the x-signature request header (lowercase hex).
 *
 * Security properties:
 * - Uses crypto.timingSafeEqual to prevent timing-based side-channel attacks
 * - Skips verification only in development mode when no secret is configured
 * - Rejects requests with missing or malformed signatures in production
 */
@Injectable()
export class HmacAuthGuard implements CanActivate {
  private readonly logger = new Logger(HmacAuthGuard.name);

  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const signature = request.headers['x-signature'] as string | undefined;

    const secret = this.configService.get<string>('NATIVEPAY_WEBHOOK_SECRET');

    // In development, allow requests through if no secret is configured
    if (!secret) {
      const isDevelopment = this.configService.get<string>('NODE_ENV') === 'development';
      if (isDevelopment) {
        this.logger.warn(
          'HmacAuthGuard: NATIVEPAY_WEBHOOK_SECRET not configured — skipping HMAC check in development mode',
        );
        return true;
      }
      this.logger.error('HmacAuthGuard: NATIVEPAY_WEBHOOK_SECRET is not configured');
      throw new UnauthorizedException('Adapter authentication is not configured');
    }

    if (!signature) {
      this.logger.warn('HmacAuthGuard: missing x-signature header');
      throw new UnauthorizedException('Missing x-signature header');
    }

    // Obtain the raw body for signature computation.
    // rawBody is populated by the NestJS raw body middleware (enabled in main.ts via bodyParser).
    // Fallback to re-serialising the parsed body if rawBody is absent.
    const rawBody: string =
      (request as any).rawBody?.toString() ?? JSON.stringify(request.body ?? {});

    const computedSignature = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    const receivedSig = signature.toLowerCase();
    const expectedSig = computedSignature.toLowerCase();

    if (receivedSig.length !== expectedSig.length) {
      this.logger.warn('HmacAuthGuard: signature length mismatch — rejecting request');
      throw new UnauthorizedException('Invalid signature');
    }

    let valid: boolean;
    try {
      valid = crypto.timingSafeEqual(
        Buffer.from(receivedSig),
        Buffer.from(expectedSig),
      );
    } catch {
      valid = false;
    }

    if (!valid) {
      this.logger.warn('HmacAuthGuard: HMAC signature verification failed');
      throw new UnauthorizedException('Invalid signature');
    }

    this.logger.debug('HmacAuthGuard: signature verified successfully');
    return true;
  }
}
