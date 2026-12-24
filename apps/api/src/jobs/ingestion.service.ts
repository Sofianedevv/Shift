import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { IngestionRunView } from '@shift/shared';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import type { IngestionRun } from '../generated/prisma/client.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { MAX_ATTEMPTS } from '../queues/queue-names.js';
import { OffersService } from './offers.service.js';
import { FeedAdapter } from './sources/feed.adapter.js';
import { IngestionError } from './sources/ingestion-error.js';
import { JobPostingPageAdapter } from './sources/job-posting-page.adapter.js';
import type { JobSourceAdapter } from './sources/job-source-adapter.js';

// shortcut: pas de battement de cœur, car une collecte dure moins de 2 minutes (délais de
// fetchPublicText) ; en ajouter un avec le premier traitement plus long.
const STALE_AFTER_MS = 5 * 60_000;

@Injectable()
export class IngestionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
    private readonly offers: OffersService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  startSource(source: string): Promise<IngestionRunView> {
    if (!this.env.JOB_SOURCES.some(({ name }) => name === source)) {
      throw new BadRequestException(`Source inconnue : ${source}.`);
    }
    return this.start({ source });
  }

  startUrl(url: string): Promise<IngestionRunView> {
    return this.start({ source: 'manual-url', url });
  }

  async get(id: string): Promise<IngestionRunView> {
    const run = await this.prisma.ingestionRun.findUnique({ where: { id } });
    if (!run) throw new NotFoundException('Collecte introuvable.');
    return toView(run);
  }

  /** Relance l'erreur tant qu'un nouvel essai est possible ; BullMQ l'exécutera. */
  async execute(id: string): Promise<void> {
    const token = randomUUID();
    const claimed = await this.prisma.ingestionRun.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'RUNNING', token, attempts: { increment: 1 } },
    });
    if (claimed.count === 0) return;
    const run = await this.prisma.ingestionRun.findUniqueOrThrow({ where: { id } });

    try {
      const { offers, rejectedCount } = await this.adapterFor(run).fetchOffers();
      const createdCount = await this.offers.storeNew(run.source, offers);
      await this.prisma.ingestionRun.updateMany({
        where: { id, token },
        data: {
          status: 'SUCCEEDED',
          failureReason: null,
          createdCount,
          duplicateCount: offers.length - createdCount,
          rejectedCount,
        },
      });
    } catch (error) {
      const permanent = error instanceof IngestionError && !error.retryable;
      const retry = !permanent && run.attempts < MAX_ATTEMPTS;
      await this.prisma.ingestionRun.updateMany({
        where: { id, token },
        data: {
          status: retry ? 'PENDING' : 'FAILED',
          token: null,
          failureReason: error instanceof IngestionError ? error.message : 'Erreur technique.',
        },
      });
      throw error;
    }
    await this.queues.requestMatching();
  }

  async sweep(): Promise<void> {
    const stale = { lt: new Date(Date.now() - STALE_AFTER_MS) };
    await this.prisma.ingestionRun.updateMany({
      where: { status: 'RUNNING', updatedAt: stale, attempts: { gte: MAX_ATTEMPTS } },
      data: { status: 'FAILED', token: null, failureReason: 'Traitement interrompu.' },
    });
    await this.prisma.ingestionRun.updateMany({
      where: { status: 'RUNNING', updatedAt: stale },
      data: { status: 'PENDING', token: null },
    });
    const pending = await this.prisma.ingestionRun.findMany({
      where: { status: 'PENDING' },
      select: { id: true },
    });
    for (const { id } of pending) await this.queues.requestIngestion(id);
    await this.queues.requestMatching();
  }

  private async start(data: { source: string; url?: string }): Promise<IngestionRunView> {
    const run = await this.prisma.ingestionRun.create({ data });
    await this.queues.requestIngestion(run.id);
    return toView(run);
  }

  private adapterFor(run: IngestionRun): JobSourceAdapter {
    if (run.url !== null) return new JobPostingPageAdapter(run.url);
    const source = this.env.JOB_SOURCES.find(({ name }) => name === run.source);
    if (!source) throw new IngestionError(`La source ${run.source} n'est plus configurée.`);
    return new FeedAdapter(source);
  }
}

function toView(run: IngestionRun): IngestionRunView {
  const { id, source, status, failureReason, createdCount, duplicateCount, rejectedCount } = run;
  return {
    type: 'ingestion',
    id,
    source,
    status,
    failureReason,
    createdCount,
    duplicateCount,
    rejectedCount,
  };
}
