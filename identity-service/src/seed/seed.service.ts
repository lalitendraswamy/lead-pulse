import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { CONFIG, Role } from '../common';
import { PasswordService } from '../auth/password.service';
import { IdentityConfig } from '../config/config';
import { UsersRepository } from '../users/users.repository';

export type SeedResult = 'created' | 'exists' | 'skipped';

/** Ensures the single seeded Manager exists. Idempotent: runs on every start and via `npm run seed`. */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);
  /** Outcome of the seeding done at startup (read by the `npm run seed` script). */
  lastResult: SeedResult = 'skipped';

  constructor(
    @Inject(CONFIG) private readonly config: IdentityConfig,
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.lastResult = await this.seedManager();
  }

  async seedManager(): Promise<SeedResult> {
    const email = this.config.SEED_MANAGER_EMAIL.toLowerCase();
    if (await this.users.findByEmail(email)) return 'exists';
    if (!this.config.SEED_MANAGER_PASSWORD) {
      this.logger.warn('SEED_MANAGER_PASSWORD is not set; the seed Manager was not created');
      return 'skipped';
    }
    await this.users.create({
      name: this.config.SEED_MANAGER_NAME,
      email,
      passwordHash: await this.passwords.hash(this.config.SEED_MANAGER_PASSWORD),
      role: Role.MANAGER,
      isSeed: true,
    });
    this.logger.log({ event: 'seed.manager_created', email }, 'Seed Manager created');
    return 'created';
  }
}
