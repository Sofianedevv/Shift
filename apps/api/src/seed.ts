import 'reflect-metadata';
import { Logger as NestLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { IngestionService } from './jobs/ingestion.service.js';
import { WorkerModule } from './worker.module.js';

/** Remplit la base par une première collecte réelle, sans l'API : ce processus sert aussi de worker. */
// eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- Nest déclare ses options en classe mais attend un objet littéral.
const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
try {
  const result = await app.get(IngestionService).sync();
  new NestLogger('Seed').log({ ...result, msg: 'Collecte terminée' });
} finally {
  await app.close();
}
