import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { ResumeExtractionProcessor } from './resume-extraction.processor.js';
import { ResumeExtractionService } from './resume-extraction.service.js';

/** Réservé au worker : son processeur consomme la file dès le démarrage. */
@Module({
  imports: [AiModule, DatabaseModule, QueuesModule],
  providers: [ResumeExtractionService, ResumeExtractionProcessor],
})
export class ResumeExtractionModule {}
