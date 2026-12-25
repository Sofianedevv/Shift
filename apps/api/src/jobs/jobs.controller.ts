import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Res } from '@nestjs/common';
import {
  type ImportedOffer,
  type ImportOffer,
  importOfferSchema,
  type IngestionRunView,
  type JobDetail,
  type JobFeed,
  type JobOverview,
  type ListJobs,
  listJobsSchema,
  type StartIngestion,
  startIngestionSchema,
  type SyncResult,
  type TriageOffer,
  triageOfferSchema,
} from '@shift/shared';
import type { ServerResponse } from 'node:http';
import { z } from 'zod';
import { JobQueues } from '../queues/job-queues.service.js';
import { IngestionService } from './ingestion.service.js';
import { JobFeedService } from './job-feed.service.js';
import { OffersService } from './offers.service.js';

@Controller('jobs')
export class JobsController {
  constructor(
    private readonly ingestion: IngestionService,
    private readonly offers: OffersService,
    private readonly feed: JobFeedService,
    private readonly queues: JobQueues,
  ) {}

  @Get()
  list(@Query({ schema: listJobsSchema }) query: ListJobs): Promise<JobFeed> {
    return this.feed.list(query);
  }

  @Get('overview')
  overview(@Query('userId', { schema: z.uuid() }) userId: string): Promise<JobOverview> {
    return this.feed.overview(userId);
  }

  /** Attend la fin des collectes, faites par le worker ; un appel par minute au plus. */
  @Post('sync')
  @HttpCode(200)
  sync(): Promise<SyncResult> {
    return this.ingestion.requestSync();
  }

  @Post('ingestions')
  @HttpCode(202)
  start(@Body({ schema: startIngestionSchema }) body: StartIngestion): Promise<IngestionRunView> {
    return this.ingestion.startSource(body.source);
  }

  @Get('ingestions/:id')
  get(@Param('id', { schema: z.uuid() }) id: string): Promise<IngestionRunView> {
    return this.ingestion.get(id);
  }

  @Get(':id')
  detail(
    @Param('id', { schema: z.uuid() }) id: string,
    @Query('userId', { schema: z.uuid() }) userId: string,
  ): Promise<JobDetail> {
    return this.feed.detail(id, userId);
  }

  @Put(':id/triage')
  @HttpCode(204)
  triage(
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: triageOfferSchema }) body: TriageOffer,
  ): Promise<void> {
    return this.feed.triage(id, body);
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
