import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PDF_QUEUE } from '../queues/queue-names.js';
import { runJobSchema } from '../queues/run-lifecycle.js';
import { PdfService } from './pdf.service.js';

@Processor(PDF_QUEUE)
export class PdfProcessor extends WorkerHost {
  private readonly logger = new Logger(PdfProcessor.name);

  constructor(private readonly pdf: PdfService) {
    super();
  }

  async process(input: Job): Promise<void> {
    const job = runJobSchema.parse(input);
    await (job.name === 'sweep' ? this.pdf.sweep() : this.pdf.execute(job.data.runId));
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, err: Error): void {
    this.logger.error({ err, jobId: job?.id, msg: 'Échec du rendu PDF' });
  }

  @OnWorkerEvent('error')
  onError(err: Error): void {
    this.logger.error({ err, msg: 'Worker de rendu PDF en erreur' });
  }
}
