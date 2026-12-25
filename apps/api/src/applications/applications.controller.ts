import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type ApplicationView,
  type CreateApplication,
  createApplicationSchema,
  type ListApplications,
  listApplicationsSchema,
  type QueuedApplication,
  type SentApplication,
  type UpdateApplication,
  updateApplicationSchema,
} from '@shift/shared';
import { z } from 'zod';
import { pdfDisposition } from '../pdf/disposition.js';
import { ApplicationsService } from './applications.service.js';

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  /** Chaque demande peut coûter trois appels au modèle. */
  @Post()
  @Throttle({ default: { limit: 10 } })
  @HttpCode(202)
  create(
    @Body({ schema: createApplicationSchema }) body: CreateApplication,
  ): Promise<ApplicationView> {
    return this.applications.create(body);
  }

  @Get()
  queue(
    @Query({ schema: listApplicationsSchema }) query: ListApplications,
  ): Promise<QueuedApplication[]> {
    return this.applications.queue(query.userId);
  }

  @Get('sent')
  sent(
    @Query({ schema: listApplicationsSchema }) query: ListApplications,
  ): Promise<SentApplication[]> {
    return this.applications.sent(query.userId);
  }

  @Patch(':id')
  update(
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: updateApplicationSchema }) body: UpdateApplication,
  ): Promise<ApplicationView> {
    return this.applications.update(id, body);
  }

  @Get(':id/pdf')
  async pdf(@Param('id', { schema: z.uuid() }) id: string): Promise<StreamableFile> {
    const { fileName, file } = await this.applications.pdf(id);
    return new StreamableFile(file, {
      type: 'application/pdf',
      disposition: pdfDisposition('attachment', fileName),
    });
  }

  @Get(':id/letter')
  async letter(@Param('id', { schema: z.uuid() }) id: string): Promise<StreamableFile> {
    const { fileName, file } = await this.applications.letter(id);
    return new StreamableFile(file, {
      type: 'application/pdf',
      disposition: pdfDisposition('attachment', fileName),
    });
  }

  @Get(':id')
  get(@Param('id', { schema: z.uuid() }) id: string): Promise<ApplicationView> {
    return this.applications.get(id);
  }
}
