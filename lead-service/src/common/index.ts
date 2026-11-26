/** Building blocks used across this service (errors, validation, config, auth, observability). */
export * from './constants/enums';
export * from './constants/limits';
export * from './errors/error-codes';
export * from './errors/app.exception';
export * from './errors/all-exceptions.filter';
export * from './validation/validation';
export * from './config/env';
export * from './auth/internal-auth';
export * from './http/internal-http.client';
export * from './observability/metrics';
export * from './observability/logger';
export * from './observability/observability.module';
export * from './observability/health.controller';
export * from './utils/dates';
export * from './utils/normalize';
export * from './contracts/api';
export * from './bootstrap';
