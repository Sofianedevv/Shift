import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module.js';
import { IngestionProcessor } from './jobs/ingestion.processor.js';
import { JobsModule } from './jobs/jobs.module.js';
import { LoggingModule } from './logging/logging.module.js';
import { MatchingModule } from './matching/matching.module.js';
import { QueuesModule, redisConnection } from './queues/queues.module.js';

@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    redisConnection('worker'),
    QueuesModule,
    JobsModule,
    MatchingModule,
  ],
  providers: [IngestionProcessor],
})
export class WorkerModule {}
