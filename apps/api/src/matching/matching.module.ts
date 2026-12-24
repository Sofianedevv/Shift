import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { MatchingProcessor } from './matching.processor.js';
import { MatchingService } from './matching.service.js';

/** Réservé au worker : son processeur consomme la file dès le démarrage. */
@Module({ imports: [AiModule, DatabaseModule], providers: [MatchingService, MatchingProcessor] })
export class MatchingModule {}
