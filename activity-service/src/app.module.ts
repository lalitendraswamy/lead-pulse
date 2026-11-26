import { DynamicModule, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  CONFIG,
  InternalAuthModule,
  InternalTokenService,
  MongoHealthController,
  ObservabilityModule,
  ServiceName,
} from './common';
import { ActivitiesController, EventsInternalController } from './activities/activities.controller';
import { ActivitiesRepository } from './activities/activities.repository';
import { ActivitiesService } from './activities/activities.service';
import { Activity, ActivitySchema } from './activities/activity.schema';
import { LeadClient } from './clients/lead.client';
import { ActivityConfig } from './config/config';

@Module({})
export class AppModule {
  static register(config: ActivityConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ObservabilityModule.forService({
          service: ServiceName.ACTIVITY,
          logLevel: config.LOG_LEVEL,
          prettyLogs: config.NODE_ENV === 'development',
        }),
        InternalAuthModule.forService({
          self: ServiceName.ACTIVITY,
          secret: config.INTERNAL_JWT_SECRET,
        }),
        MongooseModule.forRoot(config.MONGO_URI, {
          dbName: config.MONGO_DB_NAME,
          appName: ServiceName.ACTIVITY,
          maxPoolSize: 5,
        }),
        MongooseModule.forFeature([{ name: Activity.name, schema: ActivitySchema }]),
      ],
      controllers: [ActivitiesController, EventsInternalController, MongoHealthController],
      providers: [
        { provide: CONFIG, useValue: config },
        {
          provide: LeadClient,
          useFactory: (tokens: InternalTokenService) =>
            new LeadClient(config.LEAD_SERVICE_URL, tokens),
          inject: [InternalTokenService],
        },
        ActivitiesRepository,
        ActivitiesService,
      ],
    };
  }
}
