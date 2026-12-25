import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { MATCHING_QUEUE } from '../queues/queue-names.js';
import { storableError } from '../queues/run-error.js';
import { MatchingService } from './matching.service.js';

@Processor(MATCHING_QUEUE)
export class MatchingProcessor extends WorkerHost {
  private readonly logger = new Logger(MatchingProcessor.name);

  constructor(private readonly matching: MatchingService) {
    super();
  }

  async process(): Promise<void> {
    try {
      await this.matching.matchPending();
    } catch (err) {
      const error = storableError(err);
      if (error !== err) this.logger.error({ err, msg: 'Erreur technique de la correspondance' });
      throw error;
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, err: Error): void {
    this.logger.error({ err, jobId: job?.id, msg: 'Échec de la correspondance' });
  }

  @OnWorkerEvent('error')
  onError(err: Error): void {
    this.logger.error({ err, msg: 'Worker de correspondance en erreur' });
  }
}
