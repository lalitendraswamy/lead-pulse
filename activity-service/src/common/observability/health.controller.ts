import { Controller, Get, HttpCode, Res } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Response } from 'express';
import { Connection } from 'mongoose';
import { Public } from '../auth/internal-auth';

/** Liveness (process up) and readiness (MongoDB reachable) for services that own data. */
@Controller('health')
export class MongoHealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Public()
  @Get('live')
  @HttpCode(200)
  live(): { status: string } {
    return { status: 'ok' };
  }

  @Public()
  @Get('ready')
  async ready(
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ status: string; mongo: string }> {
    let mongo = 'down';
    try {
      if (this.connection.readyState === 1 && this.connection.db) {
        await this.connection.db.admin().ping();
        mongo = 'up';
      }
    } catch {
      mongo = 'down';
    }
    if (mongo !== 'up') res.status(503);
    return { status: mongo === 'up' ? 'ok' : 'unavailable', mongo };
  }
}
