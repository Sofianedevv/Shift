import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { RESUME_MAX_BYTES } from '@shift/shared';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { ENV } from './config/config.module.js';
import type { Env } from './config/env.js';

// eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- Nest déclare ses options en classe mais attend un objet littéral.
const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
app.enableShutdownHooks();
app.useBodyParser('raw', { type: 'application/pdf', limit: RESUME_MAX_BYTES });
// shortcut: écoute locale seulement, car l'API n'authentifie personne ; ouvrir après l'authentification.
await app.listen(app.get<Env>(ENV).API_PORT, '127.0.0.1');
