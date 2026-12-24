import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { IngestionService } from './ingestion.service.js';
import { JobsController } from './jobs.controller.js';
import { OffersService } from './offers.service.js';

@Module({
  imports: [DatabaseModule, QueuesModule],
  controllers: [JobsController],
  providers: [IngestionService, OffersService],
  exports: [IngestionService],
})
export class JobsModule {}
