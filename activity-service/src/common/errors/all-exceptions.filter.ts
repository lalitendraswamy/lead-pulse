import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Error as MongooseError } from 'mongoose';
import { AppException } from './app.exception';
import { ERROR_STATUS, ErrorBody, ErrorCode } from './error-codes';
import { REQUEST_ID_HEADER } from '../constants/limits';

const STATUS_TO_CODE: Record<number, ErrorCode> = {
  400: ErrorCode.VALIDATION_FAILED,
  401: ErrorCode.UNAUTHENTICATED,
  403: ErrorCode.NOT_PERMITTED,
  404: ErrorCode.NOT_FOUND,
  409: ErrorCode.CONFLICT,
  413: ErrorCode.VALIDATION_FAILED,
  422: ErrorCode.RULE_VIOLATION,
  429: ErrorCode.RATE_LIMITED,
  503: ErrorCode.UPSTREAM_UNAVAILABLE,
};

interface MongoServerErrorLike {
  name?: string;
  code?: number;
  keyValue?: Record<string, unknown>;
}

/**
 * Converts every thrown value into the standard error body:
 * `{ error: { code, message, details?, requestId } }`.
 * Stack traces and internal messages never leave the service outside development.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  constructor(private readonly exposeInternals = process.env.NODE_ENV === 'development') {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { id?: string }>();
    const requestId = (req.id as string | undefined) ?? (req.headers[REQUEST_ID_HEADER] as string);

    const body = this.toBody(exception);
    body.error.requestId = requestId;
    const status = ERROR_STATUS[body.error.code];

    if (status >= 500) {
      this.logger.error(
        { err: exception, requestId, code: body.error.code },
        exception instanceof Error ? exception.message : 'Unhandled error',
      );
    }
    if (!res.headersSent) {
      res.status(status).json(body);
    }
  }

  toBody(exception: unknown): ErrorBody {
    if (exception instanceof AppException) {
      return {
        error: { code: exception.code, message: exception.message, details: exception.details },
      };
    }

    if (exception instanceof MongooseError.VersionError) {
      return { error: { code: ErrorCode.CONFLICT, message: AppException.staleVersion().message } };
    }
    if (exception instanceof MongooseError.ValidationError) {
      return {
        error: {
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Validation failed',
          details: Object.values(exception.errors).map((e) => ({
            field: e.path,
            rule: e.kind,
            message: e.message,
          })),
        },
      };
    }
    if (exception instanceof MongooseError.CastError) {
      return {
        error: {
          code: ErrorCode.VALIDATION_FAILED,
          message: `Invalid value for ${exception.path}`,
          details: [{ field: exception.path, rule: 'type' }],
        },
      };
    }

    const mongo = exception as MongoServerErrorLike;
    if (mongo?.code === 11000) {
      const field = Object.keys(mongo.keyValue ?? {})[0] ?? 'unknown';
      return {
        error: {
          code: ErrorCode.CONFLICT,
          message: `A record with this ${field} already exists`,
          details: [{ field, rule: 'unique' }],
        },
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code =
        STATUS_TO_CODE[status] ??
        (status >= 500 ? ErrorCode.INTERNAL : ErrorCode.VALIDATION_FAILED);
      const response = exception.getResponse();
      const message =
        typeof response === 'string'
          ? response
          : ((response as { message?: string | string[] }).message?.toString() ??
            exception.message);
      return {
        error: {
          code,
          message: status === HttpStatus.NOT_FOUND ? 'Route not found' : message,
        },
      };
    }

    // SyntaxError from a malformed JSON body
    if ((exception as { type?: string })?.type === 'entity.parse.failed') {
      return { error: { code: ErrorCode.VALIDATION_FAILED, message: 'Malformed JSON body' } };
    }
    if ((exception as { type?: string })?.type === 'entity.too.large') {
      return { error: { code: ErrorCode.VALIDATION_FAILED, message: 'Request body too large' } };
    }

    return {
      error: {
        code: ErrorCode.INTERNAL,
        message:
          this.exposeInternals && exception instanceof Error
            ? exception.message
            : 'Something went wrong. Please try again.',
      },
    };
  }
}
