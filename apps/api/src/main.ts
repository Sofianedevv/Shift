import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { RESUME_MAX_BYTES } from '@shift/shared';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { ENV } from './config/config.module.js';
import type { Env } from './config/env.js';

// eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- Nest déclare ses options en classe mais attend un objet littéral.
const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
app.enableShutdownHooks();
app.use(helmet());
app.useBodyParser('raw', { type: 'application/pdf', limit: RESUME_MAX_BYTES });
const { API_HOST, API_PORT, WEB_ORIGIN } = app.get<Env>(ENV);
app.enableCors({ origin: WEB_ORIGIN, credentials: true });
// Le web transmet l'adresse du visiteur : la limite de débit compte par visiteur, et non pour tous.
app.set('trust proxy', 'loopback, uniquelocal');
await app.listen(API_PORT, API_HOST);
