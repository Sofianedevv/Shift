import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import { z } from 'zod';
import { INGESTION_QUEUE } from '../queues/queue-names.js';
import { IngestionService } from './ingestion.service.js';
import { IngestionError } from './sources/ingestion-error.js';

const jobSchema = z.discriminatedUnion('name', [
  z.object({ name: z.literal('ingest'), data: z.strictObject({ runId: z.uuid() }) }),
  z.object({ name: z.literal('sweep') }),
]);

@Processor(INGESTION_QUEUE)
export class IngestionProcessor extends WorkerHost {
  private readonly logger = new Logger(IngestionProcessor.name);

  constructor(private readonly ingestion: IngestionService) {
    super();
  }

  async process(input: Job): Promise<void> {
    const job = jobSchema.parse(input);
    if (job.name === 'sweep') {
      await this.ingestion.sweep();
      return;
    }
    try {
      await this.ingestion.execute(job.data.runId);
    } catch (error) {
      if (error instanceof IngestionError && !error.retryable) {
        throw new UnrecoverableError(error.message);
      }
      throw error;
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, err: Error): void {
    this.logger.error({ err, jobId: job?.id, msg: 'Échec de la collecte' });
  }

  @OnWorkerEvent('error')
  onError(err: Error): void {
    this.logger.error({ err, msg: 'Worker de collecte en erreur' });
  }
}
