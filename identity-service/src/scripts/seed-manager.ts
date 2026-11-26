import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { loadIdentityConfig } from '../config/config';
import { SeedService } from '../seed/seed.service';

/** `npm run seed`: creates the single Manager from SEED_MANAGER_* if it does not exist yet. */
async function run(): Promise<void> {
  const config = loadIdentityConfig();
  const app = await NestFactory.createApplicationContext(AppModule.register(config), {
    logger: ['error', 'warn'],
  });
  // Application bootstrap already ran the idempotent seed; report what it did.
  const result = app.get(SeedService).lastResult;
  await app.close();
  const messages = {
    created: `Seed Manager created: ${config.SEED_MANAGER_EMAIL}`,
    exists: `Seed Manager already exists: ${config.SEED_MANAGER_EMAIL}`,
    skipped: 'SEED_MANAGER_PASSWORD is empty in apps/identity-service/.env; nothing created',
  };
  console.log(messages[result]);
}

run().catch((err: Error) => {
  console.error(`Seeding failed:\n${err.message}`);
  process.exit(1);
});
