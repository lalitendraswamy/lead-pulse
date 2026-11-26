import './instrument';
import { bootstrapService } from './common';
import { AppModule } from './app.module';
import { loadActivityConfig } from './config/config';

async function main(): Promise<void> {
  const config = loadActivityConfig();
  await bootstrapService(AppModule.register(config), { port: config.PORT, host: config.HOST });
}

main().catch((err: Error) => {
  console.error(`activity-service failed to start:\n${err.message}`);
  process.exit(1);
});
