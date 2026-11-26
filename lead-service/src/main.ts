import './instrument';
import { bootstrapService } from './common';
import { AppModule } from './app.module';
import { loadLeadConfig } from './config/config';

async function main(): Promise<void> {
  const config = loadLeadConfig();
  await bootstrapService(AppModule.register(config), { port: config.PORT, host: config.HOST });
}

main().catch((err: Error) => {
  console.error(`lead-service failed to start:\n${err.message}`);
  process.exit(1);
});
