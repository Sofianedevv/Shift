import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { RESUME_QUEUE } from '../queues/queue-names.js';
import { runJobSchema } from '../queues/run-lifecycle.js';
import { ResumeExtractionService } from './resume-extraction.service.js';

/** Un appel au modèle dure longtemps : une demande n'attend pas celle d'un autre utilisateur. */
@Processor(RESUME_QUEUE, { concurrency: 3 })
export class ResumeExtractionProcessor extends WorkerHost {
  private readonly logger = new Logger(ResumeExtractionProcessor.name);

  constructor(private readonly extraction: ResumeExtractionService) {
    super();
  }

  async process(input: Job): Promise<void> {
    const job = runJobSchema.parse(input);
    await (job.name === 'sweep'
      ? this.extraction.sweep()
      : this.extraction.execute(job.data.runId));
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, err: Error): void {
    this.logger.error({ err, jobId: job?.id, msg: 'Échec de la lecture du CV' });
  }

  @OnWorkerEvent('error')
  onError(err: Error): void {
    this.logger.error({ err, msg: 'Worker de lecture de CV en erreur' });
  }
}
