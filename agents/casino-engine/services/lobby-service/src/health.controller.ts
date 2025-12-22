import { Controller, Get } from '@nestjs/common';

@Controller()
export class HealthController {
  @Get('health')
  check() {
    return { status: 'ok', service: 'lobby-service', timestamp: new Date().toISOString() };
  }

  @Get('api/v1/health')
  apiCheck() {
    return { status: 'ok', service: 'lobby-service', timestamp: new Date().toISOString() };
  }
}
