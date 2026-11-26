import { DynamicModule, INestApplication, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AllExceptionsFilter } from './errors/all-exceptions.filter';
import { createValidationPipe } from './validation/validation';
import { stopTracing } from './tracing';

export interface BootstrapOptions {
  port: number;
  host: string;
  /** Extra setup, e.g. cookie-parser in identity-service. */
  configure?: (app: NestExpressApplication) => void;
}

/** Applies the same hardening, validation, error handling and logging to every service. */
export function applyServiceDefaults(app: INestApplication): void {
  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(createValidationPipe());
  app.enableShutdownHooks();
}

export async function bootstrapService(
  module: Type<unknown> | DynamicModule,
  options: BootstrapOptions,
): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(module, { bufferLogs: true });
  app.useBodyParser('json', { limit: '100kb' });
  app.disable('x-powered-by');
  options.configure?.(app);
  applyServiceDefaults(app);

  const shutdown = async () => {
    await app.close();
    await stopTracing();
    process.exit(0);
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  // Services listen on localhost only: the gateway is the single public entry point.
  await app.listen(options.port, options.host);
  app.get(Logger).log(`listening on http://${options.host}:${options.port}`);
}
