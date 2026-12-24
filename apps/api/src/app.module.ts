import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { ConfigModule } from './config/config.module.js';
import { HealthModule } from './health/health.module.js';
import { redisConnection } from './queues/queues.module.js';

@Module({
  imports: [ConfigModule, redisConnection('api'), HealthModule],
  providers: [{ provide: APP_PIPE, useClass: StandardSchemaValidationPipe }],
})
export class AppModule {}
