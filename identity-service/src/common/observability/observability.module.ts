import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { loggerParams } from './logger';
import { HttpMetricsMiddleware, initMetrics, MetricsController } from './metrics';

export interface ObservabilityOptions {
  service: string;
  logLevel: string;
  prettyLogs: boolean;
}

/** Logging, request IDs and Prometheus metrics, wired the same way in every service. */
@Module({})
export class ObservabilityModule implements NestModule {
  static forService(options: ObservabilityOptions): DynamicModule {
    initMetrics(options.service);
    return {
      module: ObservabilityModule,
      imports: [
        LoggerModule.forRoot(loggerParams(options.service, options.logLevel, options.prettyLogs)),
      ],
      controllers: [MetricsController],
      providers: [HttpMetricsMiddleware],
    };
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(HttpMetricsMiddleware).forRoutes('*path');
  }
}
