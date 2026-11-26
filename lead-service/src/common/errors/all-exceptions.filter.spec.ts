import { NotFoundException } from '@nestjs/common';
import { Error as MongooseError } from 'mongoose';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { AppException } from './app.exception';
import { ErrorCode } from './error-codes';

describe('AllExceptionsFilter.toBody', () => {
  const filter = new AllExceptionsFilter(false);

  it('passes AppException through unchanged', () => {
    const body = filter.toBody(AppException.field('email', 'isEmail', 'email must be valid'));
    expect(body.error.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(body.error.details?.[0].field).toBe('email');
  });

  it('maps duplicate keys to CONFLICT', () => {
    const body = filter.toBody({ code: 11000, keyValue: { email: 'a@b.c' } });
    expect(body.error.code).toBe(ErrorCode.CONFLICT);
    expect(body.error.details?.[0].field).toBe('email');
  });

  it('maps optimistic-lock failures to CONFLICT', () => {
    const err = Object.create(MongooseError.VersionError.prototype) as Error;
    expect(filter.toBody(err).error.code).toBe(ErrorCode.CONFLICT);
  });

  it('maps unknown routes to NOT_FOUND', () => {
    expect(filter.toBody(new NotFoundException()).error.code).toBe(ErrorCode.NOT_FOUND);
  });

  it('hides internal error messages', () => {
    const body = filter.toBody(new Error('db password is hunter2'));
    expect(body.error.code).toBe(ErrorCode.INTERNAL);
    expect(body.error.message).not.toContain('hunter2');
  });
});
