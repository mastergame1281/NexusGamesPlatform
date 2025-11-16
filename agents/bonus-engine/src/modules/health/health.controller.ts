import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'bonus-engine',
      timestamp: new Date().toISOString(),
    };
  }
}
