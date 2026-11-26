import {
  ArgumentMetadata,
  Injectable,
  PipeTransform,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { Types } from 'mongoose';
import { AppException } from '../errors/app.exception';
import { ErrorDetail } from '../errors/error-codes';
import { LIMITS } from '../constants/limits';

function flatten(errors: ValidationError[], parent = ''): ErrorDetail[] {
  return errors.flatMap((e) => {
    const field = parent ? `${parent}.${e.property}` : e.property;
    const own = Object.entries(e.constraints ?? {}).map(([rule, message]) => ({
      field,
      rule,
      message,
    }));
    return [...own, ...flatten(e.children ?? [], field)];
  });
}

/**
 * Global validation: unknown fields are rejected (blocks `{"$gt": ""}`-style operator injection),
 * payloads are transformed into DTO class instances, and failures use the standard error body.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    stopAtFirstError: false,
    exceptionFactory: (errors) => {
      const details = flatten(errors);
      return AppException.validation(details[0]?.message ?? 'Validation failed', details);
    },
  });
}

/** Rejects anything that is not a 24-hex ObjectId before a query is made. */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string, metadata: ArgumentMetadata): string {
    if (typeof value !== 'string' || !Types.ObjectId.isValid(value) || value.length !== 24) {
      const field = metadata.data ?? 'id';
      throw AppException.field(field, 'objectId', `${field} must be a valid id`);
    }
    return value;
  }
}

export class PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LIMITS.page.maxLimit)
  limit: number = LIMITS.page.defaultLimit;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paged<T> {
  data: T[];
  meta: PageMeta;
}

export function paged<T>(data: T[], total: number, page: number, limit: number): Paged<T> {
  return { data, meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

export interface CursorMeta {
  nextCursor: string | null;
  hasMore: boolean;
}

export interface CursorPage<T> {
  data: T[];
  meta: CursorMeta;
}

export interface TimelineCursor {
  occurredAt: string;
  id: string;
}

export function encodeCursor(cursor: TimelineCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeCursor(raw: string): TimelineCursor {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as TimelineCursor;
    if (
      typeof parsed.occurredAt !== 'string' ||
      Number.isNaN(Date.parse(parsed.occurredAt)) ||
      !Types.ObjectId.isValid(parsed.id)
    ) {
      throw new Error('bad cursor');
    }
    return parsed;
  } catch {
    throw AppException.field('cursor', 'cursor', 'cursor is invalid');
  }
}

/** Escapes user input before it is used inside a RegExp (prefix search). */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
