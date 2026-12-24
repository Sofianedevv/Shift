import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';

@Module({
  imports: [DatabaseModule, QueuesModule],
  controllers: [ProfileController],
  providers: [ProfileService],
})
export class ProfileModule {}
