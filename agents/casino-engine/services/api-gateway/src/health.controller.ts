import { Controller, Get } from '@nestjs/common';

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'casino-engine-gateway',
      timestamp: new Date().toISOString()
    };
  }

  @Get('health/live')
  liveness() {
    return { status: 'alive' };
  }

  @Get('health/ready')
  readiness() {
    return { status: 'ready' };
  }
}
