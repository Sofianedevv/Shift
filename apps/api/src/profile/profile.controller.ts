import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import {
  type CreateProfile,
  createProfileSchema,
  type FindProfile,
  findProfileSchema,
  type MasterProfile,
  masterProfileSchema,
  type MasterProfileView,
  type ResumeImportView,
} from '@shift/shared';
import { z } from 'zod';
import { ProfileService } from './profile.service.js';
import { ResumeImportService } from './resume-import.service.js';

const userIdSchema = z.uuid();
const pdfSchema = z.instanceof(Buffer);

@Controller('profiles')
export class ProfileController {
  constructor(
    private readonly profiles: ProfileService,
    private readonly resumes: ResumeImportService,
  ) {}

  @Post()
  create(@Body({ schema: createProfileSchema }) body: CreateProfile): Promise<MasterProfileView> {
    return this.profiles.create(body);
  }

  /** En POST : une adresse e-mail dans l'URL finirait dans les journaux. */
  @Post('lookup')
  @HttpCode(200)
  find(@Body({ schema: findProfileSchema }) body: FindProfile): Promise<MasterProfileView> {
    return this.profiles.findByEmail(body.email);
  }

  /** Corps : le PDF brut, en `application/pdf`. Le brouillon lu n'est enregistré nulle part ailleurs. */
  @Post('resume-imports')
  @HttpCode(202)
  importResume(@Body({ schema: pdfSchema }) file: Buffer): Promise<ResumeImportView> {
    return this.resumes.start(file);
  }

  @Get('resume-imports/:id')
  getResumeImport(@Param('id', { schema: z.uuid() }) id: string): Promise<ResumeImportView> {
    return this.resumes.get(id);
  }

  @Get(':userId')
  get(@Param('userId', { schema: userIdSchema }) userId: string): Promise<MasterProfileView> {
    return this.profiles.get(userId);
  }

  @Put(':userId')
  update(
    @Param('userId', { schema: userIdSchema }) userId: string,
    @Body({ schema: masterProfileSchema }) body: MasterProfile,
  ): Promise<MasterProfileView> {
    return this.profiles.update(userId, body);
  }

  @Delete(':userId')
  @HttpCode(204)
  remove(@Param('userId', { schema: userIdSchema }) userId: string): Promise<void> {
    return this.profiles.remove(userId);
  }
}
