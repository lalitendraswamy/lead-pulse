import { Controller, Get, Inject, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CONFIG } from '../common';
import { GatewayConfig } from '../config/config';

/** Gateway liveness, and readiness = every downstream service reports ready. */
@Controller('health')
export class GatewayHealthController {
  constructor(@Inject(CONFIG) private readonly config: GatewayConfig) {}

  @Get('live')
  live(): { status: string } {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response) {
    const services = {
      'identity-service': this.config.IDENTITY_SERVICE_URL,
      'lead-service': this.config.LEAD_SERVICE_URL,
      'activity-service': this.config.ACTIVITY_SERVICE_URL,
    };
    const entries = await Promise.all(
      Object.entries(services).map(async ([name, url]) => {
        try {
          const r = await fetch(new URL('/health/ready', url), {
            signal: AbortSignal.timeout(2000),
          });
          return [name, r.ok ? 'up' : 'down'] as const;
        } catch {
          return [name, 'down'] as const;
        }
      }),
    );
    const allUp = entries.every(([, s]) => s === 'up');
    if (!allUp) res.status(503);
    return { status: allUp ? 'ok' : 'degraded', services: Object.fromEntries(entries) };
  }
}
