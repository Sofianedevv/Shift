import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ENV } from './config/config.module.js';
import type { Env } from './config/env.js';

const app = await NestFactory.create(AppModule);
app.enableShutdownHooks();
// shortcut: écoute locale seulement, car l'API n'authentifie personne ; ouvrir après l'authentification.
await app.listen(app.get<Env>(ENV).API_PORT, '127.0.0.1');
