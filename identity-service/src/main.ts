import './instrument';
import cookieParser from 'cookie-parser';
import { bootstrapService } from './common';
import { AppModule } from './app.module';
import { loadIdentityConfig } from './config/config';

async function main(): Promise<void> {
  const config = loadIdentityConfig();
  await bootstrapService(AppModule.register(config), {
    port: config.PORT,
    host: config.HOST,
    configure: (app) => {
      app.use(cookieParser());
      app.set('trust proxy', 'loopback');
    },
  });
}

main().catch((err: Error) => {
  // Configuration errors are printed plainly so a missing .env value is obvious.
  console.error(`identity-service failed to start:\n${err.message}`);
  process.exit(1);
});
