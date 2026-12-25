import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';
import { ResumeImportService } from './resume-import.service.js';

@Module({
  imports: [AuthModule, DatabaseModule, QueuesModule],
  controllers: [ProfileController],
  providers: [ProfileService, ResumeImportService],
})
export class ProfileModule {}
