import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  type ImportedOffer,
  type ImportOffer,
  importOfferSchema,
  type IngestionRunView,
  type JobDetail,
  type JobFeed,
  type JobFilter,
  jobFilterSchema,
  type JobOverview,
  type StartIngestion,
  startIngestionSchema,
  type SyncResult,
  type TriageOffer,
  triageOfferSchema,
} from '@shift/shared';
import type { ServerResponse } from 'node:http';
import { z } from 'zod';
import { JwtAuthGuard, OptionalAuthGuard } from '../auth/auth.guards.js';
import { OptionalUserId, UserId } from '../auth/user-id.js';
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

  /** Ouvert aux visiteurs, sans score ni étape. */
  @Get()
  @UseGuards(OptionalAuthGuard)
  list(
    @OptionalUserId() userId: string | null,
    @Query({ schema: jobFilterSchema }) query: JobFilter,
  ): Promise<JobFeed> {
    return this.feed.list(userId, query);
  }

  @Get('overview')
  @UseGuards(JwtAuthGuard)
  overview(@UserId() userId: string): Promise<JobOverview> {
    return this.feed.overview(userId);
  }

  /** Attend la fin des collectes, faites par le worker ; un appel par minute au plus. */
  @Post('sync')
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  sync(): Promise<SyncResult> {
    return this.ingestion.requestSync();
  }

  @Post('ingestions')
  @UseGuards(JwtAuthGuard)
  @HttpCode(202)
  start(@Body({ schema: startIngestionSchema }) body: StartIngestion): Promise<IngestionRunView> {
    return this.ingestion.startSource(body.source);
  }

  @Get('ingestions/:id')
  @UseGuards(JwtAuthGuard)
  get(@Param('id', { schema: z.uuid() }) id: string): Promise<IngestionRunView> {
    return this.ingestion.get(id);
  }

  /** Ouvert aux visiteurs, sans score ni dossier. */
  @Get(':id')
  @UseGuards(OptionalAuthGuard)
  detail(
    @OptionalUserId() userId: string | null,
    @Param('id', { schema: z.uuid() }) id: string,
  ): Promise<JobDetail> {
    return this.feed.detail(userId, id);
  }

  @Put(':id/triage')
  @UseGuards(JwtAuthGuard)
  @HttpCode(204)
  triage(
    @UserId() userId: string,
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: triageOfferSchema }) body: TriageOffer,
  ): Promise<void> {
    return this.feed.triage(userId, id, body);
  }

  /** Un texte est enregistré aussitôt (201) ; une URL est lue par le worker (202). */
  @Post('import')
  @UseGuards(JwtAuthGuard)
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
