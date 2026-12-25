import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type MasterProfile,
  masterProfileSchema,
  type MasterProfileView,
  type ResumeImportView,
} from '@shift/shared';
import { z } from 'zod';
import { JwtAuthGuard } from '../auth/auth.guards.js';
import { UserId } from '../auth/user-id.js';
import { pdfDisposition } from '../pdf/disposition.js';
import { ProfileService } from './profile.service.js';
import { ResumeImportService } from './resume-import.service.js';

const pdfSchema = z.instanceof(Buffer);
const resumeQuerySchema = z.strictObject({ fileName: z.string().trim().min(1).max(200) });

/** Profil de l'utilisateur connecté : aucune route n'accepte l'identifiant d'un autre. */
@Controller('profile')
@UseGuards(JwtAuthGuard)
export class ProfileController {
  constructor(
    private readonly profiles: ProfileService,
    private readonly resumes: ResumeImportService,
  ) {}

  /** Corps : le PDF brut, en `application/pdf`. Le brouillon lu n'est enregistré nulle part ailleurs. */
  @Post('resume-imports')
  @Throttle({ default: { limit: 10 } })
  @HttpCode(202)
  importResume(
    @UserId() userId: string,
    @Body({ schema: pdfSchema }) file: Buffer,
  ): Promise<ResumeImportView> {
    return this.resumes.start(userId, file);
  }

  @Get('resume-imports/:id')
  getResumeImport(
    @UserId() userId: string,
    @Param('id', { schema: z.uuid() }) id: string,
  ): Promise<ResumeImportView> {
    return this.resumes.get(userId, id);
  }

  /** Le nom du fichier est dans la query, que les journaux omettent : il contient souvent un nom. */
  @Put('resume')
  @HttpCode(204)
  keepResume(
    @UserId() userId: string,
    @Query({ schema: resumeQuerySchema }) query: z.infer<typeof resumeQuerySchema>,
    @Body({ schema: pdfSchema }) file: Buffer,
  ): Promise<void> {
    return this.resumes.keep(userId, query.fileName, file);
  }

  @Get('resume')
  async getResume(@UserId() userId: string): Promise<StreamableFile> {
    const { fileName, content } = await this.resumes.file(userId);
    return new StreamableFile(content, {
      type: 'application/pdf',
      disposition: pdfDisposition('inline', fileName),
    });
  }

  @Get()
  get(@UserId() userId: string): Promise<MasterProfileView> {
    return this.profiles.get(userId);
  }

  @Put()
  save(
    @UserId() userId: string,
    @Body({ schema: masterProfileSchema }) body: MasterProfile,
  ): Promise<MasterProfileView> {
    return this.profiles.save(userId, body);
  }

  @Delete()
  @HttpCode(204)
  remove(@UserId() userId: string): Promise<void> {
    return this.profiles.remove(userId);
  }
}
