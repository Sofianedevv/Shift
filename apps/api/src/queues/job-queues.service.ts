import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  GENERATION_QUEUE,
  INGESTION_QUEUE,
  MATCHING_QUEUE,
  MAX_ATTEMPTS,
  PDF_QUEUE,
  RESUME_QUEUE,
} from './queue-names.js';
import { withTimeout } from './with-timeout.js';

const REDIS_TIMEOUT_MS = 2_000;
const SWEEP_INTERVAL_MS = 5 * 60_000;

@Injectable()
export class JobQueues {
  private readonly logger = new Logger(JobQueues.name);

  constructor(
    @InjectQueue(INGESTION_QUEUE) private readonly ingestion: Queue,
    @InjectQueue(MATCHING_QUEUE) private readonly matching: Queue,
    @InjectQueue(GENERATION_QUEUE) private readonly generation: Queue,
    @InjectQueue(PDF_QUEUE) private readonly pdf: Queue,
    @InjectQueue(RESUME_QUEUE) private readonly resume: Queue,
  ) {
    for (const queue of [ingestion, matching, generation, pdf, resume]) {
      queue.on('error', (err) => {
        this.logger.error({ err, queue: queue.name, msg: 'Connexion Redis en erreur' });
      });
    }
  }

  async requestIngestion(runId: string): Promise<void> {
    // `jobId` évite un doublon quand la tâche de reprise remet en file un job déjà présent.
    await this.addOrLeaveToSweep(this.ingestion, 'ingest', { runId }, runId);
  }

  async requestMatching(): Promise<void> {
    await this.addOrLeaveToSweep(this.matching, 'match', {});
  }

  async requestGeneration(revisionId: string): Promise<void> {
    await this.addOrLeaveToSweep(this.generation, 'run', { runId: revisionId }, revisionId);
  }

  async requestPdf(renderId: string): Promise<void> {
    await this.addOrLeaveToSweep(this.pdf, 'run', { runId: renderId }, renderId);
  }

  async requestResumeExtraction(importId: string): Promise<void> {
    await this.addOrLeaveToSweep(this.resume, 'run', { runId: importId }, importId);
  }

  /** Reprend les traitements que l'arrêt d'un worker ou de Redis a laissés de côté (ADR-002). */
  async scheduleSweep(): Promise<void> {
    for (const queue of [this.ingestion, this.generation, this.pdf, this.resume]) {
      await queue.upsertJobScheduler('sweep', { every: SWEEP_INTERVAL_MS }, { name: 'sweep' });
    }
  }

  /** Première collecte immédiate, puis à intervalle fixe ; un redémarrage garde l'échéance prévue. */
  async scheduleSync(intervalHours: number): Promise<void> {
    if (intervalHours === 0) {
      await this.ingestion.removeJobScheduler('ingestion-scheduler');
      return;
    }
    await this.ingestion.upsertJobScheduler(
      'ingestion-scheduler',
      { every: intervalHours * 3_600_000 },
      { name: 'sync' },
    );
  }

  async ping(): Promise<void> {
    await withTimeout(this.ingestion.count(), REDIS_TIMEOUT_MS);
  }

  /**
   * L'état à traiter est déjà en base : si Redis est absent, l'échec est journalisé et la tâche de
   * reprise ajoutera le job plus tard.
   */
  private async addOrLeaveToSweep(
    queue: Queue,
    name: string,
    data: Record<string, string>,
    jobId?: string,
  ): Promise<void> {
    const options = {
      ...(jobId !== undefined && { jobId }),
      attempts: MAX_ATTEMPTS,
      backoff: { type: 'exponential', delay: 5_000 },
    };
    try {
      await withTimeout(queue.add(name, data, options), REDIS_TIMEOUT_MS);
    } catch (err) {
      this.logger.error({ err, queue: queue.name, jobId, msg: 'Job non ajouté, reprise différée' });
    }
  }
}
