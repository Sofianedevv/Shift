import {
  type ArgumentsHost,
  Catch,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '../generated/prisma/client.js';

/** Les erreurs inconnues sont journalisées et rendues en 500 sans détail par le filtre de Nest. */
@Catch()
export class AllExceptionsFilter extends BaseExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost): void {
    super.catch(toHttpException(exception) ?? exception, host);
  }
}

export function toHttpException(exception: unknown): HttpException | undefined {
  if (!(exception instanceof Prisma.PrismaClientKnownRequestError)) return undefined;
  switch (exception.code) {
    case 'P2002':
      return new ConflictException('Cette ressource existe déjà ou vient d’être modifiée.');
    case 'P2003':
      return new ConflictException('Cette ressource est liée à une autre : opération refusée.');
    case 'P2025':
      return new NotFoundException('Ressource introuvable.');
    default:
      return undefined;
  }
}
