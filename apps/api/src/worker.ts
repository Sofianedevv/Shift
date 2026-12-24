import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { ENV } from './config/config.module.js';
import type { Env } from './config/env.js';
import { JobQueues } from './queues/job-queues.service.js';
import { WorkerModule } from './worker.module.js';

// eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- Nest déclare ses options en classe mais attend un objet littéral.
const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
app.enableShutdownHooks();
const queues = app.get(JobQueues);
await queues.scheduleSweep();
await queues.scheduleSync(app.get<Env>(ENV).JOB_SYNC_INTERVAL_HOURS);
