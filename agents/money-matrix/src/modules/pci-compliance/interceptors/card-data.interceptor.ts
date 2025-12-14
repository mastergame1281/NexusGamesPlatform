import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { CardMaskingService } from '../services/card-masking.service';

/**
 * PCI DSS Requirement 3.3: Mask PAN when displayed
 * Automatically mask card data in API responses
 */
@Injectable()
export class CardDataInterceptor implements NestInterceptor {
  private readonly logger = new Logger(CardDataInterceptor.name);

  constructor(private readonly cardMaskingService: CardMaskingService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((data) => {
        if (!data) {
          return data;
        }

        // Recursively mask card data in response
        return this.maskCardData(data);
      }),
    );
  }

  /**
   * Recursively traverse and mask card data
   */
  private maskCardData(obj: any): any {
    if (obj === null || obj === undefined) {
      return obj;
    }

    // Handle arrays
    if (Array.isArray(obj)) {
      return obj.map((item) => this.maskCardData(item));
    }

    // Handle objects
    if (typeof obj === 'object') {
      const masked: any = {};

      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          // Mask PAN fields
          if (this.isPANField(key) && typeof obj[key] === 'string') {
            const panValue = obj[key];
            if (this.looksLikePAN(panValue)) {
              const maskedResult = this.cardMaskingService.maskPan(panValue);
              masked[key] = maskedResult.maskedPan;
              masked[`${key}Last4`] = maskedResult.last4;
              masked[`${key}First6`] = maskedResult.first6;
              if (maskedResult.cardBrand) {
                masked.cardBrand = maskedResult.cardBrand;
              }
              continue;
            }
          }

          // Remove sensitive fields entirely
          if (this.isSensitiveField(key)) {
            masked[key] = '***REDACTED***';
            continue;
          }

          // Recursively process nested objects
          masked[key] = this.maskCardData(obj[key]);
        }
      }

      return masked;
    }

    return obj;
  }

  /**
   * Check if field name indicates PAN data
   */
  private isPANField(fieldName: string): boolean {
    const panFields = [
      'pan',
      'cardNumber',
      'card_number',
      'cardNo',
      'card_no',
      'creditCardNumber',
      'credit_card_number',
    ];

    return panFields.some((field) =>
      fieldName.toLowerCase().includes(field.toLowerCase()),
    );
  }

  /**
   * Check if field is sensitive and should be redacted
   */
  private isSensitiveField(fieldName: string): boolean {
    const sensitiveFields = [
      'cvv',
      'cvv2',
      'cvc',
      'securityCode',
      'security_code',
      'pin',
      'password',
      'encryptionKey',
      'encryption_key',
      'privateKey',
      'private_key',
      'apiSecret',
      'api_secret',
    ];

    return sensitiveFields.some((field) =>
      fieldName.toLowerCase().includes(field.toLowerCase()),
    );
  }

  /**
   * Heuristic to detect if string looks like a PAN
   */
  private looksLikePAN(value: string): boolean {
    if (!value || typeof value !== 'string') {
      return false;
    }

    // Remove common separators
    const cleaned = value.replace(/[\s\-]/g, '');

    // Check if it's numeric and correct length
    if (!/^\d+$/.test(cleaned)) {
      return false;
    }

    if (cleaned.length < 13 || cleaned.length > 19) {
      return false;
    }

    // Validate using Luhn algorithm
    return this.cardMaskingService.validatePan(cleaned);
  }
}

/**
 * Decorator to enable automatic card masking on controller methods
 */
export const MaskCardData = () => {
  return (target: any, propertyKey: string, descriptor: PropertyDescriptor) => {
    // Mark method for card masking
    Reflect.defineMetadata('maskCardData', true, descriptor.value);
    return descriptor;
  };
};
