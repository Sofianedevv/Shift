import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  type ApplicationView,
  type CreateApplication,
  createApplicationSchema,
} from '@shift/shared';
import { z } from 'zod';
import { ApplicationsService } from './applications.service.js';

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Post()
  @HttpCode(202)
  create(
    @Body({ schema: createApplicationSchema }) body: CreateApplication,
  ): Promise<ApplicationView> {
    return this.applications.create(body);
  }

  @Get(':id')
  get(@Param('id', { schema: z.uuid() }) id: string): Promise<ApplicationView> {
    return this.applications.get(id);
  }
}
