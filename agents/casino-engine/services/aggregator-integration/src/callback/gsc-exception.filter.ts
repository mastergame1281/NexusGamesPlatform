import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  BadRequestException,
  HttpException,
  Logger
} from '@nestjs/common';
import { Response } from 'express';
import { GscErrorCode } from '../aggregator/gsc/gsc.types';

/**
 * GSC Exception Filter
 *
 * GSC expects HTTP 200 with error codes in the response body.
 * This filter catches validation and other errors and returns
 * proper GSC-formatted error responses.
 */
@Catch()
export class GscExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GscExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest();

    // Only apply to seamless callback endpoints
    if (!request.path?.includes('/seamless/')) {
      // For non-seamless endpoints, let the default handler process it
      if (exception instanceof HttpException) {
        response.status(exception.getStatus()).json(exception.getResponse());
      } else {
        response.status(500).json({ message: 'Internal server error' });
      }
      return;
    }

    this.logger.warn(`GSC callback exception: ${exception}`);

    // Determine error code based on exception type
    let errorCode = GscErrorCode.INTERNAL_ERROR;
    let errorMessage = 'Internal error';

    if (exception instanceof BadRequestException) {
      // Validation error - return signature error code (GSC uses this for invalid requests)
      errorCode = GscErrorCode.INVALID_SIGNATURE;
      const exceptionResponse = exception.getResponse() as any;
      errorMessage = Array.isArray(exceptionResponse.message)
        ? exceptionResponse.message.join(', ')
        : exceptionResponse.message || 'Invalid request';
    } else if (exception instanceof HttpException) {
      errorMessage = exception.message;
    } else if (exception instanceof Error) {
      errorMessage = exception.message;
    }

    // Return GSC-formatted error response with HTTP 200
    // Format depends on endpoint type
    if (request.path?.includes('/pushbetdata')) {
      // PushBetData returns simple {code, message}
      response.status(200).json({
        code: errorCode,
        message: errorMessage
      });
    } else {
      // Balance/Withdraw/Deposit return {data: [...]}
      // Return empty data array with the error
      response.status(200).json({
        data: [{
          code: errorCode,
          message: errorMessage,
          balance: 0,
          before_balance: 0,
          member_account: '',
          product_code: 0
        }]
      });
    }
  }
}
