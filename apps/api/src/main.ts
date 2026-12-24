import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { parseEnv } from './config/env.js';

const env = parseEnv(process.env);
const app = await NestFactory.create(AppModule);
app.enableShutdownHooks();
await app.listen(env.API_PORT);
