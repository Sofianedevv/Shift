import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { IngestionRunView, SyncResult } from '@shift/shared';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import type { IngestionRun } from '../generated/prisma/client.js';
import { JobQueues } from '../queues/job-queues.service.js';
import { MAX_ATTEMPTS } from '../queues/queue-names.js';
import { OffersService } from './offers.service.js';
import { activeSources } from './sources/active-sources.js';
import { IngestionError } from './sources/ingestion-error.js';
import { JobPostingPageAdapter } from './sources/job-posting-page.adapter.js';
import type { JobSourceAdapter } from './sources/job-source-adapter.js';

// shortcut: pas de battement de cœur, car une collecte dure moins de 2 minutes (délais de
// fetchPublicText) ; en ajouter un avec le premier traitement plus long.
const STALE_AFTER_MS = 5 * 60_000;
/** Laisse le temps des trois essais d'une source en panne. */
const SYNC_WAIT_MS = 90_000;
const SYNC_POLL_MS = 500;
const SYNC_COOLDOWN_MS = 60_000;

@Injectable()
export class IngestionService {
  private readonly sources: Map<string, JobSourceAdapter>;
  // shortcut: limite tenue en mémoire, valable pour un seul processus d'API ; la mettre dans Redis au-delà.
  private nextSyncAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
    private readonly offers: OffersService,
    @Inject(ENV) env: Env,
  ) {
    const logger = new Logger(IngestionService.name);
    this.sources = activeSources(env, (message) => {
      logger.warn(message);
    });
  }

  startSource(source: string): Promise<IngestionRunView> {
    if (!this.sources.has(source)) {
      throw new BadRequestException(`Source inconnue : ${source}.`);
    }
    return this.start({ source });
  }

  startUrl(url: string): Promise<IngestionRunView> {
    return this.start({ source: 'manual-url', url });
  }

  /** Crée une collecte par source : l'échec de l'une n'arrête pas les autres. */
  async startAll(): Promise<string[]> {
    const runs = await this.prisma.ingestionRun.createManyAndReturn({
      data: [...this.sources.keys()].map((source) => ({ source })),
      select: { id: true },
    });
    const ids = runs.map(({ id }) => id);
    await Promise.all(ids.map((id) => this.queues.requestIngestion(id)));
    return ids;
  }

  requestSync(): Promise<SyncResult> {
    const now = Date.now();
    if (now < this.nextSyncAt) {
      const seconds = Math.ceil((this.nextSyncAt - now) / 1_000);
      throw new HttpException(
        `Une actualisation vient d'être lancée. Réessayez dans ${String(seconds)} s.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.nextSyncAt = now + SYNC_COOLDOWN_MS;
    return this.sync();
  }

  /** Lance toutes les sources, puis lit en base le résultat écrit par le worker. */
  async sync(): Promise<SyncResult> {
    const ids = await this.startAll();
    const deadline = Date.now() + SYNC_WAIT_MS;
    for (;;) {
      const runs = await this.prisma.ingestionRun.findMany({ where: { id: { in: ids } } });
      const finished = runs.every(({ status }) => status === 'SUCCEEDED' || status === 'FAILED');
      if (finished || Date.now() >= deadline) return summarize(runs);
      await delay(SYNC_POLL_MS);
    }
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
    const adapter = this.sources.get(run.source);
    if (!adapter) throw new IngestionError(`La source ${run.source} n'est plus configurée.`);
    return adapter;
  }
}

function summarize(runs: IngestionRun[]): SyncResult {
  const total = (read: (run: IngestionRun) => number) =>
    runs.reduce((sum, run) => sum + read(run), 0);
  return {
    fetched: total((run) => run.createdCount + run.duplicateCount + run.rejectedCount),
    inserted: total((run) => run.createdCount),
    skippedDuplicates: total((run) => run.duplicateCount),
    errorsBySource: Object.fromEntries(
      runs
        .filter(({ status }) => status !== 'SUCCEEDED')
        .map(({ source, status, failureReason }) => [
          source,
          status === 'FAILED'
            ? (failureReason ?? 'Motif inconnu.')
            : 'Collecte non terminée : le worker est arrêté ou la source est lente.',
        ]),
    ),
  };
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
