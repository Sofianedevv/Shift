import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { MatchingProcessor } from './matching.processor.js';
import { MatchingService } from './matching.service.js';

/** Réservé au worker : son processeur consomme la file dès le démarrage. */
@Module({ imports: [DatabaseModule], providers: [MatchingService, MatchingProcessor] })
export class MatchingModule {}
