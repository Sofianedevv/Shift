import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { GenerationProcessor } from './generation.processor.js';
import { GenerationService } from './generation.service.js';

/** Réservé au worker : son processeur consomme la file dès le démarrage. */
@Module({
  imports: [AiModule, DatabaseModule, QueuesModule],
  providers: [GenerationService, GenerationProcessor],
})
export class GenerationModule {}
