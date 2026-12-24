import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import {
  type CreateProfile,
  createProfileSchema,
  type FindProfile,
  findProfileSchema,
  type MasterProfile,
  masterProfileSchema,
  type MasterProfileView,
} from '@shift/shared';
import { z } from 'zod';
import { ProfileService } from './profile.service.js';

const userIdSchema = z.uuid();

@Controller('profiles')
export class ProfileController {
  constructor(private readonly profiles: ProfileService) {}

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
