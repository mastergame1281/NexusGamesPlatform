import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

/**
 * Security Headers Interceptor - OWASP Top 10, ISO 27001 A.14.1
 *
 * Implements OWASP security headers to prevent common web vulnerabilities
 * Complies with PCI DSS 6.5 secure coding requirements
 */
@Injectable()
export class SecurityHeadersInterceptor implements NestInterceptor {
  private readonly logger = new Logger(SecurityHeadersInterceptor.name);
  private readonly isDevelopment: boolean;

  constructor(private readonly configService: ConfigService) {
    this.isDevelopment =
      this.configService.get<string>('NODE_ENV') === 'development';
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const response = context.switchToHttp().getResponse();
    const request = context.switchToHttp().getRequest();

    // Apply security headers before sending response
    this.applySecurityHeaders(response, request);

    return next.handle().pipe(
      tap(() => {
        // Add rate limit headers if available
        if (request.rateLimitHeaders) {
          Object.entries(request.rateLimitHeaders).forEach(([key, value]) => {
            response.setHeader(key, value);
          });
        }

        // Log security header application
        if (this.isDevelopment) {
          this.logger.debug(
            `Security headers applied to ${request.method} ${request.url}`,
          );
        }
      }),
    );
  }

  /**
   * Apply OWASP security headers
   * PCI DSS 6.5: Secure coding practices
   *
   * @param response - HTTP response
   * @param request - HTTP request
   */
  private applySecurityHeaders(response: any, request: any): void {
    // X-Content-Type-Options
    // Prevents MIME type sniffing
    // OWASP: Protection against XSS via MIME confusion
    response.setHeader('X-Content-Type-Options', 'nosniff');

    // X-Frame-Options
    // Prevents clickjacking attacks
    // OWASP: Clickjacking protection
    response.setHeader('X-Frame-Options', 'DENY');

    // X-XSS-Protection
    // Enable browser XSS filter
    // OWASP: XSS protection (legacy browsers)
    response.setHeader('X-XSS-Protection', '1; mode=block');

    // Strict-Transport-Security (HSTS)
    // Force HTTPS connections
    // PCI DSS 4.1: Use strong cryptography for transmission
    if (!this.isDevelopment) {
      response.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains; preload',
      );
    }

    // Content-Security-Policy (CSP)
    // Prevents XSS, data injection, and other code injection attacks
    // OWASP: Defense in depth against XSS
    const csp = this.buildContentSecurityPolicy();
    response.setHeader('Content-Security-Policy', csp);

    // Referrer-Policy
    // Control referrer information sent
    // ISO 27001 A.13.2: Information transfer
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    // Permissions-Policy (formerly Feature-Policy)
    // Control browser features and APIs
    // OWASP: Limit attack surface
    const permissionsPolicy = this.buildPermissionsPolicy();
    response.setHeader('Permissions-Policy', permissionsPolicy);

    // X-Permitted-Cross-Domain-Policies
    // Control Adobe Flash and PDF cross-domain requests
    response.setHeader('X-Permitted-Cross-Domain-Policies', 'none');

    // Cross-Origin-Embedder-Policy
    // Prevent cross-origin resource access
    response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');

    // Cross-Origin-Opener-Policy
    // Isolate browsing context
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');

    // Cross-Origin-Resource-Policy
    // Prevent cross-origin resource loading
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

    // Remove server fingerprinting headers
    // ISO 27001 A.14.1: Security in development
    response.removeHeader('X-Powered-By');
    response.removeHeader('Server');

    // Cache-Control for sensitive endpoints
    // PCI DSS 3.4: Render PAN unreadable
    if (this.isSensitiveEndpoint(request.url)) {
      response.setHeader(
        'Cache-Control',
        'no-store, no-cache, must-revalidate, private',
      );
      response.setHeader('Pragma', 'no-cache');
      response.setHeader('Expires', '0');
    }
  }

  /**
   * Build Content Security Policy
   * OWASP: Comprehensive CSP for modern applications
   *
   * @returns CSP header value
   */
  private buildContentSecurityPolicy(): string {
    const directives = [
      "default-src 'self'", // Only allow resources from same origin
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // Allow inline scripts (adjust for production)
      "style-src 'self' 'unsafe-inline'", // Allow inline styles
      "img-src 'self' data: https:", // Allow images from self and HTTPS
      "font-src 'self' data:", // Allow fonts from self and data URIs
      "connect-src 'self'", // API calls to same origin only
      "frame-ancestors 'none'", // Don't allow embedding
      "base-uri 'self'", // Restrict base tag
      "form-action 'self'", // Forms submit to same origin
      "object-src 'none'", // Block plugins
      "media-src 'self'", // Media from same origin
      "worker-src 'self'", // Web workers from same origin
      "manifest-src 'self'", // Web manifest from same origin
      "upgrade-insecure-requests", // Upgrade HTTP to HTTPS
    ];

    // Add report-uri in production
    if (!this.isDevelopment) {
      const reportUri = this.configService.get<string>('CSP_REPORT_URI');
      if (reportUri) {
        directives.push(`report-uri ${reportUri}`);
      }
    }

    return directives.join('; ');
  }

  /**
   * Build Permissions Policy
   * OWASP: Restrict browser features
   *
   * @returns Permissions-Policy header value
   */
  private buildPermissionsPolicy(): string {
    const policies = [
      'accelerometer=()', // Disable accelerometer
      'ambient-light-sensor=()', // Disable ambient light sensor
      'autoplay=()', // Disable autoplay
      'battery=()', // Disable battery status
      'camera=()', // Disable camera access
      'display-capture=()', // Disable screen capture
      'document-domain=()', // Disable document.domain
      'encrypted-media=()', // Disable encrypted media
      'execution-while-not-rendered=()', // Disable background execution
      'execution-while-out-of-viewport=()', // Disable out-of-viewport execution
      'fullscreen=()', // Disable fullscreen
      'geolocation=()', // Disable geolocation
      'gyroscope=()', // Disable gyroscope
      'magnetometer=()', // Disable magnetometer
      'microphone=()', // Disable microphone
      'midi=()', // Disable MIDI access
      'navigation-override=()', // Disable navigation override
      'payment=()', // Disable payment API
      'picture-in-picture=()', // Disable picture-in-picture
      'publickey-credentials-get=()', // Disable WebAuthn
      'sync-xhr=()', // Disable synchronous XHR
      'usb=()', // Disable USB access
      'wake-lock=()', // Disable wake lock
      'xr-spatial-tracking=()', // Disable XR tracking
    ];

    return policies.join(', ');
  }

  /**
   * Check if endpoint handles sensitive data
   * PCI DSS 3.4: Protect stored cardholder data
   *
   * @param url - Request URL
   * @returns True if endpoint is sensitive
   */
  private isSensitiveEndpoint(url: string): boolean {
    const sensitivePatterns = [
      '/auth/',
      '/login',
      '/register',
      '/password',
      '/payment',
      '/card',
      '/kyc',
      '/identity',
      '/admin',
      '/internal',
    ];

    return sensitivePatterns.some((pattern) =>
      url.toLowerCase().includes(pattern),
    );
  }
}
