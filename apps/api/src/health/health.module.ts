import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { HealthController } from './health.controller.js';

@Module({ imports: [DatabaseModule, QueuesModule], controllers: [HealthController] })
export class HealthModule {}
