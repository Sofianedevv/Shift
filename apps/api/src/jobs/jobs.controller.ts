import { Body, Controller, Get, HttpCode, Param, Post, Res } from '@nestjs/common';
import {
  type ImportedOffer,
  type ImportOffer,
  importOfferSchema,
  type IngestionRunView,
  type StartIngestion,
  startIngestionSchema,
} from '@shift/shared';
import type { ServerResponse } from 'node:http';
import { z } from 'zod';
import { JobQueues } from '../queues/job-queues.service.js';
import { IngestionService } from './ingestion.service.js';
import { OffersService } from './offers.service.js';

@Controller('jobs')
export class JobsController {
  constructor(
    private readonly ingestion: IngestionService,
    private readonly offers: OffersService,
    private readonly queues: JobQueues,
  ) {}

  @Post('ingestions')
  @HttpCode(202)
  start(@Body({ schema: startIngestionSchema }) body: StartIngestion): Promise<IngestionRunView> {
    return this.ingestion.startSource(body.source);
  }

  @Get('ingestions/:id')
  get(@Param('id', { schema: z.uuid() }) id: string): Promise<IngestionRunView> {
    return this.ingestion.get(id);
  }

  /** Un texte est enregistré aussitôt (201) ; une URL est lue par le worker (202). */
  @Post('import')
  async import(
    @Body({ schema: importOfferSchema }) body: ImportOffer,
    @Res({ passthrough: true }) response: ServerResponse,
  ): Promise<ImportedOffer | IngestionRunView> {
    if (body.type === 'url') {
      response.statusCode = 202;
      return this.ingestion.startUrl(body.url);
    }
    const imported = await this.offers.importText(body.offer);
    if (imported.created) await this.queues.requestMatching();
    return imported;
  }
}
