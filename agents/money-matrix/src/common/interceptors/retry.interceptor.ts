import 'reflect-metadata';
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Observable, throwError, timer } from 'rxjs';
import { catchError, retry, mergeMap } from 'rxjs/operators';
import { Reflector } from '@nestjs/core';

export const RETRY_OPTIONS_KEY = 'retry_options';

export interface RetryOptions {
  maxRetries?: number;
  delayMs?: number;
  exponentialBackoff?: boolean;
  retryableStatuses?: number[];
  retryableErrors?: string[];
}

export const Retry = (options: RetryOptions = {}) => {
  return (target: any, propertyKey: string, descriptor: PropertyDescriptor) => {
    Reflect.defineMetadata(RETRY_OPTIONS_KEY, options, descriptor.value);
    return descriptor;
  };
};

@Injectable()
export class RetryInterceptor implements NestInterceptor {
  private readonly logger = new Logger(RetryInterceptor.name);

  private readonly defaultOptions: Required<RetryOptions> = {
    maxRetries: 3,
    delayMs: 1000,
    exponentialBackoff: true,
    retryableStatuses: [408, 429, 500, 502, 503, 504],
    retryableErrors: [
      'ECONNREFUSED',
      'ETIMEDOUT',
      'ECONNRESET',
      'EPIPE',
      'ENOTFOUND',
    ],
  };

  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const handler = context.getHandler();
    const customOptions = Reflect.getMetadata(RETRY_OPTIONS_KEY, handler) || {};
    const options = { ...this.defaultOptions, ...customOptions };

    let attempt = 0;

    return next.handle().pipe(
      catchError((error) => {
        attempt++;

        if (!this.shouldRetry(error, options, attempt)) {
          return throwError(() => error);
        }

        const delay = options.exponentialBackoff
          ? options.delayMs * Math.pow(2, attempt - 1)
          : options.delayMs;

        this.logger.warn(
          `Retry attempt ${attempt}/${options.maxRetries} after ${delay}ms - ${error.message}`,
        );

        return timer(delay).pipe(
          mergeMap(() => {
            if (attempt >= options.maxRetries) {
              return throwError(() => error);
            }
            return next.handle();
          }),
        );
      }),
      retry({
        count: options.maxRetries,
        delay: (error, retryCount) => {
          if (!this.shouldRetry(error, options, retryCount)) {
            return throwError(() => error);
          }

          const delay = options.exponentialBackoff
            ? options.delayMs * Math.pow(2, retryCount - 1)
            : options.delayMs;

          this.logger.warn(
            `Retry attempt ${retryCount}/${options.maxRetries} after ${delay}ms`,
          );

          return timer(delay);
        },
      }),
    );
  }

  private shouldRetry(
    error: any,
    options: Required<RetryOptions>,
    attempt: number,
  ): boolean {
    if (attempt > options.maxRetries) {
      return false;
    }

    // Check if it's a retryable HTTP status
    if (error instanceof HttpException) {
      const status = error.getStatus();
      return options.retryableStatuses.includes(status);
    }

    // Check if it's a retryable error code
    if (error.code && options.retryableErrors.includes(error.code)) {
      return true;
    }

    // Check for network errors
    if (error.isAxiosError && !error.response) {
      return true;
    }

    return false;
  }
}
