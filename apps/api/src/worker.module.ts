import { Module } from '@nestjs/common';
import { GenerationModule } from './applications/generation.module.js';
import { ConfigModule } from './config/config.module.js';
import { IngestionProcessor } from './jobs/ingestion.processor.js';
import { JobsModule } from './jobs/jobs.module.js';
import { LoggingModule } from './logging/logging.module.js';
import { MatchingModule } from './matching/matching.module.js';
import { PdfModule } from './pdf/pdf.module.js';
import { ResumeExtractionModule } from './profile/resume-extraction.module.js';
import { QueuesModule, redisConnection } from './queues/queues.module.js';

@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    redisConnection('worker'),
    QueuesModule,
    JobsModule,
    MatchingModule,
    GenerationModule,
    PdfModule,
    ResumeExtractionModule,
  ],
  providers: [IngestionProcessor],
})
export class WorkerModule {}
