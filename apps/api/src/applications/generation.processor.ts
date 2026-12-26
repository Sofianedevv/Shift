import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { GENERATION_QUEUE } from '../queues/queue-names.js';
import { runJobSchema } from '../queues/run-lifecycle.js';
import { GenerationService } from './generation.service.js';

/** Un appel au modèle dure longtemps : une demande n'attend pas celle d'un autre utilisateur. */
@Processor(GENERATION_QUEUE, { concurrency: 3 })
export class GenerationProcessor extends WorkerHost {
  private readonly logger = new Logger(GenerationProcessor.name);

  constructor(private readonly generation: GenerationService) {
    super();
  }

  async process(input: Job): Promise<void> {
    const job = runJobSchema.parse(input);
    await (job.name === 'sweep'
      ? this.generation.sweep()
      : this.generation.execute(job.data.runId));
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, err: Error): void {
    this.logger.error({ err, jobId: job?.id, msg: 'Échec de la génération' });
  }

  @OnWorkerEvent('error')
  onError(err: Error): void {
    this.logger.error({ err, msg: 'Worker de génération en erreur' });
  }
}
