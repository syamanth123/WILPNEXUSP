import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { ConfigService } from '../config/config.service';

export type HealthStatus = 'ok' | 'degraded';

@Injectable()
export class HealthService {
  constructor(
    @Inject('PG_POOL') private readonly db: Pool,
    private readonly config: ConfigService,
  ) {}

  async getHealth() {
    let database: 'up' | 'down' = 'up';
    let details: string | undefined;

    try {
      await this.db.query('SELECT 1');
    } catch (error: any) {
      database = 'down';
      details = error?.message || 'Database ping failed';
    }

    const status: HealthStatus = database === 'up' ? 'ok' : 'degraded';

    return {
      status,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      environment: this.config.nodeEnv,
      version: this.config.appVersion,
      checks: {
        database,
      },
      ...(details ? { details } : {}),
    };
  }
}
