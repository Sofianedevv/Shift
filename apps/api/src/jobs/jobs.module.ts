import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { IngestionService } from './ingestion.service.js';
import { JobFeedService } from './job-feed.service.js';
import { JobsController } from './jobs.controller.js';
import { OffersService } from './offers.service.js';

@Module({
  imports: [AuthModule, DatabaseModule, QueuesModule],
  controllers: [JobsController],
  providers: [IngestionService, JobFeedService, OffersService],
  exports: [IngestionService],
})
export class JobsModule {}
