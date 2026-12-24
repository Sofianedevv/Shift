import { Controller, Get, Logger, Res } from '@nestjs/common';
import type { HealthResponse } from '@shift/shared';
import type { ServerResponse } from 'node:http';
import { PrismaService } from '../database/prisma.service.js';
import { JobQueues } from '../queues/job-queues.service.js';

@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
  ) {}

  @Get()
  async check(@Res({ passthrough: true }) response: ServerResponse): Promise<HealthResponse> {
    const [database, redis] = await Promise.all([
      this.probe('PostgreSQL', this.prisma.$queryRaw`SELECT 1`),
      this.probe('Redis', this.queues.ping()),
    ]);
    const healthy = database === 'up' && redis === 'up';
    if (!healthy) response.statusCode = 503;
    return { status: healthy ? 'ok' : 'error', database, redis };
  }

  private async probe(dependency: string, check: Promise<unknown>): Promise<'up' | 'down'> {
    try {
      await check;
      return 'up';
    } catch (err) {
      this.logger.error({ err, dependency, msg: 'Dépendance injoignable' });
      return 'down';
    }
  }
}
