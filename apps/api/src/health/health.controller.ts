import { Controller, Get } from '@nestjs/common';
import { DEFAULT_TIMEZONE, HealthResponse } from '@kobji/shared';

@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      service: 'api',
      timestamp: new Date().toISOString(),
      timezone: DEFAULT_TIMEZONE,
    };
  }
}
