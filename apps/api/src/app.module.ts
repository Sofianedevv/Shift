import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { z } from 'zod';
import { ApplicationsModule } from './applications/applications.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ConfigModule } from './config/config.module.js';
import { AllExceptionsFilter } from './errors/all-exceptions.filter.js';
import { HealthModule } from './health/health.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { LoggingModule } from './logging/logging.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { redisConnection } from './queues/queues.module.js';

/** Corps d'une connexion ou d'une inscription ; aucune autre route n'a d'`email` à cet endroit. */
const accountRequestSchema = z.object({ body: z.object({ email: z.string().toLowerCase() }) });

@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    redisConnection('api'),
    // shortcut: compté en mémoire ; compter dans Redis avec une seconde instance de l'API.
    ThrottlerModule.forRoot({
      throttlers: [
        // Par route et par adresse IP.
        { ttl: 60_000, limit: 300 },
        // Par compte visé : changer d'adresse IP ne donne pas plus d'essais sur un mot de passe.
        {
          name: 'account',
          ttl: 60_000,
          limit: 5,
          skipIf: (context) =>
            !accountRequestSchema.safeParse(context.switchToHttp().getRequest()).success,
          getTracker: (request) => accountRequestSchema.parse(request).body.email,
        },
      ],
      errorMessage: 'Trop de demandes. Réessayez dans une minute.',
    }),
    AuthModule,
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
