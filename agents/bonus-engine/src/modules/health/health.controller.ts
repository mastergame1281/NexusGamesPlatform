import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';

@Controller()
export class HealthController {
  @Get('health')
  @Public()
  check() {
    return {
      status: 'ok',
      service: 'bonus-engine',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('api/v1/health')
  @Public()
  apiCheck() {
    return {
      status: 'ok',
      service: 'bonus-engine',
      timestamp: new Date().toISOString(),
    };
  }
}
