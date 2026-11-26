import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { CONFIG, InternalTokenService, ObservabilityModule, ServiceName } from './common';
import { GatewayConfig } from './config/config';
import { GatewayHealthController } from './health/health.controller';
import { GatewayMiddleware } from './routing/gateway.middleware';

@Module({})
export class AppModule implements NestModule {
  static register(config: GatewayConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ObservabilityModule.forService({
          service: ServiceName.GATEWAY,
          logLevel: config.LOG_LEVEL,
          prettyLogs: config.NODE_ENV === 'development',
        }),
      ],
      controllers: [GatewayHealthController],
      providers: [
        { provide: CONFIG, useValue: config },
        {
          provide: InternalTokenService,
          useValue: new InternalTokenService({
            self: ServiceName.GATEWAY,
            secret: config.INTERNAL_JWT_SECRET,
          }),
        },
        GatewayMiddleware,
      ],
    };
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(GatewayMiddleware).forRoutes('api/*path');
  }
}
