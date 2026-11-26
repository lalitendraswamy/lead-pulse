import { DynamicModule, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  CONFIG,
  InternalAuthModule,
  MongoHealthController,
  ObservabilityModule,
  ServiceName,
} from './common';
import { AccessTokenService } from './auth/access-token.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { PasswordService } from './auth/password.service';
import { RefreshToken, RefreshTokenSchema } from './auth/refresh-token.schema';
import { RefreshTokenService } from './auth/refresh-token.service';
import { RefreshTokensRepository, RefreshTokenStore } from './auth/refresh-tokens.repository';
import { IdentityConfig } from './config/config';
import { Invite, InviteSchema } from './invites/invite.schema';
import { InvitesController } from './invites/invites.controller';
import { InvitesRepository } from './invites/invites.repository';
import { InvitesService } from './invites/invites.service';
import { SeedService } from './seed/seed.service';
import { User, UserSchema } from './users/user.schema';
import { UsersController, UsersInternalController } from './users/users.controller';
import { UsersRepository } from './users/users.repository';
import { UsersService } from './users/users.service';

@Module({})
export class AppModule {
  static register(config: IdentityConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ObservabilityModule.forService({
          service: ServiceName.IDENTITY,
          logLevel: config.LOG_LEVEL,
          prettyLogs: config.NODE_ENV === 'development',
        }),
        InternalAuthModule.forService({
          self: ServiceName.IDENTITY,
          secret: config.INTERNAL_JWT_SECRET,
        }),
        MongooseModule.forRoot(config.MONGO_URI, {
          dbName: config.MONGO_DB_NAME,
          appName: ServiceName.IDENTITY,
          maxPoolSize: 5,
        }),
        MongooseModule.forFeature([
          { name: User.name, schema: UserSchema },
          { name: Invite.name, schema: InviteSchema },
          { name: RefreshToken.name, schema: RefreshTokenSchema },
        ]),
      ],
      controllers: [
        AuthController,
        UsersController,
        UsersInternalController,
        InvitesController,
        MongoHealthController,
      ],
      providers: [
        { provide: CONFIG, useValue: config },
        UsersRepository,
        InvitesRepository,
        { provide: RefreshTokenStore, useClass: RefreshTokensRepository },
        {
          provide: RefreshTokenService,
          useFactory: (store: RefreshTokenStore) => new RefreshTokenService(store),
          inject: [RefreshTokenStore],
        },
        {
          provide: AccessTokenService,
          useFactory: () => new AccessTokenService(config.JWT_PRIVATE_KEY_B64),
        },
        PasswordService,
        AuthService,
        UsersService,
        InvitesService,
        SeedService,
      ],
    };
  }
}
