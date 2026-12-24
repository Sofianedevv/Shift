import type { IncomingMessage, ServerResponse } from 'node:http';
import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { safeError } from './safe-error.js';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        // Ni en-têtes, ni corps, ni adresse IP : ils peuvent porter des données personnelles.
        wrapSerializers: false,
        serializers: {
          req: (request: IncomingMessage) => ({
            id: request.id,
            method: request.method,
            url: request.url?.split('?')[0],
          }),
          res: (response: ServerResponse) => ({ statusCode: response.statusCode }),
          err: safeError,
        },
      },
    }),
  ],
})
export class LoggingModule {}
