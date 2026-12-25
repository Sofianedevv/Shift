import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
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
    // shortcut: par route et par adresse, donc commun à tous les visiteurs du web, et compté en
    // mémoire ; compter par utilisateur, dans Redis, avec l'authentification ou une seconde instance.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 300 }],
      errorMessage: 'Trop de demandes. Réessayez dans une minute.',
    }),
    HealthModule,
    JobsModule,
    ProfileModule,
    ApplicationsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
