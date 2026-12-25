import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type ApplicationView,
  type CreateApplication,
  createApplicationSchema,
  type QueuedApplication,
  type SentApplication,
  type UpdateApplication,
  updateApplicationSchema,
} from '@shift/shared';
import { z } from 'zod';
import { JwtAuthGuard } from '../auth/auth.guards.js';
import { UserId } from '../auth/user-id.js';
import { pdfDisposition } from '../pdf/disposition.js';
import { ApplicationsService } from './applications.service.js';

/** Dossiers de l'utilisateur connecté ; celui d'un autre est introuvable (404). */
@Controller('applications')
@UseGuards(JwtAuthGuard)
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  /** Chaque demande peut coûter trois appels au modèle. */
  @Post()
  @Throttle({ default: { limit: 10 } })
  @HttpCode(202)
  create(
    @UserId() userId: string,
    @Body({ schema: createApplicationSchema }) body: CreateApplication,
  ): Promise<ApplicationView> {
    return this.applications.create(userId, body);
  }

  @Get()
  queue(@UserId() userId: string): Promise<QueuedApplication[]> {
    return this.applications.queue(userId);
  }

  @Get('sent')
  sent(@UserId() userId: string): Promise<SentApplication[]> {
    return this.applications.sent(userId);
  }

  @Patch(':id')
  update(
    @UserId() userId: string,
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: updateApplicationSchema }) body: UpdateApplication,
  ): Promise<ApplicationView> {
    return this.applications.update(userId, id, body);
  }

  @Get(':id/pdf')
  async pdf(
    @UserId() userId: string,
    @Param('id', { schema: z.uuid() }) id: string,
  ): Promise<StreamableFile> {
    const { fileName, file } = await this.applications.pdf(userId, id);
    return new StreamableFile(file, {
      type: 'application/pdf',
      disposition: pdfDisposition('attachment', fileName),
    });
  }

  @Get(':id/letter')
  async letter(
    @UserId() userId: string,
    @Param('id', { schema: z.uuid() }) id: string,
  ): Promise<StreamableFile> {
    const { fileName, file } = await this.applications.letter(userId, id);
    return new StreamableFile(file, {
      type: 'application/pdf',
      disposition: pdfDisposition('attachment', fileName),
    });
  }

  @Get(':id')
  get(
    @UserId() userId: string,
    @Param('id', { schema: z.uuid() }) id: string,
  ): Promise<ApplicationView> {
    return this.applications.get(userId, id);
  }
}
