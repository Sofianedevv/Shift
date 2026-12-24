import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@shift/shared';

@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
