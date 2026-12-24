import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { ApplicationsModule } from './applications/applications.module.js';
import { ConfigModule } from './config/config.module.js';
import { AllExceptionsFilter } from './errors/all-exceptions.filter.js';
import { HealthModule } from './health/health.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { LoggingModule } from './logging/logging.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { redisConnection } from './queues/queues.module.js';

@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    redisConnection('api'),
    HealthModule,
    JobsModule,
    ProfileModule,
    ApplicationsModule,
  ],
  providers: [
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
