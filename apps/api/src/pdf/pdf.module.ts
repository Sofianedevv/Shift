import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { PdfRenderer } from './pdf-renderer.js';
import { PdfProcessor } from './pdf.processor.js';
import { PdfService } from './pdf.service.js';

/** Réservé au worker : son processeur consomme la file dès le démarrage. */
@Module({
  imports: [DatabaseModule, QueuesModule],
  providers: [PdfRenderer, PdfService, PdfProcessor],
})
export class PdfModule {}
