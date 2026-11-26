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
import { ActivityClient, IdentityClient } from './clients/clients';
import { LeadConfig } from './config/config';
import { LeadQueriesService } from './leads/lead-queries.service';
import { Lead, LeadSchema } from './leads/lead.schema';
import {
  DashboardController,
  LeadsController,
  LeadsInternalController,
  OverviewController,
} from './leads/leads.controller';
import { LeadsRepository } from './leads/leads.repository';
import { LeadsService } from './leads/leads.service';
import { OutboxDispatcher } from './outbox/outbox.dispatcher';
import { OutboxRepository } from './outbox/outbox.repository';
import { OutboxRecord, OutboxSchema } from './outbox/outbox.schema';

@Module({})
export class AppModule {
  static register(config: LeadConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ObservabilityModule.forService({
          service: ServiceName.LEAD,
          logLevel: config.LOG_LEVEL,
          prettyLogs: config.NODE_ENV === 'development',
        }),
        InternalAuthModule.forService({
          self: ServiceName.LEAD,
          secret: config.INTERNAL_JWT_SECRET,
        }),
        MongooseModule.forRoot(config.MONGO_URI, {
          dbName: config.MONGO_DB_NAME,
          appName: ServiceName.LEAD,
          maxPoolSize: 10,
        }),
        MongooseModule.forFeature([
          { name: Lead.name, schema: LeadSchema },
          { name: OutboxRecord.name, schema: OutboxSchema },
        ]),
      ],
      controllers: [
        LeadsController,
        DashboardController,
        OverviewController,
        LeadsInternalController,
        MongoHealthController,
      ],
      providers: [
        { provide: CONFIG, useValue: config },
        {
          provide: IdentityClient,
          useFactory: (tokens: InternalTokenService) =>
            new IdentityClient(config.IDENTITY_SERVICE_URL, tokens),
          inject: [InternalTokenService],
        },
        {
          provide: ActivityClient,
          useFactory: (tokens: InternalTokenService) =>
            new ActivityClient(config.ACTIVITY_SERVICE_URL, tokens),
          inject: [InternalTokenService],
        },
        LeadsRepository,
        OutboxRepository,
        LeadsService,
        LeadQueriesService,
        OutboxDispatcher,
      ],
    };
  }
}
