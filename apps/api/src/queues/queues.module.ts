import { BullModule } from '@nestjs/bullmq';
import { type DynamicModule, Module } from '@nestjs/common';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { JobQueues } from './job-queues.service.js';
import {
  GENERATION_QUEUE,
  INGESTION_QUEUE,
  MATCHING_QUEUE,
  PDF_QUEUE,
  RESUME_QUEUE,
} from './queue-names.js';

/** À importer une fois par processus ; l'API échoue vite sans Redis, le worker attend son retour. */
export function redisConnection(process: 'api' | 'worker'): DynamicModule {
  return BullModule.forRootAsync({
    inject: [ENV],
    useFactory: (env: Env) => ({
      connection: {
        url: env.REDIS_URL,
        ...(process === 'api' ? { enableOfflineQueue: false } : { maxRetriesPerRequest: null }),
      },
      defaultJobOptions: { removeOnComplete: true, removeOnFail: true },
    }),
  });
}

@Module({
  imports: [
    BullModule.registerQueue(
      { name: INGESTION_QUEUE },
      { name: MATCHING_QUEUE },
      { name: GENERATION_QUEUE },
      { name: PDF_QUEUE },
      { name: RESUME_QUEUE },
    ),
  ],
  providers: [JobQueues],
  exports: [JobQueues],
})
export class QueuesModule {}
